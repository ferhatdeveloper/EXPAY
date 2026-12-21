import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Volume2, VolumeX, Phone, ArrowUp, ArrowDown, Minus } from 'lucide-react';
import { useSettingsStore } from '@/stores/settings-store';
import { formatFullDate, formatRate, formatTime } from '@/lib/format';
import { PageInfoButton } from '@/components/shared/PageInfoButton';

// Public endpoint shape: GET /api/public/exchange-rates?rateType=FREE
// → [{ currency, buyRate, sellRate, effectiveAt, ... }]

type RateDir = 'up' | 'down' | 'flat';

interface Rate {
  currency: string;
  buy: number;
  sell: number;
  previousBuy?: number | null;
  previousSell?: number | null;
  buyDir: RateDir;
  sellDir: RateDir;
  effectiveAt?: string | null;
}

interface RateSnapshot {
  buy: number;
  sell: number;
}

interface StoredRates {
  current: Record<string, RateSnapshot>;
  previous: Record<string, RateSnapshot>;
}

interface CalledTicket {
  id: string;
  code: string;
  counterId?: string | null;
  status: string;
}

function readTvBranchId(): string | undefined {
  try {
    const q = new URLSearchParams(window.location.search);
    const fromQuery = q.get('branch') || q.get('branchId');
    if (fromQuery && fromQuery.trim()) return fromQuery.trim();
    const raw = localStorage.getItem('doviz-branch');
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as { state?: { branchId?: string | null } };
    const id = parsed?.state?.branchId;
    return id && String(id).trim() ? String(id) : undefined;
  } catch {
    return undefined;
  }
}

function chunkRates(rates: Rate[], columns: number): Rate[][] {
  if (columns <= 1) return [rates];
  const size = Math.ceil(rates.length / columns) || 0;
  return Array.from({ length: columns }, (_, i) => rates.slice(i * size, (i + 1) * size));
}

function padColumn(col: Rate[], target: number): Array<Rate | null> {
  const padded: Array<Rate | null> = [...col];
  while (padded.length < target) padded.push(null);
  return padded;
}

function sameScale(a: number, b: number): boolean {
  if (!(a > 0) || !(b > 0)) return false;
  const ratio = a / b;
  return ratio >= 0.5 && ratio <= 2;
}

function directionOf(current: number, previous: number | null | undefined): RateDir {
  if (previous == null || !Number.isFinite(previous) || previous <= 0) return 'flat';
  if (!sameScale(current, previous)) return 'flat';
  const eps = Math.max(1e-10, Math.abs(previous) * 1e-10);
  if (current > previous + eps) return 'up';
  if (current < previous - eps) return 'down';
  return 'flat';
}

function storageKey(branchId: string | undefined, baseCurrency: string): string {
  return `tv-rate-snapshot:${branchId || 'default'}:${baseCurrency || 'IQD'}:FREE`;
}

function readStoredRates(key: string): StoredRates | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredRates;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      current: parsed.current && typeof parsed.current === 'object' ? parsed.current : {},
      previous: parsed.previous && typeof parsed.previous === 'object' ? parsed.previous : {},
    };
  } catch {
    return null;
  }
}

function writeStoredRates(key: string, value: StoredRates) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* TV kotası dolu olabilir */
  }
}

function snapshotOf(rates: Array<{ currency: string; buy: number; sell: number }>): Record<string, RateSnapshot> {
  const out: Record<string, RateSnapshot> = {};
  for (const r of rates) out[r.currency] = { buy: r.buy, sell: r.sell };
  return out;
}

function snapshotsDiffer(a?: RateSnapshot, b?: RateSnapshot): boolean {
  if (!a || !b) return false;
  return a.buy !== b.buy || a.sell !== b.sell;
}

function RateMove({ dir, label }: { dir: RateDir; label: string }) {
  const Icon = dir === 'up' ? ArrowUp : dir === 'down' ? ArrowDown : Minus;
  const tone =
    dir === 'up'
      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
      : dir === 'down'
        ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
        : 'bg-slate-500/10 text-slate-500 dark:text-slate-400';
  return (
    <span
      className={`inline-flex h-[1.15em] w-[1.15em] shrink-0 items-center justify-center rounded-md ${tone}`}
      title={label}
      aria-label={label}
    >
      <Icon className="h-[0.75em] w-[0.75em]" strokeWidth={3} />
    </span>
  );
}

export function CustomerDisplayPage() {
  const { t, i18n } = useTranslation();
  const settings = useSettingsStore();
  const [rates, setRates] = useState<Rate[]>([]);
  const [called, setCalled] = useState<CalledTicket[]>([]);
  const [now, setNow] = useState(new Date());
  const [soundOn, setSoundOn] = useState(false);
  const [wide, setWide] = useState(() => (typeof window !== 'undefined' ? window.innerWidth >= 1100 : true));
  const lastAnnounced = useRef<string>('');
  const branchId = useMemo(() => readTvBranchId(), []);

  useEffect(() => {
    const tick = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(tick);
  }, []);

  useEffect(() => {
    const onResize = () => setWide(window.innerWidth >= 1100);
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const fetchRates = async () => {
      try {
        const params = new URLSearchParams({
          rateType: 'FREE',
          baseCurrency: settings.baseCurrency,
        });
        if (branchId) params.set('branchId', branchId);
        const res = await fetch(`/api/public/exchange-rates?${params.toString()}`);
        if (res.ok) {
          const data = await res.json();
          const incoming = (Array.isArray(data) ? data : [])
            .map((r: {
              currency?: string;
              buyRate?: unknown;
              sellRate?: unknown;
              previousBuyRate?: unknown;
              previousSellRate?: unknown;
              effectiveAt?: string | null;
            }) => ({
              currency: String(r.currency ?? ''),
              buy: Number(r.buyRate) || 0,
              sell: Number(r.sellRate) || 0,
              previousBuy: r.previousBuyRate == null ? null : Number(r.previousBuyRate),
              previousSell: r.previousSellRate == null ? null : Number(r.previousSellRate),
              effectiveAt: r.effectiveAt,
            }))
            .filter((r) => r.currency && r.buy > 0 && r.sell > 0);

          const key = storageKey(branchId, settings.baseCurrency);
          const stored = readStoredRates(key);
          const nextCurrent = snapshotOf(incoming);
          const nextPrevious: Record<string, RateSnapshot> = { ...(stored?.previous ?? {}) };

          const withDirs: Rate[] = incoming.map((r) => {
            const apiPrevBuy = Number.isFinite(r.previousBuy) ? r.previousBuy : null;
            const apiPrevSell = Number.isFinite(r.previousSell) ? r.previousSell : null;
            const storedCurrent = stored?.current?.[r.currency];
            const storedPrevious = stored?.previous?.[r.currency];
            const liveChanged = snapshotsDiffer(storedCurrent, { buy: r.buy, sell: r.sell });

            let prevBuy = apiPrevBuy;
            let prevSell = apiPrevSell;
            if (prevBuy == null || prevSell == null) {
              if (liveChanged && storedCurrent) {
                prevBuy = storedCurrent.buy;
                prevSell = storedCurrent.sell;
              } else if (storedPrevious) {
                prevBuy = storedPrevious.buy;
                prevSell = storedPrevious.sell;
              } else if (storedCurrent) {
                prevBuy = storedCurrent.buy;
                prevSell = storedCurrent.sell;
              }
            }

            if (prevBuy != null && prevSell != null) {
              nextPrevious[r.currency] = { buy: prevBuy, sell: prevSell };
            }

            return {
              currency: r.currency,
              buy: r.buy,
              sell: r.sell,
              previousBuy: prevBuy,
              previousSell: prevSell,
              buyDir: directionOf(r.buy, prevBuy),
              sellDir: directionOf(r.sell, prevSell),
              effectiveAt: r.effectiveAt,
            };
          });

          writeStoredRates(key, { current: nextCurrent, previous: nextPrevious });
          setRates(withDirs);
        }
      } catch {
        // sessizce yut
      }
    };
    fetchRates();
    const id = setInterval(fetchRates, 5000);
    return () => clearInterval(id);
  }, [settings.baseCurrency, branchId]);

  useEffect(() => {
    const fetchBoard = async () => {
      try {
        const path = branchId ? `/api/queue/board/${encodeURIComponent(branchId)}` : '/api/queue/board';
        const res = await fetch(path);
        if (!res.ok) return;
        const data = await res.json();
        const recent = Array.isArray(data?.recent) ? data.recent : [];
        const live = recent.filter(
          (tk: CalledTicket) => tk.status === 'CALLED' || tk.status === 'SERVING',
        );
        setCalled(live.slice(0, 3));
      } catch {
        // sıra panosu TV'de isteğe bağlı
      }
    };
    fetchBoard();
    const id = setInterval(fetchBoard, 3000);
    return () => clearInterval(id);
  }, [branchId]);

  const sortedRates = useMemo(() => {
    const base = String(settings.baseCurrency || '').toUpperCase();
    const favoriteOrder = (settings.favoritePairs ?? [])
      .flatMap((pair) => [pair.base, pair.quote])
      .map((code) => String(code).toUpperCase())
      .filter((code, idx, arr) => code && code !== base && arr.indexOf(code) === idx);

    const visible = rates.filter((r) => r.currency.toUpperCase() !== base);
    return [...visible].sort((a, b) => {
      const ai = favoriteOrder.indexOf(a.currency.toUpperCase());
      const bi = favoriteOrder.indexOf(b.currency.toUpperCase());
      if (ai !== -1 || bi !== -1) {
        if (ai === -1) return 1;
        if (bi === -1) return -1;
        return ai - bi;
      }
      return String(a.currency).localeCompare(String(b.currency));
    });
  }, [rates, settings.baseCurrency, settings.favoritePairs]);

  const columns = wide ? 2 : 1;
  const rateColumns = useMemo(() => chunkRates(sortedRates, columns), [sortedRates, columns]);
  const rowsPerColumn = Math.max(...rateColumns.map((col) => col.length), 1);
  const paddedColumns = useMemo(
    () => rateColumns.map((col) => padColumn(col, rowsPerColumn)),
    [rateColumns, rowsPerColumn],
  );

  const phoneLeft = settings.phone ?? '0751 445 1913';
  const phoneRight = settings.phone2 ?? '0751 445 1912';
  const officeName = settings.officeName ?? 'EXCHANGE';
  const featured = called[0] ?? null;

  useEffect(() => {
    if (!soundOn || !featured) return;
    const key = `${featured.id}:${featured.counterId ?? ''}`;
    if (lastAnnounced.current === key) return;
    if (!lastAnnounced.current) {
      lastAnnounced.current = key;
      return;
    }
    lastAnnounced.current = key;
    try {
      const utter = new SpeechSynthesisUtterance(
        t('display.announceCall', {
          code: featured.code,
          counter: featured.counterId || t('queue.counter'),
        }),
      );
      utter.lang = i18n.language;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utter);
    } catch {
      /* tarayıcı sesi yok */
    }
  }, [soundOn, featured, t, i18n.language]);

  const rateFont =
    rowsPerColumn > 14
      ? 'text-[clamp(1.05rem,2.1vh,1.7rem)]'
      : rowsPerColumn > 10
        ? 'text-[clamp(1.2rem,2.5vh,2.05rem)]'
        : 'text-[clamp(1.35rem,2.9vh,2.45rem)]';

  return (
    <div className="tv-display flex h-[100dvh] w-full flex-col overflow-hidden bg-[#eef2f7] text-slate-900 dark:bg-[#070b14] dark:text-slate-50">
      <header className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-200/80 bg-white px-[clamp(1rem,2.4vw,2.5rem)] py-[clamp(0.55rem,1.4vh,1rem)] dark:border-slate-800 dark:bg-[#0d1526]">
        <div className="min-w-0">
          <p className="truncate text-[clamp(1.15rem,2.4vw,2rem)] font-extrabold tracking-tight">{officeName}</p>
          <p className="mt-0.5 truncate text-[clamp(0.8rem,1.3vw,1.05rem)] font-medium text-slate-500 dark:text-slate-400">
            {t('display.title')}
            {settings.baseCurrency ? ` · ${settings.baseCurrency}` : ''}
          </p>
        </div>

        <div className="hidden text-center sm:block">
          <p className="text-[clamp(1.6rem,4.2vh,3.1rem)] font-black leading-none tabular-nums tracking-tight">
            {formatTime(now)}
          </p>
          <p className="mt-1 text-[clamp(0.75rem,1.2vw,1rem)] font-semibold text-slate-500 dark:text-slate-400">
            {formatFullDate(now)}
          </p>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <PageInfoButton variant="header" />
          <p className="text-[clamp(1.25rem,3.2vh,2rem)] font-black tabular-nums sm:hidden">{formatTime(now)}</p>
          <select
            value={i18n.language}
            onChange={(e) => i18n.changeLanguage(e.target.value)}
            className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 sm:h-11 sm:text-base"
            aria-label={t('common.language', { defaultValue: 'Dil' })}
          >
            <option value="en">{t('common.en_US')}</option>
            <option value="ku">{t('common.ku_KU')}</option>
            <option value="ckb">{t('common.ckb_CKB')}</option>
            <option value="ar">{t('common.ar_AR')}</option>
            <option value="tr">{t('common.tr_TR')}</option>
            <option value="fa">{t('common.fa_FA')}</option>
          </select>
          <button
            type="button"
            onClick={() => setSoundOn((v) => !v)}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 sm:h-11 sm:w-11"
            aria-label={soundOn ? t('display.soundOn') : t('display.soundOff')}
          >
            {soundOn ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
          </button>
        </div>
      </header>

      {featured && (
        <section className="mx-[clamp(0.75rem,2vw,2rem)] mt-[clamp(0.55rem,1.2vh,0.9rem)] flex shrink-0 items-center justify-between gap-4 rounded-2xl bg-blue-600 px-[clamp(1rem,2vw,1.75rem)] py-[clamp(0.55rem,1.3vh,0.95rem)] text-white shadow-lg">
          <div>
            <p className="text-[clamp(0.75rem,1.2vw,0.95rem)] font-semibold uppercase tracking-[0.16em] text-blue-100">
              {t('display.nowServing')}
            </p>
            <p className="text-[clamp(1.8rem,5vh,3.4rem)] font-black leading-none tabular-nums">{featured.code}</p>
          </div>
          <div className="text-end">
            <p className="text-[clamp(0.75rem,1.2vw,0.95rem)] font-semibold text-blue-100">{t('display.pleaseProceed')}</p>
            <p className="text-[clamp(1.15rem,2.6vh,1.8rem)] font-extrabold">
              {featured.counterId || t('queue.counter')}
            </p>
          </div>
        </section>
      )}

      <main className="flex min-h-0 flex-1 flex-col px-[clamp(0.75rem,2vw,2rem)] py-[clamp(0.55rem,1.2vh,1rem)]">
        {sortedRates.length === 0 ? (
          <div className="flex flex-1 items-center justify-center rounded-2xl border border-slate-200 bg-white text-[clamp(1.1rem,2vw,1.6rem)] text-slate-400 dark:border-slate-800 dark:bg-[#0d1526]">
            {t('display.noRates')}
          </div>
        ) : (
          <div
            className={`grid min-h-0 flex-1 gap-[clamp(0.55rem,1.2vw,1rem)] ${columns === 2 ? 'grid-cols-2' : 'grid-cols-1'}`}
          >
            {paddedColumns.map((col, colIdx) => (
              <div
                key={colIdx}
                className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0d1526]"
              >
                <div className="grid shrink-0 grid-cols-[minmax(4.5rem,0.7fr)_1fr_1fr] items-center border-b border-slate-200 px-[clamp(0.7rem,1.4vw,1.25rem)] py-[clamp(0.4rem,1vh,0.7rem)] dark:border-slate-800">
                  <p className="text-[clamp(0.75rem,1.15vw,1rem)] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    {t('display.currency')}
                  </p>
                  <p className="text-end text-[clamp(0.75rem,1.15vw,1rem)] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                    {t('display.buy')}
                  </p>
                  <p className="text-end text-[clamp(0.75rem,1.15vw,1rem)] font-bold uppercase tracking-wide text-sky-700 dark:text-sky-400">
                    {t('display.sell')}
                  </p>
                </div>
                <div className="flex min-h-0 flex-1 flex-col">
                  {col.map((r, idx) => (
                    <div
                      key={r?.currency ?? `empty-${colIdx}-${idx}`}
                      className={`grid min-h-0 flex-1 grid-cols-[minmax(4.5rem,0.7fr)_1fr_1fr] items-center px-[clamp(0.7rem,1.4vw,1.25rem)] ${
                        idx % 2 === 0 ? 'bg-slate-50/80 dark:bg-white/[0.03]' : ''
                      }`}
                    >
                      {r ? (
                        <>
                          <p className={`font-extrabold tracking-wide ${rateFont}`}>{r.currency}</p>
                          <p className={`flex items-center justify-end gap-[0.35em] font-bold tabular-nums text-emerald-700 dark:text-emerald-300 ${rateFont}`}>
                            <span>{formatRate(r.buy)}</span>
                            <RateMove dir={r.buyDir} label={t(r.buyDir === 'up' ? 'display.rateUp' : r.buyDir === 'down' ? 'display.rateDown' : 'display.rateFlat')} />
                          </p>
                          <p className={`flex items-center justify-end gap-[0.35em] font-bold tabular-nums text-sky-800 dark:text-sky-300 ${rateFont}`}>
                            <span>{formatRate(r.sell)}</span>
                            <RateMove dir={r.sellDir} label={t(r.sellDir === 'up' ? 'display.rateUp' : r.sellDir === 'down' ? 'display.rateDown' : 'display.rateFlat')} />
                          </p>
                        </>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      <div className="relative h-[clamp(2.4rem,5vh,3.25rem)] shrink-0 overflow-hidden bg-slate-900 dark:bg-black">
        <div className="absolute inset-0 flex items-center">
          <div
            className="whitespace-nowrap text-[clamp(0.9rem,1.5vw,1.2rem)] font-semibold text-white"
            style={{ animation: 'tv-marquee 40s linear infinite', willChange: 'transform' }}
          >
            {Array.from({ length: 6 }).map((_, i) => (
              <span key={i} className="mx-6 inline-flex items-center">
                <Phone className="mr-2 inline h-4 w-4" />
                {phoneLeft} - {phoneRight}
                <span className="mx-3 text-slate-500">|</span>
                {officeName}
              </span>
            ))}
          </div>
        </div>
      </div>

      <style>{`
        @keyframes tv-marquee {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
        .tv-display select,
        .tv-display button {
          font-size: inherit;
        }
      `}</style>
    </div>
  );
}
