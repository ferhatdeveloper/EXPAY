import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import {
  Calculator,
  Plus,
  Search,
  Filter,
  ChevronRight,
  ChevronDown,
  Wallet,
  CircleDollarSign,
  TrendingDown,
  TrendingUp,
  Lock,
  PieChart as PieIcon,
  Edit,
  Eye,
  Power,
} from 'lucide-react';
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip,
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
import {  formatCurrency, currentNumberLocale  } from '@/lib/format';
import { CurrencyCode } from '@doviz/shared';
import { api } from '@/lib/api';

interface Account {
  id: string;
  code: string;
  name: string;
  type: 'ASSET' | 'LIABILITY' | 'EQUITY' | 'INCOME' | 'EXPENSE' | string;
  parentId?: string | null;
  parent?: { code: string; name: string } | null;
  balance?: string | number;
  active: boolean;
  isSystem?: boolean;
}

const TYPE_META: Record<string, { labelKey: string; tone: string; bg: string }> = {
  ASSET: { labelKey: 'muhasebe.assetUpper', tone: 'text-blue-700 dark:text-blue-300', bg: 'bg-blue-100 dark:bg-blue-900/40' },
  LIABILITY: { labelKey: 'muhasebe.liabilityUpper', tone: 'text-red-700 dark:text-red-300', bg: 'bg-red-100 dark:bg-red-900/40' },
  EQUITY: { labelKey: 'muhasebe.equityUpper', tone: 'text-green-700 dark:text-green-300', bg: 'bg-green-100 dark:bg-green-900/40' },
  INCOME: { labelKey: 'muhasebe.incomeUpper', tone: 'text-purple-700 dark:text-purple-300', bg: 'bg-purple-100 dark:bg-purple-900/40' },
  EXPENSE: { labelKey: 'muhasebe.expenseUpper', tone: 'text-orange-700 dark:text-orange-300', bg: 'bg-orange-100 dark:bg-orange-900/40' },
};

const PIE_COLORS: Record<string, string> = {
  ASSET: '#2563eb',
  LIABILITY: '#ef4444',
  EQUITY: '#10b981',
  INCOME: '#8b5cf6',
  EXPENSE: '#f59e0b',
};

export function AccountingAccountsPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [activeFilter, setActiveFilter] = useState<string>('ALL');
  const [parentFilter, setParentFilter] = useState<string>('all');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const { register, handleSubmit, reset } = useForm<{ code: string; name: string; type: string; parentCode?: string }>({
    defaultValues: { type: 'ASSET' },
  });

  const { data: items = [] } = useQuery({
    queryKey: ['accounting-accounts'],
    queryFn: () => api.get('/accounting/accounts').then((r) => r.data),
  });

  const create = useMutation({
    mutationFn: (data: unknown) => api.post('/accounting/accounts', data).then((r) => r.data),
    onSuccess: () => {
      toast.success(t('muhasebe.accountCreated'));
      queryClient.invalidateQueries({ queryKey: ['accounting-accounts'] });
      setShowForm(false);
      reset({ type: 'ASSET' });
    },
  });

  const filtered = useMemo(() => {
    return (items as Account[]).filter((a) => {
      if (typeFilter !== 'ALL' && a.type !== typeFilter) return false;
      if (activeFilter === 'ACTIVE' && !a.active) return false;
      if (activeFilter === 'INACTIVE' && a.active) return false;
      if (parentFilter !== 'all' && a.parentId !== parentFilter) return false;
      if (search) {
        const q = search.toLowerCase();
        if (!a.code.toLowerCase().includes(q) && !a.name.toLowerCase().includes(q))
          return false;
      }
      return true;
    });
  }, [items, typeFilter, activeFilter, parentFilter, search]);

  const stats = useMemo(() => {
    const list = items as Account[];
    const total = list.length;
    const active = list.filter((a) => a.active).length;
    const inactive = list.filter((a) => !a.active).length;
    const system = list.filter((a) => a.isSystem).length;
    return { total, active, inactive, system };
  }, [items]);

  const pieData = useMemo(() => {
    const list = items as Account[];
    const counts: Record<string, number> = {};
    for (const a of list) {
      counts[a.type] = (counts[a.type] ?? 0) + 1;
    }
    return Object.entries(counts).map(([type, value]) => ({
      name: TYPE_META[type]?.labelKey ? t(TYPE_META[type].labelKey) : type,
      code: type,
      value,
    }));
  }, [items, t]);

  const toggleExpand = (id: string) => setExpanded((s) => ({ ...s, [id]: !s[id] }));

  const columns: Column<Account>[] = [
    {
      key: 'code',
      header: t('common.code'),
      width: '120px',
      render: (a) => (
        <span className="font-mono text-sm font-semibold text-gray-900 dark:text-slate-50">{a.code}</span>
      ),
    },
    {
      key: 'name',
      header: t('common.accountName'),
      render: (a) => (
        <div className="flex items-center gap-2">
          <button
            onClick={() => toggleExpand(a.id)}
            className="text-gray-400 hover:text-gray-700 dark:hover:text-slate-300"
          >
            {expanded[a.id] ? (
              <ChevronDown className="h-3 w-3" />
            ) : (
              <ChevronRight className="h-3 w-3" />
            )}
          </button>
          <span className="text-sm font-medium text-gray-900 dark:text-slate-50">{a.name}</span>
        </div>
      ),
    },
    {
      key: 'type',
      header: t('common.typeLabel'),
      render: (a) => {
        const meta = TYPE_META[a.type];
        return (
          <span
            className={cn(
              'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold',
              meta?.bg,
              meta?.tone,
            )}
          >
            {meta?.labelKey ? t(meta.labelKey) : a.type}
          </span>
        );
      },
    },
    {
      key: 'parent',
      header: t('muhasebe.parentAccount'),
      render: (a) =>
        a.parent ? (
          <span className="font-mono text-xs text-gray-600 dark:text-slate-400">{a.parent.code}</span>
        ) : (
          <span className="text-xs text-gray-400">—</span>
        ),
    },
    {
      key: 'balance',
      header: t('common.balance'),
      className: 'text-right',
      render: (a) =>
        a.balance != null ? (
          <span className="font-mono text-sm font-medium text-gray-900 dark:text-slate-50">
            {formatCurrency(Number(a.balance), CurrencyCode.IQD, 'tr')}
          </span>
        ) : (
          <span className="text-xs text-gray-400">—</span>
        ),
    },
    {
      key: 'active',
      header: t('common.status'),
      render: (a) =>
        a.active ? (
          <span className="inline-flex items-center gap-1 px-2 py-1 bg-green-100 text-green-700 rounded text-xs dark:bg-green-900/40 dark:text-green-300">
            <span className="h-1.5 w-1.5 rounded-full bg-green-500" />
            {t('common.active')}
          </span>
        ) : (
          <span className="inline-flex items-center rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-600 dark:bg-slate-800 dark:text-slate-400">
            {t('common.inactive')}
          </span>
        ),
    },
    {
      key: 'actions',
      header: '',
      className: 'text-right',
      render: () => (
        <div className="flex items-center justify-end gap-1">
          <Button variant="outline" size="icon" className="h-8 w-8 bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200">
            <Eye className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="icon" className="h-8 w-8 bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200">
            <Edit className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="icon" className="h-8 w-8 bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200 text-red-600">
            <Power className="h-4 w-4" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <PageShell>
      <PageHeader
        icon={Calculator}
        title={t('muhasebe.accounts')}
        description={t('muhasebe.accountsSubtitle')}
        actions={
          <Button
            onClick={() => setShowForm((v) => !v)}
            className="bg-blue-600 text-white hover:bg-blue-700 transition-colors"
          >
            <Plus className="mr-2 h-4 w-4" />
            {showForm ? t('common.cancel') : t('common.newAccount')}
          </Button>
        }
      />

      {/* STAT CARDS */}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-2 lg:grid-cols-4 lg:gap-4">
        <StatCard title={t('common.totalAccounts')} value={stats.total.toLocaleString(currentNumberLocale())} icon={<Wallet className="h-5 w-5" />} tone="blue" />
        <StatCard
          title={t('common.active')}
          value={stats.active.toLocaleString(currentNumberLocale())}
          icon={<CircleDollarSign className="h-5 w-5" />}
          tone="green"
          trend={{ value: `${stats.total ? Math.round((stats.active / stats.total) * 100) : 0}%`, direction: 'up' }}
        />
        <StatCard title={t('common.inactive')} value={stats.inactive.toLocaleString(currentNumberLocale())} icon={<TrendingDown className="h-5 w-5" />} tone="red" />
        <StatCard title={t('common.system')} value={stats.system.toLocaleString(currentNumberLocale())} icon={<Lock className="h-5 w-5" />} tone="purple" sublabel={t('muhasebe.cannotChange')} />
      </div>

      {/* FİLTRE BAR + LİSTE */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm lg:col-span-2">
          <CardHeader className="p-4 border-b border-gray-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
                <Calculator className="h-4 w-4 text-blue-600" />
                {t('muhasebe.accountList')}
                <Badge variant="outline" className="ml-2 font-mono">
                  {filtered.length}
                </Badge>
              </CardTitle>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                  <Input
                    placeholder={t('muhasebe.searchAccount')}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="h-9 w-56 pl-7 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                  />
                </div>
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  className="h-9 px-3 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                >
                  <option value="ALL">{t('muhasebe.allTypes')}</option>
                  <option value="ASSET">{t('muhasebe.asset')}</option>
                  <option value="LIABILITY">{t('muhasebe.liability')}</option>
                  <option value="EQUITY">{t('muhasebe.equity')}</option>
                  <option value="INCOME">{t('muhasebe.income')}</option>
                  <option value="EXPENSE">{t('muhasebe.expense')}</option>
                </select>
                <select
                  value={parentFilter}
                  onChange={(e) => setParentFilter(e.target.value)}
                  className="h-9 px-3 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                >
                  <option value="all">{t('muhasebe.allParents')}</option>
                  {(items as Account[])
                    .filter((a) => !a.parentId)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.code} - {p.name}
                      </option>
                    ))}
                </select>
                <select
                  value={activeFilter}
                  onChange={(e) => setActiveFilter(e.target.value)}
                  className="h-9 px-3 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                >
                  <option value="ALL">{t('admin.allStatuses')}</option>
                  <option value="ACTIVE">{t('common.active')}</option>
                  <option value="INACTIVE">{t('common.inactive')}</option>
                </select>
              </div>
            </div>
          </CardHeader>
          {showForm && (
            <CardContent className="p-4 border-b border-gray-200 dark:border-slate-800 bg-gray-50 dark:bg-slate-900/40">
              <form
                onSubmit={handleSubmit((data) =>
                  create.mutate({ ...data, currencyCode: 'IQD' }),
                )}
                className="grid grid-cols-1 gap-3 md:grid-cols-4"
              >
                <div className="space-y-1.5">
                  <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.accountCode')}</Label>
                  <Input
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-gray-50 dark:bg-slate-800 dark:border-slate-700"
                    placeholder="100.01"
                    {...register('code', { required: true })}
                  />
                </div>
                <div className="space-y-1.5 md:col-span-2">
                  <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.accountName')}</Label>
                  <Input
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-gray-50 dark:bg-slate-800 dark:border-slate-700"
                    placeholder={t('nav.kasa')}
                    {...register('name', { required: true })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.typeLabel')}</Label>
                  <select
                    {...register('type')}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-gray-50 dark:bg-slate-800 dark:border-slate-700"
                  >
                    <option value="ASSET">{t('muhasebe.asset')}</option>
                    <option value="LIABILITY">{t('muhasebe.liability')}</option>
                    <option value="EQUITY">{t('muhasebe.equity')}</option>
                    <option value="INCOME">{t('muhasebe.income')}</option>
                    <option value="EXPENSE">{t('muhasebe.expense')}</option>
                  </select>
                </div>
                <div className="md:col-span-4 flex items-center justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setShowForm(false)}
                    className="bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200"
                  >
                    {t('common.cancel')}
                  </Button>
                  <Button type="submit" disabled={create.isPending} className="bg-blue-600 text-white hover:bg-blue-700 transition-colors">
                    <Plus className="mr-2 h-4 w-4" />
                    {t('muhasebe.createAccount')}
                  </Button>
                </div>
              </form>
            </CardContent>
          )}
          <CardContent className="p-0">
            {filtered.length === 0 ? (
              <EmptyState
                title={t('muhasebe.accountNotFound')}
                description={t('muhasebe.accountNotFoundDesc')}
                icon={Filter}
              />
            ) : (
              <DataTable columns={columns} data={filtered} rowKey={(a) => a.id} />
            )}
          </CardContent>
        </Card>

        {/* PIE CHART */}
        <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm">
          <CardHeader className="p-4 border-b border-gray-200 dark:border-slate-800">
            <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
              <PieIcon className="h-4 w-4 text-blue-600" />
              {t('muhasebe.typeDistribution')}
            </CardTitle>
            <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
              {t('muhasebe.accountsTotalHint', { count: stats.total })}
            </p>
          </CardHeader>
          <CardContent className="p-4">
            {pieData.length === 0 ? (
              <EmptyState title={t('common.noData')} icon={PieIcon} />
            ) : (
              <>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={pieData}
                        cx="50%"
                        cy="50%"
                        innerRadius={45}
                        outerRadius={80}
                        paddingAngle={3}
                        dataKey="value"
                      >
                        {pieData.map((d, i) => (
                          <Cell key={i} fill={PIE_COLORS[d.code] ?? '#64748b'} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'hsl(var(--popover))',
                          border: '1px solid hsl(var(--border))',
                          borderRadius: 8,
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="mt-3 space-y-1.5">
                  {pieData.map((d) => (
                    <div key={d.code} className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: PIE_COLORS[d.code] }}
                        />
                        <span className="font-medium text-gray-700 dark:text-slate-300">
                          {d.name}
                        </span>
                      </div>
                      <span className="font-mono font-semibold text-gray-900 dark:text-slate-50">
                        {d.value}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </PageShell>
  );
}
