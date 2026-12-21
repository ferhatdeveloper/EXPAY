import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeftRight, Bell, BellPlus, Star, TrendingUp, X } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useBranchId } from '@/hooks/use-branch-id';
import { currentNumberLocale } from '@/lib/format';
import { useSettingsStore } from '@/stores/settings-store';
import {
  buildMarketAssets,
  chartPoints,
  loadAlarms,
  loadFavs,
  loadHistory,
  pushHistory,
  saveAlarms,
  saveFavs,
  type AlarmDir,
  type ChartTf,
  type MarketAsset,
  type MarketCat,
  type PriceAlarm,
  type PublicRateRow,
  type RatePoint,
  type TradeDir,
} from '@/lib/market-rates';

function formatNum(value: number, dec: number) {
  return value.toLocaleString(currentNumberLocale(), {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
  });
}

function formatLoose(value: number) {
  return value.toLocaleString(currentNumberLocale(), { maximumFractionDigits: 2 });
}

function SparkChart({ values, up }: { values: number[]; up: boolean }) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values
    .map((v, i) => {
      const x = (i / Math.max(values.length - 1, 1)) * 300;
      const y = 80 - ((v - min) / span) * 64;
      return `${x},${y}`;
    })
    .join(' ');
  return (
    <svg viewBox="0 0 300 90" className="h-full w-full">
      <polyline fill="none" stroke={up ? '#10B981' : '#EF4444'} strokeWidth="2.2" points={pts} />
    </svg>
  );
}

type InnerTab = 'board' | 'converter' | 'alarms';

export function MarketsPage() {
  const { t, i18n } = useTranslation();
  const branchId = useBranchId();
  const baseCurrency = useSettingsStore((s) => s.baseCurrency);
  const [inner, setInner] = useState<InnerTab>('board');
  const [marketCat, setMarketCat] = useState<MarketCat>('all');
  const [search, setSearch] = useState('');
  const [favs, setFavs] = useState<string[]>(() => loadFavs());
  const [alarms, setAlarms] = useState<PriceAlarm[]>(() => loadAlarms());
  const [history, setHistory] = useState<Record<string, RatePoint[]>>(() => loadHistory());
  const [flash, setFlash] = useState<Record<string, 'up' | 'down'>>({});
  const [detailCode, setDetailCode] = useState<string | null>(null);
  const [chartTf, setChartTf] = useState<ChartTf>('1G');
  const [alarmDraft, setAlarmDraft] = useState('');
  const [alarmDir, setAlarmDir] = useState<AlarmDir>('>=');
  const [calcAmount, setCalcAmount] = useState('1000');
  const [calcCode, setCalcCode] = useState('USD');
  const [calcDir, setCalcDir] = useState<TradeDir>('BUY');

  const names = useMemo(() => {
    const extra: Record<string, string> = {
      XAU: t('mobile.goldOunce'),
      XAG: t('mobile.silverOunce'),
      GA: t('mobile.gramGold'),
      CEYREK: t('mobile.quarterGold'),
      YARIM: t('mobile.halfGold'),
      TAM: t('mobile.fullGold'),
      ATA: t('mobile.ataGold'),
      BILEZIK22: t('mobile.bracelet22'),
      GUMUS: t('mobile.silverGram'),
      EURUSD: 'EUR / USD',
      GBPUSD: 'GBP / USD',
      USDIQD: 'USD / IQD',
    };
    for (const code of ['USD', 'EUR', 'GBP', 'CHF', 'JPY', 'AUD', 'CAD', 'SAR', 'AED', 'KWD', 'BHD', 'OMR', 'QAR', 'IRR', 'IQD', 'JOD', 'CNY', 'INR', 'RUB']) {
      extra[code] = t(`settings.currency.${code}`, { defaultValue: t(`mobile.currencies.${code}`, { defaultValue: code }) });
    }
    return extra;
  }, [t, i18n.language]);

  const ratesQ = useQuery({
    queryKey: ['markets-rates', branchId, baseCurrency],
    queryFn: async () => {
      if (branchId) {
        try {
          const current = (await api.get('/exchange-rates/current', { params: { branchId } })).data as Array<{
            code: string;
            buyRate: number;
            sellRate: number;
          }>;
          if (Array.isArray(current) && current.length) {
            return current.map((r) => ({ currency: r.code, buyRate: Number(r.buyRate), sellRate: Number(r.sellRate) })) as PublicRateRow[];
          }
        } catch {
          /* public fallback */
        }
      }
      const base = useSettingsStore.getState().baseCurrency;
      const res = await fetch(`/api/public/exchange-rates?rateType=FREE&baseCurrency=${encodeURIComponent(base)}`);
      if (!res.ok) throw new Error('rates');
      return (await res.json()) as PublicRateRow[];
    },
    refetchInterval: 8000,
  });

  const assets = useMemo(
    () => buildMarketAssets(ratesQ.data ?? [], names, history),
    [ratesQ.data, names, history],
  );

  useEffect(() => {
    if (!ratesQ.data?.length) return;
    const snapshot = buildMarketAssets(ratesQ.data, names, {});
    setHistory((prev) => {
      const nextFlash: Record<string, 'up' | 'down'> = {};
      for (const asset of snapshot) {
        const last = prev[asset.code]?.[prev[asset.code].length - 1];
        if (last) {
          if (asset.sell > last.sell) nextFlash[asset.code] = 'up';
          else if (asset.sell < last.sell) nextFlash[asset.code] = 'down';
        }
      }
      if (Object.keys(nextFlash).length) {
        setFlash(nextFlash);
        window.setTimeout(() => setFlash({}), 800);
      }
      return pushHistory(prev, snapshot);
    });
  }, [ratesQ.dataUpdatedAt, names, ratesQ.data]);

  useEffect(() => {
    if (!assets.length || !alarms.length) return;
    const hits = alarms.filter((alarm) => {
      const asset = assets.find((a) => a.code === alarm.code);
      if (!asset) return false;
      return alarm.dir === '>=' ? asset.sell >= alarm.target : asset.sell <= alarm.target;
    });
    if (!hits.length) return;
    for (const hit of hits) toast.success(`${hit.code} ${hit.dir} ${hit.target}`);
    const remain = alarms.filter((a) => !hits.some((h) => h.id === a.id));
    setAlarms(remain);
    saveAlarms(remain);
  }, [assets, alarms]);

  const toggleFav = (code: string) => {
    setFavs((prev) => {
      const next = prev.includes(code) ? prev.filter((x) => x !== code) : [...prev, code];
      saveFavs(next);
      return next;
    });
  };

  const filtered = assets.filter((a) => {
    if (marketCat === 'fav' && !favs.includes(a.code)) return false;
    if (!['all', 'fav'].includes(marketCat) && a.cat !== marketCat) return false;
    if (search && !`${a.code} ${a.name}`.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });
  const hero = assets.filter((a) => ['USD', 'GA'].includes(a.code));
  const detail = assets.find((a) => a.code === detailCode) ?? null;
  const calcAsset = assets.find((a) => a.code === calcCode) ?? assets[0];
  const calcRate = calcAsset ? (calcDir === 'BUY' ? calcAsset.buy : calcAsset.sell) : 0;

  const AssetRow = ({ asset }: { asset: MarketAsset }) => (
    <button
      type="button"
      onClick={() => setDetailCode(asset.code)}
      className={`flex w-full items-center justify-between px-3 py-2.5 text-start tabular-nums transition hover:bg-[#19243A] ${
        flash[asset.code] === 'up' ? 'mobile-tick-up' : flash[asset.code] === 'down' ? 'mobile-tick-down' : ''
      }`}
    >
      <div className="flex min-w-0 items-center gap-2">
        <span
          role="button"
          tabIndex={0}
          onClick={(e) => {
            e.stopPropagation();
            toggleFav(asset.code);
          }}
          className={favs.includes(asset.code) ? 'text-[#F5B041]' : 'text-slate-600'}
        >
          <Star className="h-3.5 w-3.5" fill={favs.includes(asset.code) ? 'currentColor' : 'none'} />
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-bold text-white">
            {asset.code}
            <span className={`text-[9px] font-bold ${asset.chg >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'}`}>
              {asset.chg >= 0 ? '+' : ''}
              {asset.chg.toFixed(2)}%
            </span>
          </div>
          <div className="truncate text-[10px] text-slate-400">{asset.name}</div>
        </div>
      </div>
      <div className="flex items-center gap-4 text-right">
        <div>
          <div className="text-[9px] text-slate-500">{t('common.buy')}</div>
          <div className="text-xs font-bold text-[#10B981]">{formatNum(asset.buy, asset.dec)}</div>
        </div>
        <div className="w-16">
          <div className="text-[9px] text-slate-500">{t('common.sell')}</div>
          <div className="text-xs font-bold text-white">{formatNum(asset.sell, asset.dec)}</div>
        </div>
      </div>
    </button>
  );

  return (
    <div className="markets-board space-y-3.5 text-slate-900 dark:text-slate-100">
      <div className="flex items-center justify-between">
        <h1 className="flex items-center gap-2 text-base font-extrabold">
          <TrendingUp className="h-4 w-4 text-[#F5B041]" />
          {t('mobile.navMarkets')}
        </h1>
        <div className="flex rounded-lg border border-[#1E293B] bg-[#131C2E] p-0.5 text-[11px] font-bold">
          {(
            [
              ['board', t('mobile.navMarkets')],
              ['converter', t('mobile.navConverter')],
              ['alarms', t('mobile.navAlarms')],
            ] as Array<[InnerTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setInner(id)}
              className={`rounded-md px-2.5 py-1 ${inner === id ? 'bg-[#F5B041] text-[#0B1120]' : 'text-slate-400'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {inner === 'board' && (
        <>
          <div className="grid grid-cols-2 gap-2.5">
            {hero.map((asset) => (
              <button
                key={asset.code}
                type="button"
                onClick={() => setDetailCode(asset.code)}
                className="rounded-xl border border-[#1E293B] bg-[#131C2E] p-3 text-start"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">{asset.code}</span>
                  <span className={`text-[10px] font-bold ${asset.chg >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'}`}>
                    {asset.chg >= 0 ? '▲' : '▼'}%{Math.abs(asset.chg).toFixed(2)}
                  </span>
                </div>
                <div className="mt-0.5 truncate text-[10px] text-slate-400">{asset.name}</div>
                <div className="mt-2 flex items-end justify-between tabular-nums">
                  <div>
                    <div className="text-[9px] text-slate-500">{t('common.buy')}</div>
                    <div className="text-xs font-bold text-[#10B981]">{formatNum(asset.buy, asset.dec)}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-[9px] text-slate-500">{t('common.sell')}</div>
                    <div className="text-xs font-bold text-white">{formatNum(asset.sell, asset.dec)}</div>
                  </div>
                </div>
              </button>
            ))}
          </div>
          <div className="mobile-no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
            {(
              [
                ['all', t('common.all')],
                ['doviz', t('mobile.catFx')],
                ['altin', t('mobile.catGold')],
                ['parite', t('mobile.catParity')],
                ['fav', `${t('mobile.favorites')} (${favs.length})`],
              ] as Array<[MarketCat, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setMarketCat(id)}
                className={`shrink-0 rounded-lg border px-3 py-1.5 text-[11px] font-bold ${
                  marketCat === id ? 'border-[#F5B041] bg-[#F5B041] text-[#0B1120]' : 'border-[#1E293B] bg-[#131C2E] text-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="overflow-hidden rounded-xl border border-[#1E293B] bg-[#131C2E]">
            <div className="flex items-center justify-between gap-2 border-b border-[#1E293B] px-3 py-2">
              <span className="text-xs font-bold text-slate-200">
                {t('mobile.liveMarket')} ({filtered.length})
              </span>
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('mobile.searchAssets')}
                className="mobile-input w-[9.5rem] px-2.5 py-1 text-[11px]"
              />
            </div>
            <div className="divide-y divide-[#1E293B]">
              {filtered.map((asset) => (
                <AssetRow key={asset.code} asset={asset} />
              ))}
              {!filtered.length && (
                <div className="px-3 py-6 text-center text-xs text-slate-500">
                  {ratesQ.isLoading ? t('common.loading') : t('common.noData')}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {inner === 'converter' && calcAsset && (
        <div className="space-y-3.5 rounded-xl border border-[#1E293B] bg-[#131C2E] p-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-bold">
              <ArrowLeftRight className="h-4 w-4 text-[#F5B041]" />
              {t('mobile.converterTitle')}
            </h2>
            <div className="flex rounded-lg border border-[#1E293B] bg-[#0B1120] p-0.5 text-[11px] font-bold">
              <button type="button" onClick={() => setCalcDir('BUY')} className={`rounded px-2.5 py-1 ${calcDir === 'BUY' ? 'bg-[#10B981] text-[#0B1120]' : 'text-slate-400'}`}>
                {t('common.buy')}
              </button>
              <button type="button" onClick={() => setCalcDir('SELL')} className={`rounded px-2.5 py-1 ${calcDir === 'SELL' ? 'bg-[#EF4444] text-white' : 'text-slate-400'}`}>
                {t('common.sell')}
              </button>
            </div>
          </div>
          <div className="grid grid-cols-5 gap-2">
            <input type="number" value={calcAmount} onChange={(e) => setCalcAmount(e.target.value)} className="mobile-input col-span-3 px-3 py-2.5 text-sm font-bold tabular-nums" />
            <select value={calcCode} onChange={(e) => setCalcCode(e.target.value)} className="mobile-select col-span-2 px-2 py-2.5 text-xs font-bold">
              {assets.map((asset) => (
                <option key={asset.code} value={asset.code}>
                  {asset.code}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-1.5">
            {['100', '500', '1000', '5000'].map((v) => (
              <button key={v} type="button" onClick={() => setCalcAmount(v)} className="flex-1 rounded-lg border border-[#1E293B] bg-[#0B1120] py-1.5 text-[11px] font-semibold tabular-nums">
                {v}
              </button>
            ))}
          </div>
          <div className="flex items-center justify-between rounded-xl border border-[#1E293B] bg-[#0B1120] p-3">
            <div>
              <div className="text-[10px] text-slate-400">
                {t('mobile.equivalent')} ({calcAsset.name})
              </div>
              <div className="text-[10px] tabular-nums text-slate-500">
                {t('mobile.unitRate')}: {formatNum(calcRate, calcAsset.dec)} IQD
              </div>
            </div>
            <div className="text-xl font-extrabold tabular-nums text-[#F5B041]">{formatLoose((Number(calcAmount) || 0) * calcRate)}</div>
          </div>
        </div>
      )}

      {inner === 'alarms' && (
        <div className="space-y-3 rounded-xl border border-[#1E293B] bg-[#131C2E] p-4">
          <h2 className="flex items-center gap-2 text-sm font-bold">
            <Bell className="h-4 w-4 text-[#F5B041]" />
            {t('mobile.myAlarms')}
          </h2>
          <p className="text-[11px] text-slate-400">{t('mobile.alarmHint')}</p>
          <div className="space-y-2">
            {alarms.map((alarm) => (
              <div key={alarm.id} className="flex items-center justify-between rounded-lg border border-[#1E293B] bg-[#0B1120] p-3 text-xs tabular-nums">
                <div>
                  <span className="font-bold text-white">{alarm.code}</span>
                  <span className="ms-1 text-slate-400">
                    {alarm.dir} {alarm.target}
                  </span>
                </div>
                <button
                  type="button"
                  className="text-[11px] font-bold text-[#EF4444]"
                  onClick={() => {
                    const next = alarms.filter((x) => x.id !== alarm.id);
                    setAlarms(next);
                    saveAlarms(next);
                  }}
                >
                  {t('common.delete')}
                </button>
              </div>
            ))}
            {!alarms.length && <div className="py-4 text-center text-xs text-slate-500">{t('mobile.noAlarms')}</div>}
          </div>
        </div>
      )}

      {detail && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75">
          <div className="w-full max-w-lg space-y-3.5 rounded-t-2xl border-t border-[#1E293B] bg-[#131C2E] p-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-base font-bold text-white">
                  {detail.code} — {detail.name}
                </div>
                <div className="text-[11px] text-slate-400">
                  {t('mobile.category')}: {detail.cat.toUpperCase()}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => toggleFav(detail.code)} className={`rounded-lg border border-[#1E293B] bg-[#0B1120] p-2 ${favs.includes(detail.code) ? 'text-[#F5B041]' : 'text-slate-400'}`}>
                  <Star className="h-4 w-4" fill={favs.includes(detail.code) ? 'currentColor' : 'none'} />
                </button>
                <button type="button" onClick={() => setDetailCode(null)} className="rounded-lg border border-[#1E293B] bg-[#0B1120] p-2 text-slate-300">
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 tabular-nums">
              <div className="rounded-xl border border-[#1E293B] bg-[#0B1120] p-2.5">
                <div className="text-[10px] text-slate-400">{t('common.buy')}</div>
                <div className="text-lg font-bold text-[#10B981]">{formatNum(detail.buy, detail.dec)}</div>
              </div>
              <div className="rounded-xl border border-[#1E293B] bg-[#0B1120] p-2.5 text-right">
                <div className="text-[10px] text-slate-400">{t('common.sell')}</div>
                <div className="text-lg font-bold text-[#EF4444]">{formatNum(detail.sell, detail.dec)}</div>
              </div>
            </div>
            <div className="flex gap-1.5 rounded-lg border border-[#1E293B] bg-[#0B1120] p-1">
              {(['1G', '1H', '1A', '1Y'] as ChartTf[]).map((tf) => (
                <button key={tf} type="button" onClick={() => setChartTf(tf)} className={`flex-1 rounded py-1 text-[11px] font-bold ${chartTf === tf ? 'bg-[#F5B041] text-[#0B1120]' : 'text-slate-400'}`}>
                  {tf}
                </button>
              ))}
            </div>
            <div className="flex h-32 items-center justify-center rounded-xl border border-[#1E293B] bg-[#0B1120] p-2">
              <SparkChart values={chartPoints(history[detail.code] ?? [], chartTf, detail.sell)} up={detail.chg >= 0} />
            </div>
            <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#1E293B] bg-[#0B1120] p-2.5 text-[11px] tabular-nums">
              <div>
                <span className="block text-[9px] text-slate-400">{t('mobile.low')}</span>
                <strong>{formatNum(detail.low, detail.dec)}</strong>
              </div>
              <div className="text-center">
                <span className="block text-[9px] text-slate-400">{t('mobile.high')}</span>
                <strong>{formatNum(detail.high, detail.dec)}</strong>
              </div>
              <div className="text-end">
                <span className="block text-[9px] text-slate-400">{t('mobile.changePct')}</span>
                <strong className={detail.chg >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'}>
                  {detail.chg >= 0 ? '+' : ''}
                  {detail.chg.toFixed(2)}%
                </strong>
              </div>
            </div>
            <div className="flex gap-2">
              <select value={alarmDir} onChange={(e) => setAlarmDir(e.target.value as AlarmDir)} className="mobile-select w-20 px-2 py-2 text-xs">
                <option value=">=">≥</option>
                <option value="<=">≤</option>
              </select>
              <input type="number" step="any" value={alarmDraft} onChange={(e) => setAlarmDraft(e.target.value)} placeholder={t('mobile.targetPrice')} className="mobile-input flex-1 px-3 py-2 text-xs tabular-nums" />
              <button
                type="button"
                onClick={() => {
                  const target = Number(alarmDraft);
                  if (!target) return;
                  const next = [...alarms, { id: Date.now(), code: detail.code, target, dir: alarmDir }];
                  setAlarms(next);
                  saveAlarms(next);
                  setAlarmDraft('');
                  toast.success(t('mobile.alarmAdded', { code: detail.code, target }));
                }}
                className="flex items-center gap-1.5 rounded-lg bg-[#F5B041] px-4 py-2 text-xs font-bold text-[#0B1120]"
              >
                <BellPlus className="h-3.5 w-3.5" /> {t('mobile.alarm')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
