import { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeftRight,
  ArrowDownRight,
  ArrowUpRight,
  RefreshCw,
  Coins,
  TrendingUp,
  TrendingDown,
  Activity,
  Hash,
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
import { formatDateTime, formatFixed, formatIqd } from '@/lib/format';
import { CURRENCY_META, CurrencyCode } from '@doviz/shared';
import { useBranchId } from '@/hooks/use-branch-id';

interface CashAccount {
  id: string;
  code: string;
  name: string;
  currencyCode: string;
}

interface Movement {
  id: string;
  movementId?: string | null;
  cashAccount: { id?: string; code: string; name: string };
  currencyCode: string;
  direction: 'IN' | 'OUT';
  amount: string | number;
  description: string | null;
  movementDate: string;
  refType?: string | null;
  user?: { fullName: string; username: string };
}

interface MovementForm {
  cashAccountId: string;
  amount: number;
  description?: string;
}

interface BalanceRow {
  cashAccountId: string;
  balances: Array<{ currencyCode: string; balance: number }>;
}

interface Branch {
  id: string;
  code: string;
  name: string;
}

function formatCashAmount(amount: number, currencyCode: string) {
  if (currencyCode === 'IQD') return `${formatIqd(amount)} IQD`;
  const digits = CURRENCY_META[currencyCode as CurrencyCode]?.decimalDigits ?? 2;
  return `${formatFixed(amount, digits)} ${currencyCode}`;
}

export function CashMovementsPage() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const branchId = useBranchId();
  const queryClient = useQueryClient();

  const [formDirection, setFormDirection] = useState<'IN' | 'OUT' | null>(null);
  const [filterBranch, setFilterBranch] = useState<string>('all');
  const [filterAccount, setFilterAccount] = useState<string>('all');
  const [filterCurrency, setFilterCurrency] = useState<string>('all');
  const [filterType, setFilterType] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const { register, handleSubmit, reset, watch, setValue } = useForm<MovementForm>({
    defaultValues: { cashAccountId: '', amount: 0, description: '' },
  });
  const selectedAccountId = watch('cashAccountId');

  const branchesQ = useQuery({
    queryKey: ['branches-all'],
    queryFn: () => api.get('/branches').then((r) => (Array.isArray(r.data) ? r.data : r.data?.items ?? []) as Branch[]),
  });

  const accountsQ = useQuery({
    queryKey: ['cash-accounts', branchId],
    queryFn: () => api.get('/cash/accounts', { params: { branchId } }).then((r) => (Array.isArray(r.data) ? r.data : []) as CashAccount[]),
    enabled: !!branchId,
  });

  const movementsQ = useQuery({
    queryKey: ['cash-movements', branchId],
    queryFn: () => api.get('/cash/movements', { params: { branchId } }).then((r) => (Array.isArray(r.data) ? r.data : []) as Movement[]),
    enabled: !!branchId,
  });

  const balancesQ = useQuery({
    queryKey: ['cash-balances', branchId],
    queryFn: () => api.get('/cash/balances', { params: { branchId } }).then((r) => (Array.isArray(r.data) ? r.data : []) as BalanceRow[]),
    enabled: !!branchId,
  });

  const accounts = accountsQ.data ?? [];
  const movements = movementsQ.data ?? [];
  const branches = branchesQ.data ?? [];
  const selectedAccount = accounts.find((account) => account.id === selectedAccountId);
  const selectedBalance = useMemo(() => {
    if (!selectedAccount) return 0;
    const row = (balancesQ.data ?? []).find((item) => item.cashAccountId === selectedAccount.id);
    return row?.balances.find((item) => item.currencyCode === selectedAccount.currencyCode)?.balance ?? 0;
  }, [balancesQ.data, selectedAccount]);

  const create = useMutation({
    mutationFn: (data: MovementForm) => {
      const account = accounts.find((item) => item.id === data.cashAccountId);
      if (!account || !formDirection) throw new Error(t('common.operationFailed'));
      const digits = CURRENCY_META[account.currencyCode as CurrencyCode]?.decimalDigits ?? 2;
      const factor = 10 ** digits;
      const amount = Math.round(Number(data.amount) * factor) / factor;
      return api
        .post('/cash/movements', {
          branchId,
          cashAccountId: account.id,
          currencyCode: account.currencyCode,
          direction: formDirection,
          amount,
          description: data.description,
        })
        .then((r) => r.data);
    },
    onSuccess: () => {
      toast.success(formDirection === 'OUT' ? t('kasa.cashOutSaved') : t('kasa.cashInSaved'));
      queryClient.invalidateQueries({ queryKey: ['cash-movements', branchId] });
      queryClient.invalidateQueries({ queryKey: ['cash-balances', branchId] });
      queryClient.invalidateQueries({ queryKey: ['cash-ledger', branchId] });
      setFormDirection(null);
      reset({ cashAccountId: '', amount: 0, description: '' });
    },
    onError: (e: { response?: { data?: { message?: string } } }) =>
      toast.error(e?.response?.data?.message ?? t('common.operationFailed')),
  });

  const correct = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      api.post(`/cash/movements/${id}/correct`, { reason }).then((r) => r.data),
    onSuccess: () => {
      toast.success(t('kasa.movementCorrected'));
      queryClient.invalidateQueries({ queryKey: ['cash-movements', branchId] });
      queryClient.invalidateQueries({ queryKey: ['cash-balances', branchId] });
    },
    onError: (e: { response?: { data?: { message?: string } } }) =>
      toast.error(e?.response?.data?.message ?? t('common.operationFailed')),
  });

  const filtered = useMemo(() => {
    return movements.filter((m) => {
      if (filterAccount !== 'all') {
        const acc = accounts.find((a) => a.id === filterAccount);
        if (acc && m.cashAccount.code !== acc.code) return false;
      }
      if (filterCurrency !== 'all' && m.currencyCode !== filterCurrency) return false;
      if (filterType !== 'all' && m.direction !== filterType) return false;
      if (dateFrom && new Date(m.movementDate) < new Date(dateFrom)) return false;
      if (dateTo && new Date(m.movementDate) > new Date(`${dateTo}T23:59:59`)) return false;
      return true;
    });
  }, [movements, filterAccount, filterCurrency, filterType, dateFrom, dateTo, accounts]);

  const summaryCurrency = filterCurrency !== 'all' ? filterCurrency : filterAccount !== 'all'
    ? accounts.find((account) => account.id === filterAccount)?.currencyCode
    : undefined;

  const summary = useMemo(() => {
    let totalIn = 0;
    let totalOut = 0;
    filtered.forEach((m) => {
      if (summaryCurrency && m.currencyCode !== summaryCurrency) return;
      const amt = Number(m.amount);
      if (m.direction === 'IN') totalIn += amt;
      else totalOut += amt;
    });
    return {
      totalIn,
      totalOut,
      net: totalIn - totalOut,
      count: filtered.length,
    };
  }, [filtered, summaryCurrency]);

  const openForm = (direction: 'IN' | 'OUT') => {
    setFormDirection(direction);
    const preferred = accounts.find((account) => account.currencyCode === 'IQD') ?? accounts[0];
    reset({ cashAccountId: preferred?.id ?? '', amount: 0, description: '' });
  };

  const submitCorrect = (movementId: string) => {
    const reason = window.prompt(t('kasa.correctReasonPrompt'));
    if (reason == null) return;
    if (reason.trim().length < 3) {
      toast.error(t('kasa.correctReasonMin'));
      return;
    }
    correct.mutate({ id: movementId, reason: reason.trim() });
  };

  const sourceLabel = (refType?: string | null) => {
    if (refType === 'MOVEMENT' || refType === 'CORRECTION') return t('kasa.sourceManual');
    if (refType === 'VEZNE_FEE') return t('kasa.sourceFee');
    if (refType?.startsWith('VEZNE')) return t('kasa.sourceVezne');
    return t('kasa.sourceOther');
  };

  return (
    <PageShell>
      <PageHeader
        title={t('kasa.movements')}
        description={t('kasa.movementsSubtitle')}
        icon={ArrowLeftRight}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                movementsQ.refetch();
                balancesQ.refetch();
              }}
              disabled={movementsQ.isFetching}
              className="bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200"
            >
              <RefreshCw className={`mr-2 h-4 w-4 ${movementsQ.isFetching ? 'animate-spin' : ''}`} />
              {t('common.refresh')}
            </Button>
            <Button
              onClick={() => openForm('IN')}
              size="sm"
              className="bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
            >
              <ArrowDownRight className="mr-2 h-4 w-4" />
              {t('kasa.cashIn')}
            </Button>
            <Button
              onClick={() => openForm('OUT')}
              size="sm"
              className="bg-rose-600 text-white hover:bg-rose-700 transition-colors"
            >
              <ArrowUpRight className="mr-2 h-4 w-4" />
              {t('kasa.cashOut')}
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-2 md:grid-cols-2 lg:grid-cols-4 lg:gap-4">
        <StatCard
          title={t('kasa.totalIn')}
          value={summaryCurrency ? formatCashAmount(summary.totalIn, summaryCurrency) : t('kasa.pickCurrencyForTotal')}
          icon={<TrendingUp className="h-5 w-5" />}
          tone="green"
          sublabel={summaryCurrency ?? t('kasa.allCurrencies')}
        />
        <StatCard
          title={t('kasa.totalOut')}
          value={summaryCurrency ? formatCashAmount(summary.totalOut, summaryCurrency) : t('kasa.pickCurrencyForTotal')}
          icon={<TrendingDown className="h-5 w-5" />}
          tone="red"
          sublabel={summaryCurrency ?? t('kasa.allCurrencies')}
        />
        <StatCard
          title={t('kasa.netMovement')}
          value={summaryCurrency ? formatCashAmount(summary.net, summaryCurrency) : t('kasa.pickCurrencyForTotal')}
          icon={<Activity className="h-5 w-5" />}
          tone={summary.net >= 0 ? 'blue' : 'red'}
          sublabel={summary.net >= 0 ? t('kasa.positive') : t('kasa.negative')}
        />
        <StatCard
          title={t('dashboard.transactions')}
          value={summary.count.toString()}
          icon={<Hash className="h-5 w-5" />}
          tone="purple"
          sublabel={t('kasa.byFilter')}
        />
      </div>

      {formDirection && (
        <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm">
          <CardHeader className="p-4 border-b border-gray-200 dark:border-slate-800">
            <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
              {formDirection === 'IN' ? (
                <ArrowDownRight className="h-5 w-5 text-emerald-600" />
              ) : (
                <ArrowUpRight className="h-5 w-5 text-rose-600" />
              )}
              {formDirection === 'IN' ? t('kasa.cashInTitle') : t('kasa.cashOutTitle')}
            </CardTitle>
            <p className="text-sm text-gray-600 dark:text-slate-400">
              {formDirection === 'IN' ? t('kasa.cashInHint') : t('kasa.cashOutHint')}
            </p>
          </CardHeader>
          <CardContent className="p-4">
            <form
              onSubmit={handleSubmit((data) => {
                if (formDirection === 'OUT' && selectedAccount) {
                  const digits = CURRENCY_META[selectedAccount.currencyCode as CurrencyCode]?.decimalDigits ?? 2;
                  const factor = 10 ** digits;
                  const amount = Math.round(Number(data.amount) * factor) / factor;
                  if (amount - selectedBalance > 1 / factor / 2) {
                    toast.error(t('kasa.insufficientBalance', {
                      needed: amount,
                      available: selectedBalance,
                      currency: selectedAccount.currencyCode,
                    }));
                    return;
                  }
                }
                create.mutate(data);
              })}
              className="grid grid-cols-1 gap-3 md:grid-cols-3"
            >
              <div className="space-y-1">
                <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.accountRequired')}</Label>
                <select
                  {...register('cashAccountId', { required: true })}
                  onChange={(event) => setValue('cashAccountId', event.target.value)}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                >
                  <option value="">{t('common.select')}</option>
                  {accounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.code} - {account.name} ({account.currencyCode})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.currency')}</Label>
                <Input value={selectedAccount?.currencyCode ?? ''} readOnly className="bg-gray-100" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-gray-600 dark:text-slate-400">{t('kasa.currentBalance')}</Label>
                <Input
                  value={selectedAccount ? formatCashAmount(selectedBalance, selectedAccount.currencyCode) : ''}
                  readOnly
                  className="bg-gray-100 font-mono"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.amountRequired')}</Label>
                <Input
                  type="number"
                  inputMode="decimal"
                  step={selectedAccount?.currencyCode === 'IQD' ? '1' : '0.01'}
                  {...register('amount', { valueAsNumber: true, required: true, min: 0 })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                />
              </div>
              <div className="space-y-1 md:col-span-2">
                <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.description')}</Label>
                <Input
                  {...register('description')}
                  placeholder={formDirection === 'IN' ? t('kasa.cashInPlaceholder') : t('kasa.cashOutPlaceholder')}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                />
              </div>
              <div className="flex items-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setFormDirection(null)}
                  className="w-full"
                >
                  {t('common.cancel')}
                </Button>
                <Button
                  type="submit"
                  disabled={create.isPending}
                  className={`w-full text-white ${formDirection === 'IN' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'}`}
                >
                  {create.isPending ? t('common.saving') : t('common.save')}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm">
        <CardContent className="p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-6">
            <div className="space-y-1">
              <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.branch')}</Label>
              <select
                value={filterBranch}
                onChange={(e) => setFilterBranch(e.target.value)}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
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
              <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.account')}</Label>
              <select
                value={filterAccount}
                onChange={(e) => setFilterAccount(e.target.value)}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="all">{t('common.all')}</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.currency')}</Label>
              <select
                value={filterCurrency}
                onChange={(e) => setFilterCurrency(e.target.value)}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="all">{t('common.all')}</option>
                {Array.from(new Set([...accounts.map((a) => a.currencyCode), ...movements.map((m) => m.currencyCode)])).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.typeLabel')}</Label>
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="all">{t('common.all')}</option>
                <option value="IN">{t('kasa.inflow')}</option>
                <option value="OUT">{t('kasa.outflow')}</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.from')}</Label>
              <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.to')}</Label>
              <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm">
        <CardHeader className="p-4 border-b border-gray-200 dark:border-slate-800">
          <CardTitle className="flex items-center justify-between text-base text-gray-900 dark:text-slate-50">
            <span className="flex items-center gap-2">
              <ArrowLeftRight className="h-5 w-5 text-blue-600" />
              {t('kasa.movementsHeading')}
            </span>
            <Badge variant="outline" className="font-mono">
              {t('kasa.recordCount', { count: filtered.length })}
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {movementsQ.isLoading ? (
            <div className="p-8 text-center text-sm text-gray-500">{t('common.loading')}</div>
          ) : filtered.length === 0 ? (
            <EmptyState
              title={t('kasa.movementNotFound')}
              description={t('kasa.movementNotFoundDesc')}
              icon={ArrowLeftRight}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200 dark:bg-slate-900/40 dark:border-slate-800">
                    <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400">{t('common.date')}</th>
                    <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400">{t('common.account')}</th>
                    <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400">{t('kasa.source')}</th>
                    <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400">{t('common.typeLabel')}</th>
                    <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400">{t('common.currency')}</th>
                    <th className="px-4 py-3 text-right text-xs text-gray-600 dark:text-slate-400">{t('kasa.outflow')}</th>
                    <th className="px-4 py-3 text-right text-xs text-gray-600 dark:text-slate-400">{t('kasa.inflow')}</th>
                    <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400">{t('common.description')}</th>
                    <th className="px-4 py-3 text-right text-xs text-gray-600 dark:text-slate-400">{t('common.action')}</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((m) => (
                    <tr
                      key={m.id}
                      className="border-b border-gray-100 dark:border-slate-800 hover:bg-gray-50 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-4 py-3 text-sm text-gray-700 dark:text-slate-300">
                        {formatDateTime(m.movementDate)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-sm font-medium text-gray-900 dark:text-slate-50">{m.cashAccount.code}</div>
                        <div className="text-xs text-gray-500 dark:text-slate-400">{m.cashAccount.name}</div>
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-700 dark:text-slate-300">{sourceLabel(m.refType)}</td>
                      <td className="px-4 py-3">
                        {m.direction === 'IN' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-1 bg-green-100 text-green-700 rounded text-xs dark:bg-green-900/40 dark:text-green-300">
                            <ArrowDownRight className="w-3 h-3" />
                            {t('kasa.inflow')}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-1 bg-red-100 text-red-700 rounded text-xs dark:bg-red-900/40 dark:text-red-300">
                            <ArrowUpRight className="w-3 h-3" />
                            {t('kasa.outflow')}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="outline" className="font-mono">
                          <Coins className="mr-1 h-3 w-3" />
                          {m.currencyCode}
                        </Badge>
                      </td>
                      <td className={`px-4 py-3 text-right font-mono text-sm ${m.direction === 'OUT' ? 'font-semibold text-red-600' : 'text-gray-400'}`}>
                        {m.direction === 'OUT' ? formatCashAmount(Number(m.amount), m.currencyCode) : '-'}
                      </td>
                      <td className={`px-4 py-3 text-right font-mono text-sm ${m.direction === 'IN' ? 'font-semibold text-green-600' : 'text-gray-400'}`}>
                        {m.direction === 'IN' ? formatCashAmount(Number(m.amount), m.currencyCode) : '-'}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-700 dark:text-slate-300">
                        {m.description ?? <span className="text-gray-400">-</span>}
                        {m.user?.fullName ? <div className="text-xs text-gray-500">{m.user.fullName}</div> : null}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {m.movementId ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => submitCorrect(m.movementId!)}
                            className="bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200"
                          >
                            {t('cari.adjust')}
                          </Button>
                        ) : (
                          <span className="text-xs text-gray-400">—</span>
                        )}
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
