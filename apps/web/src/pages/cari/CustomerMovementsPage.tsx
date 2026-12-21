import { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import {
  Activity,
  Plus,
  RefreshCw,
  ArrowDownRight,
  ArrowUpRight,
  Coins,
  TrendingUp,
  TrendingDown,
  Scale,
  Hash,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/PageHeader';
import { PageShell } from '@/components/ui/page-shell';
import { StatCard } from '@/components/ui/stat-card';
import { EmptyState } from '@/components/ui/empty-state';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import {  formatDateTime, currentNumberLocale  } from '@/lib/format';
import { CurrencyCode } from '@doviz/shared';
import { useBranchId } from '@/hooks/use-branch-id';

interface Customer {
  id: string;
  code: string;
  fullName: string;
}

interface Movement {
  id: string;
  customer: { id?: string; code?: string; fullName: string };
  currencyCode: string;
  direction: 'DEBIT' | 'CREDIT';
  amount: string;
  description: string | null;
  movementDate: string;
  user?: { fullName: string; username: string };
}

interface MovementForm {
  customerId: string;
  currencyCode: string;
  direction: 'DEBIT' | 'CREDIT';
  amount: number;
  description?: string;
}

interface Branch {
  id: string;
  code: string;
  name: string;
}

export function CustomerMovementsPage() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const branchId = useBranchId();
  const queryClient = useQueryClient();

  const [showForm, setShowForm] = useState(false);
  const [filterBranch, setFilterBranch] = useState<string>('all');
  const [filterCustomer, setFilterCustomer] = useState<string>('all');
  const [filterType, setFilterType] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const { register, handleSubmit, reset } = useForm<MovementForm>({
    defaultValues: { currencyCode: CurrencyCode.IQD, direction: 'DEBIT', amount: 0 },
  });

  const branchesQ = useQuery({
    queryKey: ['branches-all'],
    queryFn: () => api.get('/branches').then((r) => (Array.isArray(r.data) ? r.data : r.data?.items ?? []) as Branch[]),
  });

  const customersQ = useQuery({
    queryKey: ['customers', branchId],
    queryFn: () => api.get('/customers', { params: { branchId } }).then((r) => (Array.isArray(r.data) ? r.data : []) as Customer[]),
    enabled: !!branchId,
  });

  const movementsQ = useQuery({
    queryKey: ['customer-movements', branchId],
    queryFn: () => api.get('/customers/movements/list', { params: { branchId } }).then((r) => (Array.isArray(r.data) ? r.data : []) as Movement[]),
    enabled: !!branchId,
  });

  const create = useMutation({
    mutationFn: (data: MovementForm) => api.post('/customers/movements', { ...data, branchId }).then((r) => r.data),
    onSuccess: () => {
      toast.success(t('cari.movementSaved'));
      queryClient.invalidateQueries({ queryKey: ['customer-movements', branchId] });
      queryClient.invalidateQueries({ queryKey: ['customer-balances', branchId] });
      setShowForm(false);
      reset({ currencyCode: CurrencyCode.IQD, direction: 'DEBIT', amount: 0 });
    },
    onError: (e: { response?: { data?: { message?: string } } }) =>
      toast.error(e?.response?.data?.message ?? t('cari.operationFailed')),
  });

  const customers = customersQ.data ?? [];
  const movements = movementsQ.data ?? [];
  const branches = branchesQ.data ?? [];

  const filtered = useMemo(() => {
    return movements.filter((m) => {
      if (filterCustomer !== 'all' && m.customer.id !== filterCustomer) return false;
      if (filterType !== 'all' && m.direction !== filterType) return false;
      if (dateFrom) {
        if (new Date(m.movementDate) < new Date(dateFrom)) return false;
      }
      if (dateTo) {
        if (new Date(m.movementDate) > new Date(`${dateTo}T23:59:59`)) return false;
      }
      return true;
    });
  }, [movements, filterCustomer, filterType, dateFrom, dateTo]);

  const summary = useMemo(() => {
    let totalDebit = 0;
    let totalCredit = 0;
    filtered.forEach((m) => {
      const amt = Number(m.amount);
      if (m.direction === 'DEBIT') totalDebit += amt;
      else totalCredit += amt;
    });
    return {
      totalDebit,
      totalCredit,
      net: totalCredit - totalDebit,
      count: filtered.length,
    };
  }, [filtered]);

  const submitCorrect = (_id: string) => {
    toast.info(t('cari.correctEndpointHint', { endpoint: '/customers/movements/:id/correct' }));
  };

  return (
    <PageShell>
      <PageHeader
        title={t('cari.movements')}
        description={t('cari.movementsDesc')}
        icon={Activity}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => movementsQ.refetch()}
              disabled={movementsQ.isFetching}
              className="bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200"
            >
              <RefreshCw className={`mr-2 h-4 w-4 ${movementsQ.isFetching ? 'animate-spin' : ''}`} />
              {t('common.refresh')}
            </Button>
            <Button
              onClick={() => setShowForm((v) => !v)}
              size="sm"
              className="bg-blue-600 text-white hover:bg-blue-700 transition-colors"
            >
              <Plus className="mr-2 h-4 w-4" />
              {showForm ? t('common.cancel') : t('cari.newMovement')}
            </Button>
          </div>
        }
      />

      {/* Stat Cards */}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-2 lg:grid-cols-4 lg:gap-4">
        <StatCard
          title={t('cari.totalCredit')}
          value={summary.totalCredit.toLocaleString(currentNumberLocale(), { maximumFractionDigits: 2 })}
          icon={<TrendingUp className="h-5 w-5" />}
          tone="green"
          sublabel={t('cari.allCurrencies')}
        />
        <StatCard
          title={t('cari.totalDebit')}
          value={summary.totalDebit.toLocaleString(currentNumberLocale(), { maximumFractionDigits: 2 })}
          icon={<TrendingDown className="h-5 w-5" />}
          tone="red"
          sublabel={t('cari.allCurrencies')}
        />
        <StatCard
          title={t('common.net')}
          value={summary.net.toLocaleString(currentNumberLocale(), { maximumFractionDigits: 2 })}
          icon={<Scale className="h-5 w-5" />}
          tone={summary.net >= 0 ? 'blue' : 'red'}
          sublabel={summary.net >= 0 ? t('cari.creditFavor') : t('cari.debitFavor')}
        />
        <StatCard
          title={t('cari.movementCountTitle')}
          value={summary.count.toString()}
          icon={<Hash className="h-5 w-5" />}
          tone="purple"
          sublabel={t('cari.byFilter')}
        />
      </div>

      {showForm && (
        <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm">
          <CardHeader className="p-4 border-b border-gray-200 dark:border-slate-800">
            <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
              <Plus className="h-5 w-5 text-blue-600" />
              {t('cari.newLedgerMovement')}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4">
            <form
              onSubmit={handleSubmit((data) => create.mutate(data))}
              className="grid grid-cols-1 gap-3 md:grid-cols-3"
            >
              <div className="space-y-1">
                <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.customer')} *</Label>
                <select
                  {...register('customerId', { required: true })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                >
                  <option value="">{t('common.select')}</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} - {c.fullName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.currency')}</Label>
                <Input
                  {...register('currencyCode', { required: true })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-gray-600 dark:text-slate-400">{t('cari.direction')}</Label>
                <select
                  {...register('direction', { required: true })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                >
                  <option value="DEBIT">{t('common.debit')}</option>
                  <option value="CREDIT">{t('common.credit')}</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.amount')} *</Label>
                <Input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  {...register('amount', { valueAsNumber: true, required: true })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                />
              </div>
              <div className="space-y-1 md:col-span-2">
                <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.description')}</Label>
                <Input
                  {...register('description')}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                />
              </div>
              <div className="flex items-end">
                <Button
                  type="submit"
                  disabled={create.isPending}
                  className="w-full bg-blue-600 text-white hover:bg-blue-700 transition-colors"
                >
                  {create.isPending ? t('common.saving') : t('common.save')}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Filter Bar */}
      <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm">
        <CardContent className="p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-5">
            <div className="space-y-1">
              <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.branch')}</Label>
              <select
                value={filterBranch}
                onChange={(e) => setFilterBranch(e.target.value)}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
              >
                <option value="all">{t('common.all')}</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.customer')}</Label>
              <select
                value={filterCustomer}
                onChange={(e) => setFilterCustomer(e.target.value)}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
              >
                <option value="all">{t('common.all')}</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.type')}</Label>
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
              >
                <option value="all">{t('common.all')}</option>
                <option value="DEBIT">{t('common.debit')}</option>
                <option value="CREDIT">{t('common.credit')}</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.from')}</Label>
              <Input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.to')}</Label>
              <Input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Data Table */}
      <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm">
        <CardHeader className="p-4 border-b border-gray-200 dark:border-slate-800">
          <CardTitle className="flex items-center justify-between text-base text-gray-900 dark:text-slate-50">
            <span className="flex items-center gap-2">
              <Users className="h-5 w-5 text-blue-600" />
              {t('cari.movements')}
            </span>
            <Badge variant="outline" className="font-mono">
              {t('common.recordCount', { count: filtered.length })}
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {movementsQ.isLoading ? (
            <div className="p-8 text-center text-sm text-gray-500">{t('common.loading')}</div>
          ) : filtered.length === 0 ? (
            <EmptyState
              title={t('cari.noMovementFound')}
              description={t('cari.noMovementDesc')}
              icon={Activity}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200 dark:bg-slate-900/40 dark:border-slate-800">
                    <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400">{t('common.date')}</th>
                    <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400">{t('common.customer')}</th>
                    <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400">{t('common.type')}</th>
                    <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400">{t('common.currency')}</th>
                    <th className="px-4 py-3 text-right text-xs text-gray-600 dark:text-slate-400">{t('common.debit')}</th>
                    <th className="px-4 py-3 text-right text-xs text-gray-600 dark:text-slate-400">{t('common.credit')}</th>
                    <th className="px-4 py-3 text-right text-xs text-gray-600 dark:text-slate-400">{t('common.balance')}</th>
                    <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400">{t('common.description')}</th>
                    <th className="px-4 py-3 text-right text-xs text-gray-600 dark:text-slate-400">{t('common.action')}</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((m) => (
                    <tr
                      key={m.id}
                      className="border-b border-gray-100 dark:border-slate-800 hover:bg-gray-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-3 text-sm text-gray-700 dark:text-slate-300">
                        {formatDateTime(m.movementDate)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-sm font-medium text-gray-900 dark:text-slate-50">
                          {m.customer.fullName}
                        </div>
                        {m.customer.code && (
                          <div className="text-xs text-gray-500 dark:text-slate-400 font-mono">{m.customer.code}</div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {m.direction === 'DEBIT' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-1 bg-red-100 text-red-700 rounded text-xs dark:bg-red-900/40 dark:text-red-300">
                            <ArrowUpRight className="w-3 h-3" />
                            {t('common.debit')}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-1 bg-green-100 text-green-700 rounded text-xs dark:bg-green-900/40 dark:text-green-300">
                            <ArrowDownRight className="w-3 h-3" />
                            {t('common.credit')}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="outline" className="font-mono">
                          <Coins className="mr-1 h-3 w-3" />
                          {m.currencyCode}
                        </Badge>
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono text-sm ${
                          m.direction === 'DEBIT'
                            ? 'font-semibold text-red-600 dark:text-red-400'
                            : 'text-gray-400 dark:text-slate-500'
                        }`}
                      >
                        {m.direction === 'DEBIT'
                          ? Number(m.amount).toLocaleString(currentNumberLocale(), { maximumFractionDigits: 2 })
                          : '-'}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono text-sm ${
                          m.direction === 'CREDIT'
                            ? 'font-semibold text-green-600 dark:text-green-400'
                            : 'text-gray-400 dark:text-slate-500'
                        }`}
                      >
                        {m.direction === 'CREDIT'
                          ? Number(m.amount).toLocaleString(currentNumberLocale(), { maximumFractionDigits: 2 })
                          : '-'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-sm text-blue-600 dark:text-blue-400">
                        {((m.direction === 'CREDIT' ? 1 : -1) * Number(m.amount)).toLocaleString(
                          currentNumberLocale(),
                          { maximumFractionDigits: 2 },
                        )}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-700 dark:text-slate-300">
                        {m.description ?? <span className="text-gray-400">-</span>}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => submitCorrect(m.id)}
                          className="bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200"
                        >
                          {t('cari.adjust')}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </PageShell>
  );
}
