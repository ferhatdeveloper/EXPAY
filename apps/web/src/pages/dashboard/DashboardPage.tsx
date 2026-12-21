import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { Locale } from '@/lib/format';
import {
  AlertCircle,
  AlertTriangle,
  Activity,
  Banknote,
  Building2,
  CheckCircle,
  Clock,
  Loader2,
  RefreshCw,
  ShoppingCart,
  TrendingDown,
  TrendingUp,
  XCircle,
  X as XIcon,
  Zap,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { useSettingsStore } from '@/stores/settings-store';
import { formatCurrency, formatNumber, formatTime } from '@/lib/format';
import { CurrencyCode } from '@doviz/shared';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { useBranchId } from '@/hooks/use-branch-id';
import { DashboardAccountPanel } from '@/pages/dashboard/DashboardAccountPanel';

// ---------- Types ----------
type Branch = {
  id: string;
  code: string;
  name: string;
  country: string; // 'TR' | 'IQ'
  timezone: string;
  city?: string;
  manager?: string;
  status?: 'active' | 'inactive' | 'maintenance';
};

type VezneMonitorRow = {
  drawerId: string;
  branchId: string;
  code: string;
  name: string;
  status: string;
  userName: string | null;
  balances: Array<{
    currencyCode: string;
    foreignBalance: number;
    tryBalance: number;
  }>;
};

type ReceiptRow = {
  id?: string;
  branchId?: string;
  tryAmount: string | number;
  status: string;
  currencyCode?: string;
  receiptType?: 'BUY' | 'SELL' | string;
  receiptDate?: string;
};

type DashboardSummary = {
  todayRevenue: { value: number; currency: string; delta: number };
  todayFeeProfit: { value: number; currency: string; delta: number };
  todayTransactions: { value: number; delta: number };
  avgTicket: { value: number; currency: string; delta: number };
  openAlerts: number;
};

type BranchStats = {
  branchId: string;
  revenue: number;
  transactionCount: number;
  avgBasket: number;
  cashBalance: number;
};

// ---------- Main Component ----------
export function DashboardPage() {
  const { t, i18n } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const branchIds = user?.branchIds ?? [];
  const branchId = useBranchId();
  const settingsPairBase = useSettingsStore((s) => s.defaultPairBase);
  const settingsPairQuote = useSettingsStore((s) => s.defaultPairQuote);

  const [now, setNow] = useState(new Date());
  const [lastSync, setLastSync] = useState<Date | null>(new Date());
  const [isSyncing, setIsSyncing] = useState(false);
  const [startDate, setStartDate] = useState<string>('');
  const [autoRefresh, setAutoRefresh] = useState(true);

  // Saat (saniyede bir)
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  // 30 sn auto refresh
  useEffect(() => {
    if (!autoRefresh) return;
    const id = setInterval(() => {
      refetchAll();
      setLastSync(new Date());
    }, 30_000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRefresh]);

  // ===== Queries =====
  const branchesQ = useQuery({
    queryKey: ['branches-all'],
    queryFn: () =>
      api.get('/branches').then((r) => (Array.isArray(r.data) ? r.data : r.data?.items ?? []) as Branch[]),
  });

  const monitorQ = useQuery({
    queryKey: ['vezne-monitor-all', branchIds.join(',')],
    queryFn: async () => {
      if (!branchIds.length) return [] as VezneMonitorRow[];
      const results = await Promise.all(
        branchIds.map((id) =>
          api
            .get('/vezne/monitor', { params: { branchId: id } })
            .then((r) =>
              ((Array.isArray(r.data) ? r.data : []) as VezneMonitorRow[]).map((row) => ({
                ...row,
                branchId: id,
              })),
            )
            .catch(() => [] as VezneMonitorRow[]),
        ),
      );
      return results.flat();
    },
    enabled: branchIds.length > 0,
    refetchInterval: autoRefresh ? 30_000 : false,
  });

  // Default pair anlık kur (settings'ten)
  const defaultPairQ = useQuery({
    queryKey: ['default-pair-rate', branchId, settingsPairBase, settingsPairQuote],
    queryFn: () =>
      api
        .get('/exchange-rates/current', { params: { branchId } })
        .then((r) => {
          const arr = (Array.isArray(r.data) ? r.data : []) as Array<{
            code: string;
            buyRate: number;
            sellRate: number;
          }>;
          return arr.find((x) => x.code === settingsPairBase) ?? null;
        })
        .catch(() => null),
    enabled: !!branchId,
    refetchInterval: autoRefresh ? 30_000 : false,
  });

  const summaryQ = useQuery({
    queryKey: ['dashboard-summary', branchId],
    queryFn: () =>
      api.get('/dashboard/summary', { params: branchId ? { branchId } : undefined }).then((r) => r.data as DashboardSummary),
    refetchInterval: autoRefresh ? 30_000 : false,
  });

  const receiptsQ = useQuery({
    queryKey: ['dashboard-receipts-today', branchIds.join(','), startDate],
    queryFn: async () => {
      if (!branchIds.length) return [] as ReceiptRow[];
      const day = startDate || new Date().toISOString().slice(0, 10);
      const results = await Promise.all(
        branchIds.map(async (id) => {
          const items: ReceiptRow[] = [];
          let page = 1;
          let total = 0;
          do {
            const res = await api.get('/vezne/receipts', {
              params: {
                branchId: id,
                startDate: `${day}T00:00:00.000`,
                endDate: `${day}T23:59:59.999`,
                status: 'POSTED',
                page,
                pageSize: 200,
              },
            });
            const batch = (res.data?.items ?? []) as ReceiptRow[];
            total = Number(res.data?.total ?? batch.length);
            items.push(...batch.map((row) => ({ ...row, branchId: id })));
            page += 1;
          } while (items.length < total && page <= 20);
          return items;
        }),
      );
      return results.flat();
    },
    enabled: branchIds.length > 0,
    refetchInterval: autoRefresh ? 30_000 : false,
  });

  const branches = branchesQ.data ?? [];
  const monitorRows = monitorQ.data ?? [];
  const todayReceipts = receiptsQ.data ?? [];
  const summary = summaryQ.data;

  // ===== Derived =====
  const branchStats: BranchStats[] = useMemo(() => {
    return branches.map((b) => {
      const receipts = todayReceipts.filter((r) => r.branchId === b.id);
      const revenue = receipts.reduce((sum, r) => sum + Number(r.tryAmount || 0), 0);
      const rows = monitorRows.filter((r) => r.branchId === b.id);
      const cashBalance = rows.reduce(
        (sum, r) =>
          sum +
          (r.balances?.reduce((s, b2) => {
            if (b2.currencyCode === 'IQD') return s + Number(b2.tryBalance || b2.foreignBalance || 0);
            return s + Number(b2.foreignBalance || 0);
          }, 0) ?? 0),
        0,
      );
      return {
        branchId: b.id,
        revenue,
        transactionCount: receipts.length,
        avgBasket: receipts.length > 0 ? revenue / receipts.length : 0,
        cashBalance,
      };
    });
  }, [branches, monitorRows, todayReceipts]);

  // KPI totals — şube filtresi header’daki aktif şubeden gelir
  const totalRevenue = Number(summary?.todayRevenue?.value ?? 0);
  const totalTransactions = Number(summary?.todayTransactions?.value ?? 0);
  const avgBasket = Number(summary?.avgTicket?.value ?? 0);
  const pairLocale = ((i18n.language || 'tr').split('-')[0] as Locale);
  const pairSpread =
    defaultPairQ.data && defaultPairQ.data.buyRate > 0
      ? (((defaultPairQ.data.sellRate - defaultPairQ.data.buyRate) / defaultPairQ.data.buyRate) * 100).toFixed(2)
      : null;

  // Kritik uyarılar (düşük kasa veya bakımdaki şube)
  const criticalAlerts = useMemo(() => {
    const alerts: { id: string; severity: 'critical' | 'warning'; branchName: string; message: string }[] =
      [];
    branches.forEach((b) => {
      const rows = monitorRows.filter((r) => r.branchId === b.id && r.status === 'OPEN');
      if (!rows.length) return;
      const openCash = rows.reduce(
        (sum, r) =>
          sum +
          (r.balances?.reduce((s, b2) => s + Number(b2.foreignBalance || b2.tryBalance || 0), 0) ?? 0),
        0,
      );
      if (openCash < 1000 && b.country === 'IQ') {
        alerts.push({
          id: `low-${b.id}`,
          severity: 'critical',
          branchName: b.name,
          message: t('dashboard.lowCashAlert'),
        });
      }
      if (b.status === 'maintenance') {
        alerts.push({
          id: `maint-${b.id}`,
          severity: 'warning',
          branchName: b.name,
          message: t('dashboard.maintenanceAlert'),
        });
      }
    });
    return alerts;
  }, [branches, monitorRows, t]);

  const unresolvedAlerts = criticalAlerts;

  // Top / Bottom performing stores (revenue bazlı)
  const activeStats = useMemo(
    () => branchStats.filter((s) => (s.revenue || 0) > 0 || (s.transactionCount || 0) > 0),
    [branchStats],
  );

  const topStores = useMemo(
    () =>
      [...activeStats]
        .sort((a, b) => (b.revenue || 0) - (a.revenue || 0))
        .slice(0, 5)
        .map((s) => ({ ...s, store: branches.find((b) => b.id === s.branchId)! })),
    [activeStats, branches],
  );

  const bottomStores = useMemo(
    () =>
      [...activeStats]
        .sort((a, b) => (a.revenue || 0) - (b.revenue || 0))
        .slice(0, 5)
        .map((s) => ({ ...s, store: branches.find((b) => b.id === s.branchId)! })),
    [activeStats, branches],
  );

  const refetchAll = () => {
    branchesQ.refetch();
    monitorQ.refetch();
    summaryQ.refetch();
    receiptsQ.refetch();
    setLastSync(new Date());
  };

  const formatDelta = (delta?: number) => {
    const value = Number(delta ?? 0);
    const signed = `${value > 0 ? '+' : ''}${value.toFixed(1)}`;
    return t('dashboard.todayRevenueChange', { delta: signed });
  };

  const handleSync = () => {
    setIsSyncing(true);
    refetchAll();
    setTimeout(() => {
      setIsSyncing(false);
      setStartDate('');
    }, 1200);
  };

  // Para birimi kısaltma (IQD / TRY) — locale'e göre
  const fmtMoney = (value: number, _country: string) => {
    const loc: Locale = ((i18n.language || 'tr').split('-')[0] as Locale);
    return formatCurrency(value, CurrencyCode.IQD, loc);
  };

  return (
    <div className="space-y-2.5">
      {/* Mobil özet başlığı — masaüstü kontrol paneli telefonda gösterilmez */}
      <div className="flex items-center justify-between gap-2 lg:hidden">
        <h1 className="text-base font-extrabold text-gray-900 dark:text-slate-50">{t('mobile.navSummary')}</h1>
        <span className="text-xs tabular-nums text-gray-500 dark:text-slate-400">{formatTime(now)}</span>
      </div>

      {/* ============= HEADER (masaüstü) ============= */}
      <div className="hidden rounded-lg border border-gray-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:block">
        <div className="flex flex-nowrap items-center justify-between gap-x-2 px-3 py-1.5">
          <div className="flex min-w-0 shrink items-center gap-x-2">
            <div className="min-w-0">
              <h1 className="truncate text-sm font-semibold leading-5 text-gray-900 dark:text-slate-50">
                {t('dashboard.title')}
              </h1>
              <p className="truncate text-[11px] leading-4 text-gray-500 dark:text-slate-400">
                {t('dashboard.subtitle', { count: branches.length })}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-nowrap items-center gap-1.5">
            {/* Last Sync Display */}
            {lastSync && (
              <div className="flex flex-col items-end leading-tight">
                <span className="text-[9px] font-medium uppercase tracking-wider text-gray-500 dark:text-slate-400">
                  {t('dashboard.lastSync')}
                </span>
                <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                  {lastSync.toLocaleString(i18n.language || 'tr')}
                </span>
              </div>
            )}

            {/* Date Selection */}
            <div
              className={`relative shrink-0 [&>span]:!h-8 [&>span>span]:!h-8 [&>span>span]:!min-h-8 [&>span>span]:px-1.5 [&>span>span]:text-xs ${
                startDate ? 'w-[132px]' : 'w-8'
              }`}
            >
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className={`h-8 rounded-md border border-gray-200 bg-gray-50 text-xs text-gray-900 focus:ring-2 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 ${
                  startDate ? 'w-[132px]' : 'w-8'
                }`}
                title={t('dashboard.syncDate')}
              />
              {startDate && (
                <button
                  onClick={() => setStartDate('')}
                  className="absolute -right-1.5 -top-1.5 rounded-full bg-gray-200 p-0.5 text-gray-600 transition-colors hover:bg-gray-300 dark:bg-slate-700 dark:text-slate-200 dark:hover:bg-slate-600"
                >
                  <XCircle className="h-3 w-3" />
                </button>
              )}
            </div>

            {/* Refresh Button */}
            <Button
              type="button"
              onClick={handleSync}
              disabled={isSyncing}
              aria-label={isSyncing ? t('common.refreshing') : t('common.refresh')}
              title={
                isSyncing
                  ? t('common.refreshing')
                  : startDate
                    ? t('dashboard.syncFromDate')
                    : t('common.refresh')
              }
              className="h-8 w-8 shrink-0 bg-blue-600 p-0 text-white shadow-sm transition-all hover:bg-blue-700 active:scale-95"
            >
              {isSyncing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
            </Button>

            {/* Last Update Clock */}
            <div className="flex h-8 items-center gap-1.5 rounded-md bg-gray-50 px-2 text-xs text-gray-600 dark:bg-slate-800 dark:text-slate-300">
              <Clock className="h-3.5 w-3.5" />
              <span className="tabular-nums">{formatTime(now)}</span>
            </div>

            {/* Auto Refresh Indicator (toggleable) */}
            <button
              type="button"
              onClick={() => setAutoRefresh((v) => !v)}
              className={`flex h-8 items-center gap-1.5 rounded-md px-2 text-xs transition-colors ${
                autoRefresh
                  ? 'bg-green-50 text-green-700 hover:bg-green-100 dark:bg-emerald-900/30 dark:text-emerald-300'
                  : 'bg-gray-100 text-gray-500 hover:bg-gray-200 dark:bg-slate-800 dark:text-slate-400'
              }`}
              title={t('dashboard.autoRefreshToggle')}
            >
              <Zap className="h-3.5 w-3.5" />
              <span>{autoRefresh ? t('dashboard.autoRefreshOn') : t('dashboard.autoRefreshOff')}</span>
            </button>
          </div>
        </div>
      </div>

      <DashboardAccountPanel />

      {/* Masaüstü KPI / mağaza tablosu — telefonda hesap özeti yeter */}
      <div className="hidden min-w-0 lg:block">
        <div className="mx-auto max-w-[1600px] space-y-2.5 sm:space-y-6">
          {/* KPI Cards — 5 özet + anlık kur, masaüstünde tek satır */}
          <div className="grid grid-cols-6 gap-2">
            {/* Total Revenue */}
            <Card className="min-w-0 border-gray-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <CardContent className="p-2.5">
                <div className="mb-1.5 flex items-center justify-between">
                  <div className="flex h-7 w-7 items-center justify-center rounded-md bg-blue-100 dark:bg-blue-900/40">
                    <Banknote className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  </div>
                  <TrendingUp className="h-4 w-4 text-green-600 dark:text-green-400" />
                </div>
                <div className="truncate text-base font-bold tabular-nums leading-tight text-gray-900 dark:text-slate-50 xl:text-lg">
                  {totalRevenue > 0
                    ? fmtMoney(totalRevenue, 'IQ')
                    : '—'}
                </div>
                <div className="mt-0.5 truncate text-[11px] leading-4 text-gray-600 dark:text-slate-400">{t('dashboard.todayRevenue')}</div>
                <div className="mt-1 truncate text-[10px] leading-4 text-green-600 dark:text-green-400">{formatDelta(summary?.todayRevenue?.delta)}</div>
              </CardContent>
            </Card>

            <Card className="min-w-0 border-gray-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <CardContent className="p-2.5">
                <div className="mb-1.5 flex items-center justify-between">
                  <div className="flex h-7 w-7 items-center justify-center rounded-md bg-emerald-100 dark:bg-emerald-900/40">
                    <TrendingUp className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  </div>
                </div>
                <div className="truncate text-base font-bold tabular-nums leading-tight text-gray-900 dark:text-slate-50 xl:text-lg">
                  {fmtMoney(Number(summary?.todayFeeProfit?.value ?? 0), 'IQ')}
                </div>
                <div className="mt-0.5 truncate text-[11px] leading-4 text-gray-600 dark:text-slate-400">{t('dashboard.todayFeeProfit')}</div>
                <div className="mt-1 truncate text-[10px] leading-4 text-emerald-600 dark:text-emerald-400">{formatDelta(summary?.todayFeeProfit?.delta)}</div>
              </CardContent>
            </Card>

            {/* Transactions */}
            <Card className="min-w-0 border-gray-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <CardContent className="p-2.5">
                <div className="mb-1.5 flex items-center justify-between">
                  <div className="flex h-7 w-7 items-center justify-center rounded-md bg-green-100 dark:bg-green-900/40">
                    <ShoppingCart className="h-4 w-4 text-green-600 dark:text-green-400" />
                  </div>
                  <TrendingUp className="h-4 w-4 text-green-600 dark:text-green-400" />
                </div>
                <div className="truncate text-base font-bold tabular-nums leading-tight text-gray-900 dark:text-slate-50 xl:text-lg">
                  {totalTransactions.toLocaleString((i18n.language || 'tr'))}
                </div>
                <div className="mt-0.5 truncate text-[11px] leading-4 text-gray-600 dark:text-slate-400">{t('dashboard.transactions')}</div>
                <div className="mt-1 truncate text-[10px] leading-4 text-green-600 dark:text-green-400">{formatDelta(summary?.todayTransactions?.delta)}</div>
              </CardContent>
            </Card>

            {/* Avg Basket */}
            <Card className="min-w-0 border-gray-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <CardContent className="p-2.5">
                <div className="mb-1.5 flex items-center justify-between">
                  <div className="flex h-7 w-7 items-center justify-center rounded-md bg-orange-100 dark:bg-orange-900/40">
                    <Activity className="h-4 w-4 text-orange-600 dark:text-orange-400" />
                  </div>
                  <TrendingUp className="h-4 w-4 text-green-600 dark:text-green-400" />
                </div>
                <div className="truncate text-base font-bold tabular-nums leading-tight text-gray-900 dark:text-slate-50 xl:text-lg">
                  {avgBasket > 0
                    ? fmtMoney(avgBasket, 'IQ')
                    : '—'}
                </div>
                <div className="mt-0.5 truncate text-[11px] leading-4 text-gray-600 dark:text-slate-400">{t('dashboard.avgBasket')}</div>
                <div className="mt-1 truncate text-[10px] leading-4 text-green-600 dark:text-green-400">{formatDelta(summary?.avgTicket?.delta)}</div>
              </CardContent>
            </Card>

            {/* Alerts */}
            <Card className="min-w-0 border-gray-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <CardContent className="p-2.5">
                <div className="mb-1.5 flex items-center justify-between">
                  <div className="flex h-7 w-7 items-center justify-center rounded-md bg-red-100 dark:bg-red-900/40">
                    <AlertCircle className="h-4 w-4 text-red-600 dark:text-red-400" />
                  </div>
                  {criticalAlerts.filter((a) => a.severity === 'critical').length > 0 && (
                    <div className="flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-[10px] font-bold text-white">
                      {criticalAlerts.filter((a) => a.severity === 'critical').length}
                    </div>
                  )}
                </div>
                <div className="truncate text-base font-bold tabular-nums leading-tight text-gray-900 dark:text-slate-50 xl:text-lg">
                  {summary?.openAlerts ?? unresolvedAlerts.length}
                </div>
                <div className="mt-0.5 truncate text-[11px] leading-4 text-gray-600 dark:text-slate-400">{t('dashboard.openAlerts')}</div>
                <div className="mt-1 truncate text-[10px] leading-4 text-red-600 dark:text-red-400">
                  {criticalAlerts.filter((a) => a.severity === 'critical').length} {t('dashboard.criticalCount')}
                </div>
              </CardContent>
            </Card>

            {/* Default Pair (settings'ten) — alış/satış alt alta, slash kırılması yok */}
            <Card className="min-w-0 border-gray-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <CardContent className="p-2.5">
                <div className="mb-1.5 flex items-center justify-between">
                  <div className="flex h-7 w-7 items-center justify-center rounded-md bg-purple-100 dark:bg-purple-900/40">
                    <Activity className="h-4 w-4 text-purple-600 dark:text-purple-400" />
                  </div>
                  {pairSpread != null && (
                    <div className="flex items-center gap-0.5 text-[10px] font-semibold text-green-600 dark:text-green-400">
                      <TrendingUp className="h-3 w-3" />
                      %{pairSpread}
                    </div>
                  )}
                </div>
                <div className="space-y-1">
                  <div>
                    <div className="text-[10px] font-medium leading-3 text-gray-500 dark:text-slate-400">{t('common.buy')}</div>
                    <div className="text-[13px] font-bold tabular-nums leading-tight text-gray-900 dark:text-slate-50">
                      {defaultPairQ.data ? formatNumber(defaultPairQ.data.buyRate, pairLocale, 4) : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-medium leading-3 text-gray-500 dark:text-slate-400">{t('common.sell')}</div>
                    <div className="text-[13px] font-bold tabular-nums leading-tight text-gray-900 dark:text-slate-50">
                      {defaultPairQ.data ? formatNumber(defaultPairQ.data.sellRate, pairLocale, 4) : '—'}
                    </div>
                  </div>
                </div>
                <div className="mt-1 text-[11px] leading-4 text-gray-600 dark:text-slate-400">
                  {t('dashboard.defaultPairRate', { base: settingsPairBase, quote: settingsPairQuote })}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Critical Alerts Banner */}
          {criticalAlerts.length > 0 && (
            <div className="rounded-lg border-l-4 border-red-600 bg-red-50 p-4 dark:bg-red-950/30">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-6 w-6 flex-shrink-0 text-red-600" />
                <div className="flex-1">
                  <div className="mb-2 font-medium text-red-900 dark:text-red-200">
                    {t('dashboard.criticalAlerts')}
                  </div>
                  <div className="space-y-2">
                    {criticalAlerts.slice(0, 3).map((alert) => (
                      <div
                        key={alert.id}
                        className="flex items-center justify-between rounded bg-white p-2 dark:bg-slate-900"
                      >
                        <div className="flex items-center gap-3">
                          <span className="text-sm font-medium text-gray-900 dark:text-slate-100">
                            {alert.branchName}
                          </span>
                          <span className="text-sm text-gray-700 dark:text-slate-300">
                            {alert.message}
                          </span>
                        </div>
                        <Button size="sm" className="h-7 bg-red-600 px-3 text-xs hover:bg-red-700">
                          {t('dashboard.examine')}
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Charts Row */}
          <div className="hidden gap-3 lg:grid lg:grid-cols-2 lg:gap-6">
            {/* Top Performing Stores */}
            <Card className="border-gray-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <CardHeader className="border-b border-gray-200 dark:border-slate-800">
                <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
                  <TrendingUp className="h-5 w-5 text-green-600" />
                  {t('dashboard.topPerforming')}
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-4">
                <div className="space-y-3">
                  {topStores.length === 0 ? (
                    <div className="py-8 text-center text-sm text-gray-400">{t('dashboard.noData')}</div>
                  ) : (
                    topStores.map((item, index) => (
                      <div key={item.branchId} className="flex items-center gap-3">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-green-100 text-sm text-green-700 dark:bg-green-900/40 dark:text-green-300">
                          #{index + 1}
                        </div>
                        <div className="flex-1">
                          <div className="text-sm font-medium text-gray-900 dark:text-slate-100">
                            {item.store?.name}
                          </div>
                          <div className="text-xs text-gray-600 dark:text-slate-400">
                            {item.store?.city || item.store?.country}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-sm font-medium text-gray-900 dark:text-slate-100">
                            {fmtMoney(item.revenue || 0, item.store?.country || 'TR')}
                          </div>
                          <div className="text-xs text-gray-600 dark:text-slate-400">
                            {item.transactionCount} {t('dashboard.transactionsCount')}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Bottom Performing Stores */}
            <Card className="border-gray-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <CardHeader className="border-b border-gray-200 dark:border-slate-800">
                <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
                  <TrendingDown className="h-5 w-5 text-orange-600" />
                  {t('dashboard.bottomPerforming')}
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-4">
                <div className="space-y-3">
                  {bottomStores.length === 0 ? (
                    <div className="py-8 text-center text-sm text-gray-400">{t('dashboard.noData')}</div>
                  ) : (
                    bottomStores.map((item, index) => (
                      <div key={item.branchId} className="flex items-center gap-3">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-100 text-sm text-orange-700 dark:bg-orange-900/40 dark:text-orange-300">
                          #{index + 1}
                        </div>
                        <div className="flex-1">
                          <div className="text-sm font-medium text-gray-900 dark:text-slate-100">
                            {item.store?.name}
                          </div>
                          <div className="text-xs text-gray-600 dark:text-slate-400">
                            {item.store?.city || item.store?.country}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-sm font-medium text-gray-900 dark:text-slate-100">
                            {fmtMoney(item.revenue || 0, item.store?.country || 'TR')}
                          </div>
                          <div className="text-xs text-gray-600 dark:text-slate-400">
                            {item.transactionCount} {t('dashboard.transactionsCount')}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* All Stores Table */}
          <Card className="border-gray-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <CardHeader className="border-b border-gray-200 dark:border-slate-800">
              <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
                <Building2 className="h-5 w-5 text-blue-600" />
                {t('dashboard.allStoresLive')}
              </CardTitle>
            </CardHeader>
            <div className="overflow-x-auto lg:overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-200 bg-gray-50 dark:border-slate-800 dark:bg-slate-900">
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 dark:text-slate-400">
                      {t('dashboard.branchCode')}
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 dark:text-slate-400">
                      {t('dashboard.branchName')}
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 dark:text-slate-400">
                      {t('dashboard.region')}
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 dark:text-slate-400">
                      {t('dashboard.manager')}
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 dark:text-slate-400">
                      {t('dashboard.todayRevenue')}
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 dark:text-slate-400">
                      {t('dashboard.transactionsCount')}
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 dark:text-slate-400">
                      {t('dashboard.avgBasketLabel')}
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 dark:text-slate-400">
                      {t('dashboard.cash')}
                    </th>
                    <th className="px-4 py-3 text-center text-xs font-semibold text-gray-600 dark:text-slate-400">
                      {t('common.status')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {branches.length === 0 ? (
                    <tr>
                      <td
                        colSpan={9}
                        className="px-4 py-8 text-center text-sm text-gray-400 dark:text-slate-500"
                      >
                        {t('dashboard.noBranchesFound')}
                      </td>
                    </tr>
                  ) : (
                    branches.map((store) => {
                      const stats = branchStats.find((s) => s.branchId === store.id);
                      return (
                        <tr
                          key={store.id}
                          className="cursor-pointer border-b border-gray-100 transition-colors hover:bg-gray-50 dark:border-slate-800 dark:hover:bg-slate-800/50"
                        >
                          <td className="px-4 py-3 font-mono text-sm font-medium text-gray-900 dark:text-slate-100">
                            {store.code}
                          </td>
                          <td className="px-4 py-3">
                            <div className="text-sm font-medium text-gray-900 dark:text-slate-100">
                              {store.name}
                            </div>
                            <div className="text-xs text-gray-600 dark:text-slate-400">
                              {store.city || store.timezone}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-sm text-gray-700 dark:text-slate-300">
                            <Badge variant="outline" className="gap-1">
                              {store.country === 'TR' ? '🇹🇷 TR' : store.country === 'IQ' ? '🇮🇶 IQ' : store.country}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-sm text-gray-700 dark:text-slate-300">
                            {store.manager || '—'}
                          </td>
                          <td className="px-4 py-3 text-right text-sm font-medium text-gray-900 dark:text-slate-100">
                            {fmtMoney(stats?.revenue || 0, store.country)}
                          </td>
                          <td className="px-4 py-3 text-right text-sm text-gray-700 dark:text-slate-300">
                            {stats?.transactionCount ?? '—'}
                          </td>
                          <td className="px-4 py-3 text-right text-sm text-gray-700 dark:text-slate-300">
                            {stats?.avgBasket ? fmtMoney(stats.avgBasket, store.country) : '—'}
                          </td>
                          <td className="px-4 py-3 text-right text-sm text-gray-700 dark:text-slate-300">
                            {stats?.cashBalance ? stats.cashBalance.toLocaleString(i18n.language || 'tr') : '—'}
                          </td>
                          <td className="px-4 py-3 text-center">
                            {(store.status ?? 'active') === 'active' && (
                              <span className="inline-flex items-center gap-1 rounded bg-green-100 px-2 py-1 text-xs text-green-700 dark:bg-green-900/40 dark:text-green-300">
                                <CheckCircle className="h-3 w-3" />
                                {t('dashboard.storeActive')}
                              </span>
                            )}
                            {(store.status ?? 'active') === 'inactive' && (
                              <span className="inline-flex items-center gap-1 rounded bg-gray-100 px-2 py-1 text-xs text-gray-700 dark:bg-slate-800 dark:text-slate-300">
                                <XCircle className="h-3 w-3" />
                                {t('dashboard.storeInactive')}
                              </span>
                            )}
                            {(store.status ?? 'active') === 'maintenance' && (
                              <span className="inline-flex items-center gap-1 rounded bg-orange-100 px-2 py-1 text-xs text-orange-700 dark:bg-orange-900/40 dark:text-orange-300">
                                <AlertCircle className="h-3 w-3" />
                                {t('dashboard.storeMaintenance')}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

// Kullanılmayan import uyarılarını önlemek için alias
void XIcon;
