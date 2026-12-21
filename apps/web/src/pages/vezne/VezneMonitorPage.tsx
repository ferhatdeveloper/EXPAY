import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Activity, Banknote, CircleDollarSign, Users, RefreshCw, Clock } from 'lucide-react';
import { toast } from 'sonner';
import { DevExGrid, type DevExColumn } from '@/components/shared/DevExGrid';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { StatCard } from '@/components/ui/stat-card';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { currentNumberLocale, formatDateTime, isPreciousMetalCode } from '@/lib/format';
import { useBranchId } from '@/hooks/use-branch-id';

export function VezneMonitorPage() {
  const { t } = useTranslation();
  const branchId = useBranchId();
  const queryClient = useQueryClient();
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const { data: items = [], refetch, isFetching } = useQuery({
    queryKey: ['vezne-monitor', branchId],
    queryFn: () => api.get('/vezne/monitor', { params: { branchId } }).then((r) => r.data),
    enabled: !!branchId,
    refetchInterval: 10_000,
  });

  const toggleDrawer = useMutation({
    mutationFn: ({ id, open }: { id: string; open: boolean }) =>
      api.post(`/vezne/cash-drawers/${id}/${open ? 'open' : 'close'}`, { branchId }).then((r) => r.data),
    onSuccess: (_data, vars) => {
      toast.success(vars.open ? t('vezne.drawerOpened') : t('vezne.drawerClosedToast'));
      queryClient.invalidateQueries({ queryKey: ['vezne-monitor', branchId] });
      queryClient.invalidateQueries({ queryKey: ['cash-drawers', branchId] });
    },
    onError: (e: { response?: { data?: { message?: string } } }) =>
      toast.error(e?.response?.data?.message ?? t('common.error')),
  });

  const list = items as any[];
  const columns: DevExColumn<any>[] = [
    {
      key: 'name',
      caption: t('vezne.vezne'),
      dataField: 'name',
      render: (it) => <span className="font-medium text-gray-900 dark:text-slate-100">{it.name}</span>,
    },
    {
      key: 'userName',
      caption: t('vezne.userName'),
      calculateCellValue: (it) => it.userName ?? t('vezne.assigned'),
      render: (it) => (
        <span className="text-sm text-gray-700 dark:text-slate-300">{it.userName ?? t('vezne.assigned')}</span>
      ),
    },
    {
      key: 'status',
      caption: t('common.status'),
      dataField: 'status',
      calculateCellValue: (it) =>
        it.status === 'OPEN' ? t('status.open') : it.status === 'CLOSED' ? t('status.closed') : it.status,
      render: (it) => (
        <Badge
          className={
            it.status === 'OPEN'
              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
              : 'bg-gray-100 text-gray-600 dark:bg-slate-800 dark:text-slate-400'
          }
        >
          {it.status === 'OPEN' ? t('status.open') : it.status === 'CLOSED' ? t('status.closed') : it.status}
        </Badge>
      ),
    },
    {
      key: 'transactionCount',
      caption: t('common.actions'),
      dataField: 'transactionCount',
      alignment: 'right',
      render: (it) => (
        <span className="font-mono text-gray-900 dark:text-slate-100">{it.transactionCount ?? 0}</span>
      ),
    },
    {
      key: 'balances',
      caption: t('vezne.drawerBalance'),
      alignment: 'right',
      calculateCellValue: (it) =>
        (it.balances ?? [])
          .map((b: { currencyCode: string; foreignBalance: number }) => `${b.foreignBalance} ${b.currencyCode}`)
          .join(' · '),
      render: (it) => {
        const rows = (it.balances ?? []) as Array<{ currencyCode: string; foreignBalance: number }>;
        if (!rows.length) {
          return <span className="font-mono text-gray-500">0</span>;
        }
        return (
          <div className="flex flex-col items-end gap-0.5 font-mono text-sm">
            {rows.map((b) => {
              const amount = Number(b.foreignBalance ?? 0);
              return (
                <span
                  key={b.currencyCode}
                  className={amount < 0 ? 'font-semibold text-rose-600' : 'text-gray-900 dark:text-slate-100'}
                >
                  {amount.toLocaleString(currentNumberLocale(), {
                    minimumFractionDigits: b.currencyCode === 'IQD' ? 0 : isPreciousMetalCode(b.currencyCode) ? 4 : 2,
                  })}{' '}
                  {isPreciousMetalCode(b.currencyCode) ? `${b.currencyCode} g` : b.currencyCode}
                </span>
              );
            })}
          </div>
        );
      },
    },
    {
      key: 'drawerAction',
      caption: t('common.actions'),
      render: (it) => (
        <button
          type="button"
          className="rounded-md bg-blue-600 px-2 py-1 text-xs font-medium text-white hover:bg-blue-700"
          disabled={toggleDrawer.isPending}
          onClick={() => toggleDrawer.mutate({ id: it.drawerId, open: it.status !== 'OPEN' })}
        >
          {it.status === 'OPEN' ? t('vezne.closeDrawer') : t('vezne.openDrawer')}
        </button>
      ),
    },
  ];
  const balances = list.flatMap((i) => i.balances ?? []);
  const total = (code: string) =>
    balances.filter((b) => b.currencyCode === code).reduce((s, b) => s + Number(b.tryBalance || 0), 0);
  const metalGrams = (code: string) =>
    balances.filter((b) => b.currencyCode === code).reduce((s, b) => s + Number(b.foreignBalance || 0), 0);

  return (
    <div className="-mx-3 -my-3 min-h-[calc(100dvh-3.5rem)] bg-gray-50 dark:bg-slate-950 sm:-mx-4 sm:-my-4 lg:-mx-6 lg:-my-6">
      <div className="border-b bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="px-3 py-3 sm:px-6 sm:py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-gray-900 dark:text-slate-50">
                <Activity className="h-6 w-6 text-blue-600" />
                {t('vezne.monitor')}
              </h1>
              <p className="mt-1 flex items-center gap-2 text-sm text-gray-600 dark:text-slate-400">
                <Clock className="h-3 w-3" />
                {formatDateTime(now)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700 dark:border-emerald-900/40 dark:bg-emerald-900/40 dark:text-emerald-300">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                {t('vezne.autoRefresh')}
              </span>
              <button
                onClick={() => refetch()}
                className="inline-flex items-center gap-2 rounded-lg bg-gray-100 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-200 transition-colors"
              >
                <RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
                {t('common.refresh')}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-4 p-3 sm:space-y-6 sm:p-4 lg:p-6">
        {/* KPI */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4">
          <StatCard
            title={t('vezne.totalTry')}
            value={`IQD ${total('IQD').toLocaleString(currentNumberLocale())}`}
            icon={<CircleDollarSign className="h-5 w-5" />}
            tone="blue"
          />
          <StatCard
            title={t('vezne.totalUsd')}
            value={`IQD ${total('USD').toLocaleString(currentNumberLocale())}`}
            icon={<Banknote className="h-5 w-5" />}
            tone="emerald"
          />
          <StatCard
            title={t('vezne.todayTransactions')}
            value={String(list.reduce((s, i) => s + (i.transactionCount ?? 0), 0))}
            icon={<Activity className="h-5 w-5" />}
            tone="amber"
          />
          <StatCard
            title={t('vezne.activeVezne')}
            value={`${list.filter((i) => i.status === 'OPEN').length}/${list.length}`}
            icon={<Users className="h-5 w-5" />}
            tone="rose"
          />
          <StatCard
            title={t('gold.goldStock')}
            value={`${metalGrams('XAU').toLocaleString(currentNumberLocale(), { minimumFractionDigits: 4, maximumFractionDigits: 4 })} g`}
            icon={<Banknote className="h-5 w-5" />}
            tone="amber"
          />
          <StatCard
            title={t('gold.silverStock')}
            value={`${metalGrams('XAG').toLocaleString(currentNumberLocale(), { minimumFractionDigits: 4, maximumFractionDigits: 4 })} g`}
            icon={<Banknote className="h-5 w-5" />}
            tone="blue"
          />
        </div>

        {/* Currency Bakiyeleri */}
        <Card className="bg-white dark:bg-slate-900 rounded-lg shadow-sm border border-gray-200 dark:border-slate-800">
          <CardHeader className="border-b border-gray-200 dark:border-slate-800 p-4">
            <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
              <CircleDollarSign className="h-5 w-5 text-blue-600" />
              {t('vezne.currencyBalances')}
            </CardTitle>
            <CardDescription className="text-gray-600 dark:text-slate-400">
              {t('vezne.currencyBalancesDesc')}
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {balances.length === 0 ? (
                <p className="col-span-full text-gray-400 text-sm py-8 text-center">
                  {t('vezne.noBalance')}
                </p>
              ) : (
                Array.from(new Set(balances.map((b) => b.currencyCode))).map((code) => {
                  const filtered = balances.filter((b) => b.currencyCode === code);
                  const sum = filtered.reduce(
                    (s, b) => s + Number(b.foreignBalance ?? 0),
                    0,
                  );
                  const sumTry = filtered.reduce(
                    (s, b) => s + Number(b.tryBalance ?? 0),
                    0,
                  );
                  return (
                    <div
                      key={code as string}
                      className="rounded-lg border border-gray-200 bg-gray-50 p-4 transition-colors hover:bg-white dark:border-slate-800 dark:bg-slate-800/40 dark:hover:bg-slate-800"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs uppercase tracking-wide text-gray-600 dark:text-slate-400">
                          {code}
                        </span>
                        <Badge variant="outline" className="font-mono">
                          {filtered.length} {t('vezne.vezneCount')}
                        </Badge>
                      </div>
                      <p className="mt-2 text-2xl font-bold text-gray-900 dark:text-slate-50">
                        {sum.toLocaleString(currentNumberLocale(), {
                          minimumFractionDigits: isPreciousMetalCode(String(code)) ? 4 : 2,
                        })}
                        {isPreciousMetalCode(String(code)) ? ' g' : ''}
                      </p>
<p className="mt-1 text-xs text-gray-600 dark:text-slate-400">
            IQD {sumTry.toLocaleString(currentNumberLocale(), { minimumFractionDigits: 2 })}
          </p>
                    </div>
                  );
                })
              )}
            </div>
          </CardContent>
        </Card>

        {/* Son İşlemler Tablosu */}
        <Card className="bg-white dark:bg-slate-900 rounded-lg shadow-sm border border-gray-200 dark:border-slate-800">
          <CardHeader className="border-b border-gray-200 dark:border-slate-800 p-4">
            <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
              <Activity className="h-5 w-5 text-blue-600" />
              {t('vezne.lastTransactionsByVezne')}
            </CardTitle>
          </CardHeader>
          <DevExGrid
            data={list}
            columns={columns}
            keyExpr="drawerId"
            noDataText={t('vezne.noActiveVezne')}
          />
        </Card>
      </div>
    </div>
  );
}
