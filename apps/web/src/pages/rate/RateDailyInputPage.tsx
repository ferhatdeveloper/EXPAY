import { useState, useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Save,
  TrendingUp,
  TrendingDown,
  Calculator,
  RefreshCw,
  Loader2,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { toast } from 'sonner';

import { PageHeader } from '@/components/shared/PageHeader';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { useBranchStore } from '@/stores/branch-store';
import { useBranchId } from '@/hooks/use-branch-id';
import { formatTime } from '@/lib/format';

interface CurrencyRow {
  currency: string;
  name: string;
  symbol: string;
  decimalDigits: number;
  buySpread: number;
  sellSpread: number;
  buyRate: number | null;
  sellRate: number | null;
  rawBuyRate?: number | null;
  rawSellRate?: number | null;
  feedSource?: string | null;
  effectiveAt: string | null;
  lastUpdateHoursAgo: number | null;
}

interface FeedQuote {
  currency: string;
  buyRate: number;
  sellRate: number;
}

interface FeedSource {
  id: 'HAREM' | 'IRAQ_MARKET' | 'CENTRAL_BANK';
  ok: boolean;
  asOf: string | null;
  error: string | null;
  quotes: FeedQuote[];
  note: string;
}

interface FeedResponse {
  fetchedAt: string;
  sources: FeedSource[];
  suggested: Array<{
    currency: string;
    buyRate: number;
    sellRate: number;
    rawBuyRate: number;
    rawSellRate: number;
    source: string;
  }>;
}

interface Branch {
  id: string;
  code: string;
  name: string;
}

const inputClass =
  'w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:text-slate-100';

const numberInputClass =
  'w-full rounded-md border border-gray-200 bg-gray-50 px-2 py-1.5 text-right text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100';

export function RateDailyInputPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const activeBranchId = useBranchId();
  const setActiveBranchId = useBranchStore((s) => s.setBranchId);
  const userPermissions = useAuthStore((s) => s.user?.permissions ?? []);
  const canUpdate =
    useAuthStore((s) => s.user?.roleCode) === 'ADMIN' ||
    userPermissions.includes('rate.update');

  const [branchId, setBranchId] = useState<string>('');
  const [applyToAllBranches, setApplyToAllBranches] = useState(true);
  const [rateType, setRateType] = useState<'FREE' | 'RAW_FREE'>('FREE');
  const [rows, setRows] = useState<CurrencyRow[]>([]);
  const [filter, setFilter] = useState('');
  const [bulkPercent, setBulkPercent] = useState<number>(0);
  const [bulkCurrencies, setBulkCurrencies] = useState<string[] | null>(null);
  const [lastSaved, setLastSaved] = useState<string | null>(null);
  const [feedSource, setFeedSource] = useState<'SUGGESTED' | 'HAREM' | 'IRAQ_MARKET' | 'CENTRAL_BANK'>(
    'SUGGESTED',
  );
  const [filledFromFeed, setFilledFromFeed] = useState(false);
  const autoFillKey = useRef('');

  // Şubeler
  const { data: branches = [] } = useQuery<Branch[]>({
    queryKey: ['branches-list'],
    queryFn: async () => (await api.get('/branches')).data,
  });

  // Üst bardaki şube seçimi ile aynı şubeyi kullan
  useEffect(() => {
    if (activeBranchId) setBranchId(activeBranchId);
  }, [activeBranchId]);

  // Şube veya kur tipi değişince son kurları çek
  const {
    data: latest = [],
    isLoading,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ['latest-for-input', branchId, rateType],
    enabled: !!branchId,
    queryFn: async () =>
      (
        await api.get(
          `/exchange-rates/latest-for-input/${branchId}?rateType=${rateType}`,
        )
      ).data as CurrencyRow[],
  });

  useEffect(() => {
    setRows(latest);
    setFilledFromFeed(false);
  }, [latest]);

  const feedsQ = useQuery({
    queryKey: ['rate-feeds', branchId, rateType],
    enabled: !!branchId,
    queryFn: async () =>
      (
        await api.get('/exchange-rates/feeds', {
          params: { branchId, rateType },
        })
      ).data as FeedResponse,
    staleTime: 60_000,
  });

  function applyFeed(source: typeof feedSource = feedSource, silent = false) {
    const feed = feedsQ.data;
    if (!feed) {
      if (!silent) toast.error(t('rate.feedFailed'));
      return;
    }
    const board =
      source === 'SUGGESTED'
        ? feed.suggested
        : (feed.sources.find((s) => s.id === source)?.quotes ?? []).map((q) => {
            const rawBuy = Number(q.buyRate);
            const rawSell = Number(q.sellRate);
            const row = rows.find((r) => r.currency === q.currency);
            const buySpread = Number(row?.buySpread ?? 0);
            const sellSpread = Number(row?.sellSpread ?? 0);
            return {
              currency: q.currency,
              buyRate:
                rateType === 'FREE' ? Number((rawBuy * (1 - buySpread / 100)).toFixed(6)) : rawBuy,
              sellRate:
                rateType === 'FREE' ? Number((rawSell * (1 + sellSpread / 100)).toFixed(6)) : rawSell,
              rawBuyRate: rawBuy,
              rawSellRate: rawSell,
              source,
            };
          });
    if (board.length === 0) {
      if (!silent) toast.error(t('rate.feedEmpty'));
      return;
    }
    const byCode = new Map(board.map((q) => [q.currency, q]));
    setRows((prev) =>
      prev.map((row) => {
        const quote = byCode.get(row.currency);
        if (!quote) {
          if (row.currency === 'IQD') {
            return {
              ...row,
              buyRate: 1,
              sellRate: 1,
              rawBuyRate: 1,
              rawSellRate: 1,
              feedSource: 'IRAQ_MARKET',
            };
          }
          return {
            ...row,
            buyRate: null,
            sellRate: null,
            rawBuyRate: null,
            rawSellRate: null,
            feedSource: null,
          };
        }
        return {
          ...row,
          buyRate: Number(quote.buyRate),
          sellRate: Number(quote.sellRate),
          rawBuyRate: Number(quote.rawBuyRate ?? quote.buyRate),
          rawSellRate: Number(quote.rawSellRate ?? quote.sellRate),
          feedSource: quote.source ?? source,
        };
      }),
    );
    setFilledFromFeed(true);
    if (!silent) toast.success(t('rate.feedFilled', { count: board.length }));
  }

  useEffect(() => {
    if (!feedsQ.data || latest.length === 0 || !branchId) return;
    const key = `${branchId}:${rateType}`;
    if (autoFillKey.current === key) return;
    autoFillKey.current = key;
    applyFeed('SUGGESTED', true);
    // İlk yüklemede kaynak kurlarını forma al.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feedsQ.data, latest.length, branchId, rateType]);

  function updateRow(
    currency: string,
    field: 'buyRate' | 'sellRate',
    value: number,
  ) {
    setRows((prev) =>
      prev.map((r) => (r.currency === currency ? { ...r, [field]: value } : r)),
    );
  }

  function applyBulkPercent() {
    if (bulkPercent === 0) {
      toast.info(t('rate.percentZeroNoChange'));
      return;
    }
    const factor = 1 + bulkPercent / 100;
    const targets = bulkCurrencies && bulkCurrencies.length > 0
      ? new Set(bulkCurrencies)
      : null;
    setRows((prev) =>
      prev.map((r) => {
        if (targets && !targets.has(r.currency)) return r;
        return {
          ...r,
          buyRate: r.buyRate
            ? Number((Number(r.buyRate) * factor).toFixed(6))
            : r.buyRate,
          sellRate: r.sellRate
            ? Number((Number(r.sellRate) * factor).toFixed(6))
            : r.sellRate,
        };
      }),
    );
    toast.success(
      t('rate.bulkPreviewApplied', {
        percent: bulkPercent,
        scope: targets
          ? t('rate.forCurrenciesCount', { count: targets.size })
          : t('rate.forAllRates'),
      }),
    );
  }

  function applyAutoSpread(currency: string) {
    const row = rows.find((r) => r.currency === currency);
    if (!row) return;
    const buy = Number(row.buyRate ?? 0);
    const sell = Number(row.sellRate ?? 0);
    if (!buy || !sell) return;
    const mid = (buy + sell) / 2;
    const buySpread = Number(row.buySpread ?? 0);
    const sellSpread = Number(row.sellSpread ?? 0);
    const newBuy = mid * (1 - buySpread / 100);
    const newSell = mid * (1 + sellSpread / 100);
    setRows((prev) =>
      prev.map((r) =>
        r.currency === currency
          ? {
              ...r,
              buyRate: Number(newBuy.toFixed(6)),
              sellRate: Number(newSell.toFixed(6)),
            }
          : r,
      ),
    );
    toast.success(t('rate.spreadAutoApplied', { currency }));
  }

  function fillFromLatest(currency: string) {
    const latestRow = latest.find((r) => r.currency === currency);
    if (!latestRow || latestRow.buyRate === null || latestRow.sellRate === null) {
      toast.error(t('rate.noCurrentRate', { currency }));
      return;
    }
    setRows((prev) =>
      prev.map((r) =>
        r.currency === currency
          ? { ...r, buyRate: latestRow.buyRate, sellRate: latestRow.sellRate }
          : r,
      ),
    );
  }

  const saveMutation = useMutation({
    mutationFn: async (payload: {
      branchId: string;
      rateType: 'FREE' | 'RAW_FREE';
      rates: Array<{
        currency: string;
        buyRate: number;
        sellRate: number;
        rawBuyRate?: number;
        rawSellRate?: number;
      }>;
      source?: 'MANUAL' | 'MARKET';
      applyToAllBranches?: boolean;
    }) => (await api.post('/exchange-rates/daily-input', payload)).data,
    onSuccess: (data: { updated: number }) => {
      setLastSaved(formatTime(new Date()));
      toast.success(t('rate.ratesUpdated', { count: data.updated }));
      queryClient.invalidateQueries({
        queryKey: ['latest-for-input', branchId, rateType],
      });
      queryClient.invalidateQueries({ queryKey: ['current-rates', branchId] });
    },
    onError: (err: { response?: { data?: { message?: string } }; message?: string }) => {
      toast.error(
        err?.response?.data?.message ?? err?.message ?? t('rate.inputFailed'),
      );
    },
  });

  const bulkAdjustMutation = useMutation({
    mutationFn: async (payload: {
      branchId: string;
      rateType: 'FREE' | 'RAW_FREE';
      percentChange: number;
      currencies?: string[];
    }) => (await api.post('/exchange-rates/bulk-adjust', payload)).data,
    onSuccess: (data: { updated: number; percentChange: number }) => {
      toast.success(
        t('rate.bulkUpdated', { count: data.updated, percent: data.percentChange }),
      );
      queryClient.invalidateQueries({
        queryKey: ['latest-for-input', branchId, rateType],
      });
      queryClient.invalidateQueries({ queryKey: ['current-rates', branchId] });
    },
    onError: (err: { response?: { data?: { message?: string } }; message?: string }) => {
      toast.error(
        err?.response?.data?.message ?? err?.message ?? t('rate.bulkAdjustFailed'),
      );
    },
  });

  function saveAll() {
    if (!branchId) return;
    const filled = rows.filter(
      (r) =>
        r.buyRate !== null &&
        r.sellRate !== null &&
        Number.isFinite(Number(r.buyRate)) &&
        Number.isFinite(Number(r.sellRate)) &&
        Number(r.buyRate) > 0 &&
        Number(r.sellRate) > 0,
    );
    if (filled.length === 0) {
      toast.warning(t('rate.fillAtLeastOne'));
      return;
    }
    saveMutation.mutate({
      branchId,
      rateType,
      applyToAllBranches,
      source: filledFromFeed ? 'MARKET' : 'MANUAL',
      rates: filled.map((r) => ({
        currency: r.currency,
        buyRate: Number(r.buyRate),
        sellRate: Number(r.sellRate),
        rawBuyRate: r.rawBuyRate ?? undefined,
        rawSellRate: r.rawSellRate ?? undefined,
      })),
    });
  }

  function commitBulkAdjust() {
    if (!branchId) return;
    if (bulkPercent === 0) {
      toast.warning(t('rate.percentZeroNoBulk'));
      return;
    }
    const confirm = window.confirm(
      t('rate.bulkConfirm', { type: rateType, percent: bulkPercent }),
    );
    if (!confirm) return;
    bulkAdjustMutation.mutate({
      branchId,
      rateType,
      percentChange: bulkPercent,
      currencies:
        bulkCurrencies && bulkCurrencies.length > 0
          ? bulkCurrencies
          : undefined,
    });
  }

  const filteredRows = useMemo(() => {
    if (!filter) return rows;
    const f = filter.toUpperCase();
    return rows.filter(
      (r) => r.currency.includes(f) || r.name.toLowerCase().includes(filter.toLowerCase()),
    );
  }, [rows, filter]);

  const stats = useMemo(() => {
    const filled = rows.filter((r) => r.buyRate && r.sellRate).length;
    const stale = rows.filter(
      (r) => r.lastUpdateHoursAgo !== null && r.lastUpdateHoursAgo > 24,
    ).length;
    const empty = rows.length - filled;
    return { total: rows.length, filled, stale, empty };
  }, [rows]);

  function computeSpread(currency: string) {
    const row = rows.find((r) => r.currency === currency);
    if (!row?.buyRate || !row?.sellRate) return null;
    const buy = Number(row.buyRate);
    const sell = Number(row.sellRate);
    if (!buy || !sell) return null;
    const spread = sell - buy;
    const spreadPct = (spread / buy) * 100;
    return { spread: spread.toFixed(4), spreadPct: spreadPct.toFixed(3) };
  }

  const saving = saveMutation.isPending || bulkAdjustMutation.isPending;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('rate.dailyInput')}
        description={t('rate.dailyInputDesc')}
        icon={Calculator}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => {
                void feedsQ.refetch().then(() => applyFeed(feedSource));
              }}
              disabled={!branchId || feedsQ.isFetching}
            >
              {feedsQ.isFetching ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="mr-2 h-4 w-4" />
              )}
              {t('vezne.pullRate')}
            </Button>
            <Button
              variant="outline"
              onClick={commitBulkAdjust}
              disabled={!canUpdate || saving || bulkPercent === 0}
              title={t('rate.applyBulkTitle')}
            >
              <TrendingUp className="mr-2 h-4 w-4" />
              {t('rate.bulkApply')}
            </Button>
            <label className="flex items-center gap-2 text-xs text-gray-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={applyToAllBranches}
                onChange={(e) => setApplyToAllBranches(e.target.checked)}
              />
              {t('rate.applyToAllBranches')}
            </label>
            <Button
              onClick={saveAll}
              disabled={!canUpdate || saving || stats.filled === 0}
              className="bg-blue-600 hover:bg-blue-700 text-white shadow-premium"
            >
              {saving ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-2 h-4 w-4" />
              )}
              {saving
                ? t('common.saving')
                : t('rate.saveRatesCount', { count: stats.filled })}
            </Button>
          </div>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>{t('rate.feedTitle')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-gray-600 dark:text-slate-400">{t('rate.feedDesc')}</p>
          <div className="grid gap-3 md:grid-cols-3">
            {(['HAREM', 'IRAQ_MARKET', 'CENTRAL_BANK'] as const).map((id) => {
              const source = feedsQ.data?.sources.find((s) => s.id === id);
              const usd = source?.quotes.find((q) => q.currency === 'USD');
              const label =
                id === 'HAREM'
                  ? t('rate.feedHarem')
                  : id === 'IRAQ_MARKET'
                    ? t('rate.feedIraq')
                    : t('rate.feedCentral');
              const pending = Boolean(branchId) && !feedsQ.data && !feedsQ.isError;
              const errorText =
                source?.id === 'HAREM' && source.error
                  ? t('rate.feedHaremBlocked')
                  : source?.error;
              return (
                <div
                  key={id}
                  className="rounded-lg border border-gray-200 bg-gray-50 p-3 dark:border-slate-700 dark:bg-slate-800"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-sm font-semibold text-gray-900 dark:text-slate-100">{label}</div>
                    <Badge
                      variant="outline"
                      className={
                        pending
                          ? 'text-gray-600'
                          : source?.ok
                            ? 'text-green-700'
                            : 'text-orange-700'
                      }
                    >
                      {pending
                        ? t('common.loading')
                        : source?.ok
                          ? t('rate.feedOk')
                          : t('rate.feedUnavailable')}
                    </Badge>
                  </div>
                  <div className="mt-2 font-mono text-lg text-gray-900 dark:text-slate-50">
                    {usd ? `${usd.buyRate.toFixed(2)} / ${usd.sellRate.toFixed(2)}` : '—'}
                  </div>
                  <div className="text-xs text-gray-500">{t('rate.feedUsd')}</div>
                  {source?.asOf && (
                    <div className="mt-1 text-xs text-gray-500">
                      {t('rate.feedAsOf', { time: source.asOf })}
                    </div>
                  )}
                  {errorText && (
                    <div className="mt-1 text-xs text-orange-600">{errorText}</div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="mb-1 block text-xs text-gray-600 dark:text-slate-400">
                {t('rate.feedFillFrom')}
              </label>
              <select
                value={feedSource}
                onChange={(e) =>
                  setFeedSource(e.target.value as typeof feedSource)
                }
                className={inputClass}
              >
                <option value="SUGGESTED">{t('rate.feedSuggested')}</option>
                <option value="IRAQ_MARKET">{t('rate.feedIraq')}</option>
                <option value="HAREM">{t('rate.feedHarem')}</option>
                <option value="CENTRAL_BANK">{t('rate.feedCentral')}</option>
              </select>
            </div>
            <Button
              variant="outline"
              onClick={() => applyFeed(feedSource)}
              disabled={!feedsQ.data || feedsQ.isFetching}
            >
              {t('rate.feedApply')}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Toolbar */}
      <Card>
        <CardContent className="pt-6">
          <div className="grid gap-4 md:grid-cols-5">
            <div>
              <label className="text-xs text-gray-600 dark:text-slate-400 mb-1 block">
                {t('common.branch')}
              </label>
              <select
                value={branchId}
                onChange={(e) => {
                  setBranchId(e.target.value);
                  setActiveBranchId(e.target.value);
                }}
                className={inputClass}
              >
                <option value="">{t('common.selectDashed')}</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs text-gray-600 dark:text-slate-400 mb-1 block">
                {t('rate.rateType')}
              </label>
              <select
                value={rateType}
                onChange={(e) =>
                  setRateType(e.target.value as 'FREE' | 'RAW_FREE')
                }
                className={inputClass}
              >
                <option value="FREE">{t('rate.freeMarket')}</option>
                <option value="RAW_FREE">{t('rate.typeRawFree')}</option>
              </select>
            </div>

            <div>
              <label className="text-xs text-gray-600 dark:text-slate-400 mb-1 block">
                {t('common.filterLabel')}
              </label>
              <input
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder={t('rate.searchCurrencyPlaceholder')}
                className={inputClass}
              />
            </div>

            <div>
              <label className="text-xs text-gray-600 dark:text-slate-400 mb-1 block">
                {t('rate.bulkPercentLabel')}
              </label>
              <div className="flex gap-1">
                <input
                  type="number"
                  step="0.1"
                  value={bulkPercent}
                  onChange={(e) => setBulkPercent(Number(e.target.value))}
                  className={inputClass}
                  placeholder="±%"
                />
                <Button
                  type="button"
                  variant="outline"
                  className="px-3"
                  onClick={applyBulkPercent}
                  title={t('rate.previewBulkTitle')}
                  disabled={bulkPercent === 0}
                >
                  {bulkPercent > 0 ? (
                    <TrendingUp className="h-4 w-4 text-green-600" />
                  ) : bulkPercent < 0 ? (
                    <TrendingDown className="h-4 w-4 text-red-600" />
                  ) : (
                    <Calculator className="h-4 w-4" />
                  )}
                </Button>
              </div>
            </div>

            <div>
              <label className="text-xs text-gray-600 dark:text-slate-400 mb-1 block">
                {t('common.action')}
              </label>
              <Button
                variant="outline"
                onClick={() => refetch()}
                disabled={!branchId || isRefetching}
                className="w-full"
              >
                {isRefetching ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="mr-2 h-4 w-4" />
                )}
                {t('common.refresh')}
              </Button>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-gray-100 pt-4 dark:border-slate-800">
            <Badge variant="outline">
              {t('rate.enteredCount', { filled: stats.filled, total: stats.total })}
            </Badge>
            {stats.empty > 0 && (
              <Badge variant="outline" className="text-red-600 border-red-200">
                {t('rate.emptyCount', { count: stats.empty })}
              </Badge>
            )}
            {stats.stale > 0 && (
              <Badge variant="outline" className="text-orange-600 border-orange-200">
                <AlertCircle className="mr-1 h-3 w-3" />
                {t('rate.staleCount', { count: stats.stale })}
              </Badge>
            )}
            {lastSaved && (
              <span className="flex items-center gap-1 text-xs text-green-600 dark:text-green-400">
                <CheckCircle2 className="h-3 w-3" />
                {t('rate.lastSaved', { time: lastSaved })}
              </span>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Ana Tablo */}
      <Card>
        <CardHeader>
          <CardTitle>{t('rate.marketRatesTitle', { type: rateType })}</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {!branchId ? (
            <div className="p-12 text-center text-gray-500">
              {t('rate.selectBranchFirst')}
            </div>
          ) : isLoading ? (
            <div className="p-12 text-center text-gray-500">
              <Loader2 className="mx-auto mb-2 h-6 w-6 animate-spin" />
              {t('common.loading')}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="border-b border-gray-200 bg-gray-50 dark:border-slate-700 dark:bg-slate-800">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 dark:text-slate-300">
                      {t('display.currency')}
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 dark:text-slate-300">
                      {t('display.lastUpdate')}
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 dark:text-slate-300">
                      {t('rate.feedSource')}
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 dark:text-slate-300">
                      {t('rate.buyWithCode')}
                    </th>
                    <th className="px-4 py-3 text-center text-xs font-semibold text-gray-600 dark:text-slate-300">
                      {t('rate.spread')}
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 dark:text-slate-300">
                      {t('rate.sellWithCode')}
                    </th>
                    <th className="px-4 py-3 text-center text-xs font-semibold text-gray-600 dark:text-slate-300">
                      {t('common.action')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-slate-700">
                  {filteredRows.map((row) => {
                    const spreadInfo = computeSpread(row.currency);
                    const isStale =
                      row.lastUpdateHoursAgo !== null &&
                      row.lastUpdateHoursAgo > 24;
                    const hasValue = row.buyRate !== null && row.sellRate !== null;
                    return (
                      <tr
                        key={row.currency}
                        className={
                          isStale ? 'bg-orange-50 dark:bg-orange-950/20' : ''
                        }
                      >
                        <td className="px-4 py-3">
                          <div className="font-bold text-gray-900 dark:text-slate-100">
                            {row.currency}
                          </div>
                          <div className="text-xs text-gray-500">{row.name}</div>
                        </td>
                        <td className="px-4 py-3 text-xs text-gray-600 dark:text-slate-400">
                          {row.lastUpdateHoursAgo !== null ? (
                            <span
                              className={
                                isStale
                                  ? 'text-orange-600 font-semibold'
                                  : ''
                              }
                            >
                              {t('rate.hoursAgo', { count: row.lastUpdateHoursAgo })}
                            </span>
                          ) : (
                            <span className="text-red-500 font-semibold">
                              {t('common.none')}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-gray-600 dark:text-slate-400">
                          {row.feedSource
                            ? t(
                                row.feedSource === 'HAREM'
                                  ? 'rate.feedHarem'
                                  : row.feedSource === 'CENTRAL_BANK'
                                    ? 'rate.feedCentral'
                                    : 'rate.feedIraq',
                              )
                            : '—'}
                        </td>
                        <td className="px-4 py-3">
                          <input
                            type="number"
                            step="0.0001"
                            value={row.buyRate ?? ''}
                            onChange={(e) =>
                              updateRow(
                                row.currency,
                                'buyRate',
                                Number(e.target.value),
                              )
                            }
                            className={numberInputClass}
                            placeholder="0.0000"
                            disabled={!canUpdate}
                          />
                        </td>
                        <td className="px-4 py-3 text-center">
                          {spreadInfo ? (
                            <div className="text-xs">
                              <div className="font-mono">
                                {spreadInfo.spread}
                              </div>
                              <div className="text-gray-500">
                                ({spreadInfo.spreadPct}%)
                              </div>
                            </div>
                          ) : (
                            <span className="text-gray-300">-</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <input
                            type="number"
                            step="0.0001"
                            value={row.sellRate ?? ''}
                            onChange={(e) =>
                              updateRow(
                                row.currency,
                                'sellRate',
                                Number(e.target.value),
                              )
                            }
                            className={numberInputClass}
                            placeholder="0.0000"
                            disabled={!canUpdate}
                          />
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex justify-center gap-1">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => applyAutoSpread(row.currency)}
                              title={t('rate.applySpreadAuto')}
                              disabled={
                                !canUpdate || !row.buyRate || !row.sellRate
                              }
                            >
                              <Calculator className="h-3 w-3" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => fillFromLatest(row.currency)}
                              title={t('rate.restoreCurrentRate')}
                              disabled={!canUpdate || !hasValue}
                            >
                              ↺
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {!canUpdate && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-700">
          <AlertCircle className="inline h-4 w-4 mr-1" />
          {t('rate.needPermissionBefore')} <code>rate.update</code>{' '}
          {t('rate.needPermissionAfter')}
        </div>
      )}
    </div>
  );
}
