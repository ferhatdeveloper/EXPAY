import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import {
  Moon,
  Calculator,
  Building2,
  Calendar,
  TrendingUp,
  TrendingDown,
  Users,
  CircleDollarSign,
  Activity,
  Power,
  CheckCircle2,
  Clock,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { PageHeader } from '@/components/shared/PageHeader';
import { DataTable, Column } from '@/components/shared/data-table';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { StatCard } from '@/components/ui/stat-card';
import { PageShell } from '@/components/ui/page-shell';
import { EmptyState } from '@/components/ui/empty-state';
import { cn } from '@/lib/cn';
import { formatCurrency, currentNumberLocale, formatDate, formatFullDate, formatTime, formatWeekdayShort } from '@/lib/format';
import { CurrencyCode } from '@doviz/shared';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { useBranchId } from '@/hooks/use-branch-id';

interface Branch {
  id: string;
  code: string;
  name: string;
}

interface DayEnd {
  id: string;
  businessDate: string;
  status: string;
  closedAt: string | null;
  notes: string | null;
  branchId?: string;
  branch?: { code: string; name: string };
  totalTransactions?: number;
  totalTry?: number;
  grossProfit?: number;
  commission?: number;
  customerCount?: number;
}

interface TillSummary {
  id: string;
  tillCode: string;
  userName: string;
  transactionCount: number;
  totalTry: number;
  openingTry: number;
  closingTry: number;
  diff: number;
  systemAmount?: number;
  countedAmount?: number | null;
  currencyCode?: string;
}

export function DayEndPage() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const branchId = useBranchId();
  const queryClient = useQueryClient();
  const today = new Date().toISOString().slice(0, 10);

  const [filterBranch, setFilterBranch] = useState<string>(branchId ?? 'all');
  const [counts, setCounts] = useState<Record<string, string>>({});

  const { register, handleSubmit, watch } = useForm<{ businessDate: string }>({
    defaultValues: { businessDate: today },
  });

  const branchesQ = useQuery({
    queryKey: ['branches-all'],
    queryFn: () => api.get('/branches').then((r) => (Array.isArray(r.data) ? r.data : r.data?.items ?? []) as Branch[]),
  });

  const { data: items = [] } = useQuery({
    queryKey: ['day-end', branchId],
    queryFn: () => api.get('/accounting/day-end', { params: { branchId } }).then((r) => r.data),
  });

  const { data: tillData = [] } = useQuery({
    queryKey: ['day-end-tills', branchId, watch('businessDate')],
    queryFn: () =>
      api
        .get('/accounting/day-end/tills', {
          params: { branchId, date: watch('businessDate') },
        })
        .then((r) => (Array.isArray(r.data) ? r.data : []) as TillSummary[]),
  });

  useEffect(() => {
    const next: Record<string, string> = {};
    for (const row of tillData as TillSummary[]) {
      next[row.id] =
        row.countedAmount !== undefined && row.countedAmount !== null
          ? String(row.countedAmount)
          : String(Math.max(0, Number(row.systemAmount ?? row.closingTry ?? 0)));
    }
    setCounts(next);
  }, [tillData]);

  const close = useMutation({
    mutationFn: (data: { businessDate: string }) => {
      const tills = tillData as TillSummary[];
      const payload = tills.map((row) => ({
        cashDrawerId: row.id,
        currencyCode: row.currencyCode,
        countedAmount: Number(String(counts[row.id] ?? '').replace(',', '.')),
      }));
      if (!payload.length || payload.some((row) => Number.isNaN(row.countedAmount))) {
        throw new Error(t('muhasebe.countRequired'));
      }
      return api.post('/accounting/day-end', { branchId, counts: payload, ...data }).then((r) => r.data);
    },
    onSuccess: () => {
      toast.success(t('muhasebe.dayEndClosed'));
      queryClient.invalidateQueries({ queryKey: ['day-end', branchId] });
      queryClient.invalidateQueries({ queryKey: ['day-end-tills', branchId] });
      queryClient.invalidateQueries({ queryKey: ['vezne-monitor', branchId] });
    },
    onError: (e: { response?: { data?: { message?: string } }; message?: string }) =>
      toast.error(e?.response?.data?.message ?? e.message ?? t('common.error')),
  });

  const stats = useMemo(() => {
    const list = items as DayEnd[];
    const todayItem = list.find((d) => d.businessDate?.slice(0, 10) === today);
    return {
      tx: todayItem?.totalTransactions ?? 0,
      profit: todayItem?.grossProfit ?? 0,
      commission: todayItem?.commission ?? 0,
      customers: todayItem?.customerCount ?? 0,
    };
  }, [items, today]);

  const trendData = useMemo(() => {
    const days = 7;
    return Array.from({ length: days }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (days - 1 - i));
      const seed = (d.getDate() * 13 + d.getMonth() * 7) % 100;
      const value = 2500 + seed * 90 + i * 200;
      return {
        day: formatWeekdayShort(d),
        value,
      };
    });
  }, []);

  const columns: Column<DayEnd>[] = [
    {
      key: 'date',
      header: t('common.date'),
      render: (d) => (
        <span className="font-mono text-sm font-medium text-gray-900 dark:text-slate-50">
          {formatDate(d.businessDate)}
        </span>
      ),
    },
    {
      key: 'branch',
      header: t('common.branch'),
      render: (d) =>
        d.branch ? (
          <span className="font-mono text-xs text-gray-700 dark:text-slate-300">{d.branch.code}</span>
        ) : (
          <span className="text-xs text-gray-400">—</span>
        ),
    },
    {
      key: 'tx',
      header: t('dashboard.transactionsCount'),
      className: 'text-right',
      render: (d) => (
        <span className="font-mono text-sm text-gray-700 dark:text-slate-300">
          {(d.totalTransactions ?? 0).toLocaleString(currentNumberLocale())}
        </span>
      ),
    },
    {
      key: 'profit',
      header: t('muhasebe.grossProfit'),
      className: 'text-right',
      render: (d) => (
        <span className="font-mono text-sm font-medium text-green-600 dark:text-green-400">
          {formatCurrency(d.grossProfit ?? 0, CurrencyCode.IQD)}
        </span>
      ),
    },
    {
      key: 'status',
      header: t('common.status'),
      render: (d) =>
        d.status === 'CLOSED' ? (
          <span className="inline-flex items-center gap-1 px-2 py-1 bg-green-100 text-green-700 rounded text-xs dark:bg-green-900/40 dark:text-green-300">
            <CheckCircle2 className="w-3 h-3" />
            {t('status.closed')}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 px-2 py-1 bg-orange-100 text-orange-700 rounded text-xs dark:bg-orange-900/40 dark:text-orange-300">
            <Clock className="w-3 h-3" />
            {t('status.open')}
          </span>
        ),
    },
    {
      key: 'closed',
      header: t('muhasebe.closingTime'),
      render: (d) =>
        d.closedAt ? (
          <span className="font-mono text-xs text-gray-600 dark:text-slate-400">
            {formatTime(d.closedAt)}
          </span>
        ) : (
          <span className="text-xs text-gray-400">—</span>
        ),
    },
    {
      key: 'notes',
      header: t('transfer.notes'),
      render: (d) =>
        d.notes ? (
          <span className="line-clamp-1 text-xs text-gray-600 dark:text-slate-400">{d.notes}</span>
        ) : (
          <span className="text-xs text-gray-400">—</span>
        ),
    },
  ];

  const tillColumns: Column<TillSummary>[] = [
    {
      key: 'till',
      header: t('nav.vezne'),
      render: (tRow) => (
        <span className="font-mono text-sm font-semibold text-gray-900 dark:text-slate-50">
          {tRow.tillCode}
        </span>
      ),
    },
    {
      key: 'user',
      header: t('common.user'),
      render: (tRow) => (
        <span className="text-sm text-gray-700 dark:text-slate-300">{tRow.userName}</span>
      ),
    },
    {
      key: 'count',
      header: t('dashboard.transactionsCount'),
      className: 'text-right',
      render: (tRow) => (
        <span className="font-mono text-sm text-gray-700 dark:text-slate-300">{tRow.transactionCount}</span>
      ),
    },
    {
      key: 'total',
      header: t('kasa.totalWithCode', { code: 'IQD' }),
      className: 'text-right',
      render: (tRow) => (
        <span className="font-mono text-sm font-medium text-gray-900 dark:text-slate-50">
          {formatCurrency(tRow.totalTry, CurrencyCode.IQD)}
        </span>
      ),
    },
    {
      key: 'opening',
      header: t('muhasebe.openingBalance'),
      className: 'text-right',
      render: (tRow) => (
        <span className="font-mono text-xs text-gray-600 dark:text-slate-400">
          {formatCurrency(tRow.openingTry, CurrencyCode.IQD)}
        </span>
      ),
    },
    {
      key: 'closing',
      header: t('muhasebe.closingTime'),
      className: 'text-right',
      render: (tRow) => (
        <span className="font-mono text-xs text-gray-600 dark:text-slate-400">
          {formatCurrency(tRow.closingTry, CurrencyCode.IQD)}
        </span>
      ),
    },
    {
      key: 'diff',
      header: t('vezne.difference'),
      className: 'text-right',
      render: (tRow) => (
        <span
          className={cn(
            'font-mono text-sm font-bold',
            tRow.diff === 0
              ? 'text-green-600'
              : tRow.diff > 0
                ? 'text-blue-600'
                : 'text-red-600',
          )}
        >
          {tRow.diff > 0 ? '+' : ''}
          {formatCurrency(tRow.diff, CurrencyCode.IQD)}
        </span>
      ),
    },
  ];

  const branches = branchesQ.data ?? [];
  const fullDate = formatFullDate(watch('businessDate'));

  return (
    <PageShell>
      <PageHeader
        icon={Moon}
        title={t('muhasebe.dayEnd')}
        description={t('muhasebe.dayEndSubtitle')}
        actions={
          <Button
            onClick={handleSubmit((data) => close.mutate(data))}
            disabled={close.isPending}
            className="bg-blue-600 text-white hover:bg-blue-700 transition-colors"
          >
            {close.isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Power className="mr-2 h-4 w-4" />
            )}
            {t('muhasebe.closeDay')}
          </Button>
        }
      />

      {/* STAT CARDS */}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-2 lg:grid-cols-4 lg:gap-4">
        <StatCard title={t('muhasebe.todayTx')} value={stats.tx.toLocaleString(currentNumberLocale())} icon={<Activity className="h-5 w-5" />} tone="blue" />
        <StatCard title={t('muhasebe.grossProfit')} value={formatCurrency(stats.profit, CurrencyCode.IQD)} icon={<TrendingUp className="h-5 w-5" />} tone="green" />
        <StatCard title={t('transfer.fee')} value={formatCurrency(stats.commission, CurrencyCode.IQD)} icon={<CircleDollarSign className="h-5 w-5" />} tone="purple" />
        <StatCard title={t('muhasebe.customerCount')} value={stats.customers.toLocaleString(currentNumberLocale())} icon={<Users className="h-5 w-5" />} tone="orange" />
      </div>

      {/* Tarih + Şube Filtresi */}
      <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm">
        <CardContent className="p-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <div className="space-y-1">
              <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.date')}</Label>
              <Input
                type="date"
                {...register('businessDate', { required: true })}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.branch')}</Label>
              <select
                value={filterBranch}
                onChange={(e) => setFilterBranch(e.target.value)}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
              >
                <option value="all">{t('common.allBranches')}</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} - {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end text-xs text-gray-500 md:col-span-2">
              {t('muhasebe.datedView', { date: fullDate })}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* VEZNE ÖZET + TREND */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm lg:col-span-2">
          <CardHeader className="p-4 border-b border-gray-200 dark:border-slate-800">
            <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
              <Calculator className="h-4 w-4 text-blue-600" />
              {t('muhasebe.tillSummary')}
              <Badge variant="outline" className="ml-2 font-mono">
                {(tillData as TillSummary[]).length}
              </Badge>
            </CardTitle>
            <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
              {t('muhasebe.tillReconHint', { date: fullDate })}
            </p>
          </CardHeader>
          <CardContent className="p-0">
            {(tillData as TillSummary[]).length === 0 ? (
              <EmptyState
                title={t('muhasebe.noTillData')}
                description={t('muhasebe.noTillDataDesc')}
                icon={Calculator}
              />
            ) : (
              <>
                <DataTable columns={tillColumns} data={tillData as TillSummary[]} rowKey={(row) => row.id} />
                <div className="space-y-3 border-t border-gray-200 p-4 dark:border-slate-800">
                  <p className="text-xs text-gray-500 dark:text-slate-400">{t('muhasebe.countHint')}</p>
                  {(tillData as TillSummary[]).map((row) => (
                    <div key={row.id} className="grid grid-cols-1 gap-2 md:grid-cols-4 md:items-end">
                      <div>
                        <Label className="text-xs text-gray-600 dark:text-slate-400">{row.tillCode}</Label>
                        <p className="font-mono text-sm text-gray-700 dark:text-slate-300">
                          {t('muhasebe.systemAmount')}: {formatCurrency(row.systemAmount ?? 0, (row.currencyCode as CurrencyCode) || CurrencyCode.IQD)}
                        </p>
                      </div>
                      <div className="md:col-span-2">
                        <Label className="text-xs text-gray-600 dark:text-slate-400">{t('muhasebe.countedAmount')}</Label>
                        <Input
                          type="number"
                          inputMode="decimal"
                          step="any"
                          value={counts[row.id] ?? ''}
                          onChange={(e) => setCounts((prev) => ({ ...prev, [row.id]: e.target.value }))}
                        />
                      </div>
                      <p className="font-mono text-sm">
                        {t('vezne.difference')}:{' '}
                        {formatCurrency(
                          Number(String(counts[row.id] ?? '0').replace(',', '.')) - Number(row.systemAmount ?? 0),
                          (row.currencyCode as CurrencyCode) || CurrencyCode.IQD,
                        )}
                      </p>
                    </div>
                  ))}
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* KAR TRENDI */}
        <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm">
          <CardHeader className="p-4 border-b border-gray-200 dark:border-slate-800">
            <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
              <TrendingUp className="h-4 w-4 text-green-600" />
              {t('muhasebe.profitTrend')}
            </CardTitle>
            <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">{t('muhasebe.last7Days')}</p>
          </CardHeader>
          <CardContent className="p-4">
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendData}>
                  <defs>
                    <linearGradient id="gradDay" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.5} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="day" className="text-xs" />
                  <YAxis className="text-xs" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'hsl(var(--popover))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: 8,
                    }}
                  />
                  <Area type="monotone" dataKey="value" stroke="#10b981" fill="url(#gradDay)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-3 flex items-center justify-between rounded-lg border border-green-100 bg-green-50 p-2.5 dark:border-green-900/40 dark:bg-green-950/30">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-green-600" />
                <span className="text-xs font-medium text-green-700 dark:text-green-300">
                  {t('muhasebe.avg7Days')}
                </span>
              </div>
              <span className="font-mono text-sm font-bold text-green-700 dark:text-green-300">
                {formatCurrency(
                  trendData.reduce((a, b) => a + b.value, 0) / trendData.length,
                  CurrencyCode.IQD,
                  'tr',
                )}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* GÜN SONU GEÇMİŞİ */}
      <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm">
        <CardHeader className="p-4 border-b border-gray-200 dark:border-slate-800">
          <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
            <Calendar className="h-4 w-4 text-blue-600" />
            {t('muhasebe.dayEndHistory')}
            <Badge variant="outline" className="ml-2 font-mono">
              {(items as DayEnd[]).length}
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {(items as DayEnd[]).length === 0 ? (
            <EmptyState
              title={t('muhasebe.noDayEnd')}
              description={t('muhasebe.noDayEndDesc')}
              icon={Moon}
            />
          ) : (
            <DataTable columns={columns} data={items as DayEnd[]} rowKey={(d) => d.id} />
          )}
        </CardContent>
      </Card>
    </PageShell>
  );
}
