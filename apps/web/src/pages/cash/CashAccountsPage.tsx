import { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import {
  Wallet,
  Plus,
  RefreshCw,
  Pencil,
  Trash2,
  Building2,
  Coins,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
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
import {  currentNumberLocale  } from '@/lib/format';
import { useBranchId } from '@/hooks/use-branch-id';

interface CashAccount {
  id: string;
  code: string;
  name: string;
  currencyCode: string;
  active: boolean;
  branchId?: string;
  branch?: { code: string; name: string };
  balance?: number;
}

interface Branch {
  id: string;
  code: string;
  name: string;
}

interface AccountForm {
  code: string;
  name: string;
  currencyCode: string;
  branchId?: string;
}

const PIE_COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#8b5cf6', '#ef4444', '#06b6d4', '#ec4899', '#f97316'];

export function CashAccountsPage() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const branchId = useBranchId();
  const queryClient = useQueryClient();

  const [showForm, setShowForm] = useState(false);
  const [filterBranch, setFilterBranch] = useState<string>('all');
  const [filterCurrency, setFilterCurrency] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [search, setSearch] = useState('');

  const { register, handleSubmit, reset } = useForm<AccountForm>({
    defaultValues: { code: '', name: '', currencyCode: 'IQD' },
  });

  const branchesQ = useQuery({
    queryKey: ['branches-all'],
    queryFn: () => api.get('/branches').then((r) => (Array.isArray(r.data) ? r.data : r.data?.items ?? []) as Branch[]),
  });

  const accountsQ = useQuery({
    queryKey: ['cash-accounts', branchId],
    queryFn: () => api.get('/cash/accounts', { params: { branchId } }).then((r) => (Array.isArray(r.data) ? r.data : []) as CashAccount[]),
    enabled: !!branchId,
  });

  const create = useMutation({
    mutationFn: (data: AccountForm) => api.post('/cash/accounts', { ...data, branchId }).then((r) => r.data),
    onSuccess: () => {
      toast.success(t('kasa.accountCreated'));
      queryClient.invalidateQueries({ queryKey: ['cash-accounts', branchId] });
      setShowForm(false);
      reset({ code: '', name: '', currencyCode: 'IQD' });
    },
    onError: (e: { response?: { data?: { message?: string } } }) =>
      toast.error(e?.response?.data?.message ?? t('common.operationFailed')),
  });

  const remove = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      api.delete(`/cash/accounts/${id}`, { data: { auditReason: reason }, headers: { 'x-audit-reason': reason } }).then((r) => r.data),
    onSuccess: () => {
      toast.success(t('kasa.accountDeleted'));
      queryClient.invalidateQueries({ queryKey: ['cash-accounts', branchId] });
    },
    onError: (e: { response?: { data?: { message?: string } } }) =>
      toast.error(e?.response?.data?.message ?? t('kasa.deleteFailed')),
  });

  const accounts = accountsQ.data ?? [];
  const branches = branchesQ.data ?? [];

  const filtered = useMemo(() => {
    return accounts.filter((a) => {
      if (filterBranch !== 'all' && a.branchId !== filterBranch) return false;
      if (filterCurrency !== 'all' && a.currencyCode !== filterCurrency) return false;
      if (filterStatus === 'active' && !a.active) return false;
      if (filterStatus === 'passive' && a.active) return false;
      if (search) {
        const s = search.toLowerCase();
        if (!a.code.toLowerCase().includes(s) && !a.name.toLowerCase().includes(s)) return false;
      }
      return true;
    });
  }, [accounts, filterBranch, filterCurrency, filterStatus, search]);

  const stats = useMemo(() => {
    const total = accounts.length;
    const iqdCount = accounts.filter((a) => a.currencyCode === 'IQD').length;
    const usdCount = accounts.filter((a) => a.currencyCode === 'USD').length;
    const passive = accounts.filter((a) => !a.active).length;
    return { total, iqdCount, usdCount, passive };
  }, [accounts]);

  const pieData = useMemo(() => {
    const map = new Map<string, number>();
    accounts.forEach((a) => map.set(a.currencyCode, (map.get(a.currencyCode) ?? 0) + 1));
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [accounts]);

  const submitDelete = (id: string) => {
    const reason = window.prompt(t('kasa.deleteReasonPrompt'));
    if (!reason || reason.trim().length < 3) {
      toast.error(t('kasa.deleteReasonMin'));
      return;
    }
    remove.mutate({ id, reason: reason.trim() });
  };

  return (
    <PageShell>
      <PageHeader
        title={t('kasa.accounts')}
        description={t('kasa.accountsSubtitle')}
        icon={Wallet}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => accountsQ.refetch()}
              disabled={accountsQ.isFetching}
              className="bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200"
            >
              <RefreshCw className={`mr-2 h-4 w-4 ${accountsQ.isFetching ? 'animate-spin' : ''}`} />
              {t('common.refresh')}
            </Button>
            <Button
              onClick={() => setShowForm((v) => !v)}
              size="sm"
              className="bg-blue-600 text-white hover:bg-blue-700 transition-colors"
            >
              <Plus className="mr-2 h-4 w-4" />
              {showForm ? t('common.cancel') : t('common.newAccount')}
            </Button>
          </div>
        }
      />

      {/* Stat Cards */}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-2 lg:grid-cols-4 lg:gap-4">
        <StatCard title={t('common.totalAccounts')} value={stats.total.toString()} icon={<Wallet className="h-5 w-5" />} tone="blue" />
        <StatCard title={t('kasa.iqdAccounts')} value={stats.iqdCount.toString()} icon={<Coins className="h-5 w-5" />} tone="green" />
        <StatCard title={t('kasa.usdAccounts')} value={stats.usdCount.toString()} icon={<Coins className="h-5 w-5" />} tone="orange" />
        <StatCard title={t('kasa.passiveAccounts')} value={stats.passive.toString()} icon={<XCircle className="h-5 w-5" />} tone="red" />
      </div>

      {showForm && (
        <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm">
          <CardHeader className="p-4 border-b border-gray-200 dark:border-slate-800">
            <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
              <Plus className="h-5 w-5 text-blue-600" />
              {t('kasa.newCashAccount')}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4">
            <form
              onSubmit={handleSubmit((data) => create.mutate(data))}
              className="grid grid-cols-1 gap-3 md:grid-cols-4"
            >
              <div className="space-y-1">
                <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.accountCodeRequired')}</Label>
                <Input
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                  placeholder={t('kasa.codePlaceholder')}
                  {...register('code', { required: true })}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.accountNameRequired')}</Label>
                <Input
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                  placeholder={t('kasa.namePlaceholder')}
                  {...register('name', { required: true })}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.currencyRequired')}</Label>
                <Input
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                  placeholder="IQD / USD / EUR"
                  {...register('currencyCode', { required: true })}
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

      {/* Filter Bar + Table Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {/* Filter Bar */}
          <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm">
            <CardContent className="p-4">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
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
                <div className="space-y-1">
                  <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.currency')}</Label>
                  <select
                    value={filterCurrency}
                    onChange={(e) => setFilterCurrency(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                  >
                    <option value="all">{t('common.all')}</option>
                    {Array.from(new Set(accounts.map((a) => a.currencyCode))).map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.status')}</Label>
                  <select
                    value={filterStatus}
                    onChange={(e) => setFilterStatus(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                  >
                    <option value="all">{t('common.all')}</option>
                    <option value="active">{t('common.active')}</option>
                    <option value="passive">{t('common.inactive')}</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.searchLabel')}</Label>
                  <Input
                    placeholder={t('common.codeOrName')}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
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
                  <Building2 className="h-5 w-5 text-blue-600" />
                  {t('kasa.accounts')}
                </span>
                <Badge variant="outline" className="font-mono">
                  {filtered.length} / {accounts.length}
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {accountsQ.isLoading ? (
                <div className="p-8 text-center text-sm text-gray-500">{t('common.loading')}</div>
              ) : filtered.length === 0 ? (
                <EmptyState title={t('kasa.accountsNotFound')} description={t('kasa.accountsNotFoundDesc')} icon={Wallet} />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="bg-gray-50 border-b border-gray-200 dark:bg-slate-900/40 dark:border-slate-800">
                        <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400">{t('common.code')}</th>
                        <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400">{t('common.accountName')}</th>
                        <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400">{t('common.branch')}</th>
                        <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400">{t('common.currency')}</th>
                        <th className="px-4 py-3 text-right text-xs text-gray-600 dark:text-slate-400">{t('common.balance')}</th>
                        <th className="px-4 py-3 text-center text-xs text-gray-600 dark:text-slate-400">{t('common.status')}</th>
                        <th className="px-4 py-3 text-right text-xs text-gray-600 dark:text-slate-400">{t('common.action')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.map((a) => (
                        <tr
                          key={a.id}
                          className="border-b border-gray-100 dark:border-slate-800 hover:bg-gray-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                        >
                          <td className="px-4 py-3 font-mono text-sm font-medium text-gray-900 dark:text-slate-50">
                            {a.code}
                          </td>
                          <td className="px-4 py-3 text-sm text-gray-900 dark:text-slate-50">{a.name}</td>
                          <td className="px-4 py-3 text-sm text-gray-700 dark:text-slate-300">
                            {a.branch ? `${a.branch.code} - ${a.branch.name}` : '-'}
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant="outline" className="font-mono">
                              {a.currencyCode}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-sm text-gray-900 dark:text-slate-50">
                            {a.balance != null
                              ? a.balance.toLocaleString(currentNumberLocale(), { maximumFractionDigits: 2 })
                              : '—'}
                          </td>
                          <td className="px-4 py-3 text-center">
                            {a.active ? (
                              <span className="inline-flex items-center gap-1 px-2 py-1 bg-green-100 text-green-700 rounded text-xs dark:bg-green-900/40 dark:text-green-300">
                                <CheckCircle2 className="w-3 h-3" />
                                {t('common.active')}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-1 bg-gray-100 text-gray-700 rounded text-xs dark:bg-slate-800 dark:text-slate-400">
                                <XCircle className="w-3 h-3" />
                                {t('common.inactive')}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex gap-1">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => toast.info(t('kasa.editSoon'))}
                                className="bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => submitDelete(a.id)}
                                disabled={remove.isPending}
                                className="bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Pie Chart — Para Birimi Dağılımı */}
        <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm">
          <CardHeader className="p-4 border-b border-gray-200 dark:border-slate-800">
            <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
              <Coins className="h-5 w-5 text-blue-600" />
              {t('kasa.currencyDistribution')}
            </CardTitle>
            <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">{t('kasa.accountCountHint')}</p>
          </CardHeader>
          <CardContent className="p-4">
            <div className="h-72">
              {pieData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={50}
                      outerRadius={90}
                      paddingAngle={3}
                    >
                      {pieData.map((_, i) => (
                        <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'hsl(var(--popover))',
                        border: '1px solid hsl(var(--border))',
                        borderRadius: 8,
                      }}
                    />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <EmptyState title={t('common.noData')} description={t('kasa.chartEmptyDesc')} />
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </PageShell>
  );
}
