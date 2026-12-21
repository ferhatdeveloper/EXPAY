import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  Wallet2,
  RefreshCw,
  TrendingUp,
  TrendingDown,
  Scale,
  Users,
  Search,
  Coins,
  Clock,
} from 'lucide-react';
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
import { formatNumber, formatDate } from '@/lib/format';
import { useBranchId } from '@/hooks/use-branch-id';
import { useQuoteCurrency } from '@/hooks/use-quote-currency';

interface BalRow {
  customerId: string;
  fullName: string;
  partyType?: string;
  balances: Array<{ currencyCode: string; balance: number }>;
}

interface CustomerTotal {
  customerId: string;
  fullName: string;
  partyType?: string;
  iqdBalance: number;
  tryBalance: number;
  usdBalance: number;
  eurBalance: number;
  quoteBalance: number;
  total: number;
  lastMovementDate?: string | null;
  movementCount: number;
}

export function CustomerBalancesPage() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const branchId = useBranchId();
  const quoteCurrency = useQuoteCurrency();
  const [search, setSearch] = useState('');
  const [partyFilter, setPartyFilter] = useState('all');

  const balancesQ = useQuery({
    queryKey: ['customer-balances', branchId],
    queryFn: () => api.get('/customers/balances/all', { params: { branchId } }).then((r) => (Array.isArray(r.data) ? r.data : []) as BalRow[]),
    enabled: !!branchId,
  });

  const movementsQ = useQuery({
    queryKey: ['customer-movements', branchId],
    queryFn: () => api.get('/customers/movements/list', { params: { branchId } }).then((r) => (Array.isArray(r.data) ? r.data : []) as Array<{ customerId?: string; customer?: { id?: string }; movementDate: string }>),
    enabled: !!branchId,
  });

  const rows = useMemo<CustomerTotal[]>(() => {
    const items = balancesQ.data ?? [];
    const movements = movementsQ.data ?? [];

    const lastDateByCustomer = new Map<string, { date: string; count: number }>();
    movements.forEach((m) => {
      const id = m.customerId ?? m.customer?.id;
      if (!id) return;
      const prev = lastDateByCustomer.get(id);
      if (!prev || new Date(m.movementDate) > new Date(prev.date)) {
        lastDateByCustomer.set(id, { date: m.movementDate, count: (prev?.count ?? 0) + 1 });
      } else {
        lastDateByCustomer.set(id, { date: prev.date, count: prev.count + 1 });
      }
    });

    return items.map((c) => {
      const iqdBalance = c.balances.find((b) => b.currencyCode === 'IQD')?.balance ?? 0;
      const tryBalance = c.balances.find((b) => b.currencyCode === 'TRY')?.balance ?? 0;
      const usdBalance = c.balances.find((b) => b.currencyCode === 'USD')?.balance ?? 0;
      const eurBalance = c.balances.find((b) => b.currencyCode === 'EUR')?.balance ?? 0;
      const quoteBalance = quoteCurrency === 'TRY' ? tryBalance : iqdBalance;
      const total = quoteBalance + usdBalance + eurBalance;
      const last = lastDateByCustomer.get(c.customerId);
      return {
        customerId: c.customerId,
        fullName: c.fullName,
        partyType: c.partyType,
        iqdBalance,
        tryBalance,
        usdBalance,
        eurBalance,
        quoteBalance,
        total,
        lastMovementDate: last?.date ?? null,
        movementCount: last?.count ?? 0,
      };
    });
  }, [balancesQ.data, movementsQ.data, quoteCurrency]);

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      if (partyFilter !== 'all' && (r.partyType || 'CUSTOMER') !== partyFilter) return false;
      if (!search) return true;
      return r.fullName.toLowerCase().includes(search.toLowerCase());
    });
  }, [rows, search, partyFilter]);

  const stats = useMemo(() => {
    let totalReceivable = 0;
    let totalDebt = 0;
    rows.forEach((r) => {
      r.quoteBalance > 0 ? (totalReceivable += r.quoteBalance) : (totalDebt += Math.abs(r.quoteBalance));
    });
    return {
      totalReceivable,
      totalDebt,
      net: totalReceivable - totalDebt,
      customerCount: rows.length,
    };
  }, [rows]);

  return (
    <PageShell>
      <PageHeader
        title={t('cari.balances')}
        description={t('cari.balancesDesc')}
        icon={Wallet2}
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => balancesQ.refetch()}
            disabled={balancesQ.isFetching}
            className="bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200"
          >
            <RefreshCw className={`mr-2 h-4 w-4 ${balancesQ.isFetching ? 'animate-spin' : ''}`} />
            {t('common.refresh')}
          </Button>
        }
      />

      {/* Stat Cards */}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-2 lg:grid-cols-4 lg:gap-4">
        <StatCard
          title={t('cari.totalCredit')}
          value={formatNumber(stats.totalReceivable, undefined, 2)}
          icon={<TrendingUp className="h-5 w-5" />}
          tone="green"
          sublabel={t('cari.quoteBased', { currency: quoteCurrency })}
        />
        <StatCard
          title={t('cari.totalDebit')}
          value={formatNumber(stats.totalDebt, undefined, 2)}
          icon={<TrendingDown className="h-5 w-5" />}
          tone="red"
          sublabel={t('cari.quoteBased', { currency: quoteCurrency })}
        />
        <StatCard
          title={t('cari.netPosition')}
          value={formatNumber(stats.net, undefined, 2)}
          icon={<Scale className="h-5 w-5" />}
          tone={stats.net >= 0 ? 'blue' : 'red'}
          sublabel={stats.net >= 0 ? t('cari.creditFavor') : t('cari.debitFavor')}
        />
        <StatCard
          title={t('cari.customerCount')}
          value={stats.customerCount.toString()}
          icon={<Users className="h-5 w-5" />}
          tone="purple"
          sublabel={t('cari.withBalance')}
        />
      </div>

      {/* Search Filter */}
      <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm">
        <CardContent className="p-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="space-y-1 md:col-span-2">
              <Label className="text-xs text-gray-600 dark:text-slate-400">{t('cari.searchCustomer')}</Label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <Input
                  className="w-full pl-9 px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                  placeholder={t('cari.searchByName')}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-gray-600 dark:text-slate-400">{t('cari.partyType')}</Label>
              <select
                value={partyFilter}
                onChange={(e) => setPartyFilter(e.target.value)}
                className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="all">{t('common.all')}</option>
                <option value="CUSTOMER">{t('cari.partyCustomer')}</option>
                <option value="WHOLESALER">{t('cari.partyWholesaler')}</option>
              </select>
            </div>
            <div className="flex items-end justify-end text-xs text-gray-500">
              {t('cari.customerCountLabel', { filtered: filtered.length, total: rows.length })}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Balances Table */}
      <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm">
        <CardHeader className="p-4 border-b border-gray-200 dark:border-slate-800">
          <CardTitle className="flex items-center justify-between text-base text-gray-900 dark:text-slate-50">
            <span className="flex items-center gap-2">
              <Coins className="h-5 w-5 text-blue-600" />
              {t('cari.balances')}
            </span>
            <Badge variant="outline" className="font-mono">
              {t('common.recordCount', { count: filtered.length })}
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {balancesQ.isLoading ? (
            <div className="p-8 text-center text-sm text-gray-500">{t('common.loading')}</div>
          ) : filtered.length === 0 ? (
            <EmptyState
              title={t('cari.noBalanceRecords')}
              description={t('cari.balancesEmptyDesc')}
              icon={Wallet2}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200 dark:bg-slate-900/40 dark:border-slate-800">
                    <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400">{t('common.customer')}</th>
                    <th className="px-4 py-3 text-right text-xs text-gray-600 dark:text-slate-400">IQD</th>
                    <th className="px-4 py-3 text-right text-xs text-gray-600 dark:text-slate-400">TRY</th>
                    <th className="px-4 py-3 text-right text-xs text-gray-600 dark:text-slate-400">USD</th>
                    <th className="px-4 py-3 text-right text-xs text-gray-600 dark:text-slate-400">EUR</th>
                    <th className="px-4 py-3 text-right text-xs text-gray-600 dark:text-slate-400">{t('cari.totalIqdEquivalent')}</th>
                    <th className="px-4 py-3 text-center text-xs text-gray-600 dark:text-slate-400">{t('cari.lastMovement')}</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r) => (
                    <tr
                      key={r.customerId}
                      className="border-b border-gray-100 dark:border-slate-800 hover:bg-gray-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-3">
                        <div className="text-sm font-medium text-gray-900 dark:text-slate-50">{r.fullName}</div>
                        <div className="text-xs text-gray-500 dark:text-slate-400">
                          {r.partyType === 'WHOLESALER' ? t('cari.partyWholesaler') : t('cari.partyCustomer')}
                        </div>
                        {r.movementCount > 0 && (
                          <div className="text-xs text-gray-500 dark:text-slate-400">{t('cari.movementCountLabel', { count: r.movementCount })}</div>
                        )}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono text-sm font-semibold ${
                          r.iqdBalance >= 0
                            ? 'text-green-600 dark:text-green-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {formatNumber(r.iqdBalance, undefined, 2)}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono text-sm font-semibold ${
                          r.tryBalance >= 0
                            ? 'text-green-600 dark:text-green-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {formatNumber(r.tryBalance, undefined, 2)}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono text-sm font-semibold ${
                          r.usdBalance >= 0
                            ? 'text-green-600 dark:text-green-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {formatNumber(r.usdBalance, undefined, 2)}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono text-sm font-semibold ${
                          r.eurBalance >= 0
                            ? 'text-green-600 dark:text-green-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {formatNumber(r.eurBalance, undefined, 2)}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono text-sm font-bold ${
                          r.total >= 0 ? 'text-blue-600 dark:text-blue-400' : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {formatNumber(r.total, undefined, 2)}
                      </td>
                      <td className="px-4 py-3 text-center text-xs text-gray-600 dark:text-slate-400">
                        {r.lastMovementDate ? (
                          <div className="flex items-center justify-center gap-1">
                            <Clock className="h-3 w-3" />
                            {formatDate(r.lastMovementDate)}
                          </div>
                        ) : (
                          <span className="text-gray-400">—</span>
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
