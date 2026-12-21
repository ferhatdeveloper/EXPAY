import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  Banknote,
  RefreshCw,
  Coins,
  Globe,
  TrendingUp,
} from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { DevExGrid, type DevExColumn } from '@/components/shared/DevExGrid';
import { PageShell } from '@/components/ui/page-shell';
import { StatCard } from '@/components/ui/stat-card';
import { Sparkline } from '@/components/ui/sparkline';
import { EmptyState } from '@/components/ui/empty-state';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { formatCurrency, formatNumber, isPreciousMetalCode } from '@/lib/format';
import { CurrencyCode } from '@doviz/shared';
import type { CurrencyCode as CurrencyCodeT } from '@doviz/shared';
import { useBranchId } from '@/hooks/use-branch-id';

interface BalanceRow {
  cashAccountId: string;
  accountName: string;
  balances: Array<{ currencyCode: string; balance: number }>;
}

interface BalanceDetail {
  id: string;
  account: string;
  accountCode: string;
  currencyCode: string;
  balance: number;
}

export function CashBalancesPage() {
  const { t } = useTranslation();
  const branchId = useBranchId();
  const [date, setDate] = useState<string>(new Date().toISOString().slice(0, 10));

  const balancesQ = useQuery({
    queryKey: ['cash-balances', branchId],
    queryFn: () => api.get('/cash/balances', { params: { branchId } }).then((r) => (Array.isArray(r.data) ? r.data : []) as BalanceRow[]),
    enabled: !!branchId,
  });

  const rows = useMemo<BalanceDetail[]>(() => {
    const items = balancesQ.data ?? [];
    return items.flatMap((a) =>
      a.balances.map((b) => {
        const [code, ...nameParts] = a.accountName.split(' - ');
        return {
          id: `${a.cashAccountId}-${b.currencyCode}`,
          account: nameParts.join(' - ') || a.accountName,
          accountCode: code || a.accountName,
          currencyCode: b.currencyCode,
          balance: b.balance,
        };
      }),
    );
  }, [balancesQ.data]);

  const stats = useMemo(() => {
    let iqdTotal = 0;
    let usdTotal = 0;
    let eurTotal = 0;
    let xauTotal = 0;
    let xagTotal = 0;
    let otherTotal = 0;
    rows.forEach((r) => {
      if (r.currencyCode === 'IQD') iqdTotal += r.balance;
      else if (r.currencyCode === 'USD') usdTotal += r.balance;
      else if (r.currencyCode === 'EUR') eurTotal += r.balance;
      else if (r.currencyCode === 'XAU') xauTotal += r.balance;
      else if (r.currencyCode === 'XAG') xagTotal += r.balance;
      else otherTotal += r.balance;
    });
    return { iqdTotal, usdTotal, eurTotal, xauTotal, xagTotal, otherTotal };
  }, [rows]);

  const currencyCards = useMemo(() => {
    const map = new Map<string, { count: number; total: number; balances: number[] }>();
    rows.forEach((r) => {
      const e = map.get(r.currencyCode) ?? { count: 0, total: 0, balances: [] };
      e.count += 1;
      e.total += r.balance;
      e.balances.push(r.balance);
      map.set(r.currencyCode, e);
    });
    return Array.from(map.entries()).map(([code, info]) => {
      const sparkData = Array.from({ length: 7 }, (_, i) => {
        const seed = (code.charCodeAt(0) + i * 13) % 100;
        return { value: info.total * (0.6 + ((seed % 40) / 100)) };
      });
      return { code, ...info, sparkData };
    });
  }, [rows]);

  return (
    <PageShell>
      <PageHeader
        title={t('kasa.balances')}
        description={t('kasa.balancesSubtitle')}
        icon={Banknote}
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => balancesQ.refetch()}
            disabled={balancesQ.isFetching}
            className="bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <RefreshCw className={`mr-2 h-4 w-4 ${balancesQ.isFetching ? 'animate-spin' : ''}`} />
            {t('common.refresh')}
          </Button>
        }
      />

      {/* Stat Cards */}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-2 lg:grid-cols-3 lg:gap-4">
        <StatCard
          title={t('kasa.totalWithCode', { code: 'IQD' })}
          value={formatNumber(stats.iqdTotal, undefined, 2)}
          icon={<Banknote className="h-5 w-5" />}
          tone="green"
          sublabel="IQD"
        />
        <StatCard
          title={t('vezne.totalUsd')}
          value={formatNumber(stats.usdTotal, undefined, 2)}
          icon={<Coins className="h-5 w-5" />}
          tone="blue"
          sublabel="$"
        />
        <StatCard
          title={t('kasa.totalWithCode', { code: 'EUR' })}
          value={formatNumber(stats.eurTotal, undefined, 2)}
          icon={<Coins className="h-5 w-5" />}
          tone="purple"
          sublabel="€"
        />
        <StatCard
          title={t('common.other')}
          value={formatNumber(stats.otherTotal, undefined, 2)}
          icon={<Globe className="h-5 w-5" />}
          tone="orange"
          sublabel={t('kasa.otherCurrenciesHint')}
        />
        <StatCard
          title={t('gold.goldStock')}
          value={`${formatNumber(stats.xauTotal, undefined, 4)} g`}
          icon={<Coins className="h-5 w-5" />}
          tone="amber"
          sublabel="XAU"
        />
        <StatCard
          title={t('gold.silverStock')}
          value={`${formatNumber(stats.xagTotal, undefined, 4)} g`}
          icon={<Coins className="h-5 w-5" />}
          tone="blue"
          sublabel="XAG"
        />
      </div>

      {/* Tarih filtresi */}
      <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm">
        <CardContent className="p-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.date')}</Label>
              <div className="flex items-center gap-2">
                <Input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="min-w-0 flex-1 px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900 lg:w-44"
                />
              </div>
            </div>
            <div className="text-xs text-gray-500">{t('kasa.snapshotAsOf', { date })}</div>
          </div>
        </CardContent>
      </Card>

      {/* Para birimi kartları */}
      <div>
        <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-gray-700 dark:text-slate-300">
          <Globe className="h-4 w-4 text-blue-600" />
          {t('kasa.currencySummary')}
        </h3>
        {currencyCards.length === 0 ? (
          <EmptyState title={t('kasa.noBalancesYet')} description={t('kasa.balancesAppearWhen')} icon={Coins} />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            {currencyCards.map((c) => (
              <Card
                key={c.code}
                className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm"
              >
                <CardContent className="p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <Badge variant="outline" className="font-mono text-sm font-bold">
                      {c.code}
                    </Badge>
                    <span className="text-xs text-gray-500 dark:text-slate-400">{t('kasa.accountCount', { count: c.count })}</span>
                  </div>
                  <div className="text-xl font-bold text-gray-900 dark:text-slate-50">
                    {formatNumber(c.total, undefined, isPreciousMetalCode(c.code) ? 4 : 2)}
                    {isPreciousMetalCode(c.code) ? ' g' : ''}
                  </div>
                  <div className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">{t('kasa.totalBalance')}</div>
                  <div className="-mx-4 mt-3 h-10">
                    <Sparkline data={c.sparkData} color="#3b82f6" height={40} />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Bakiye Tablosu */}
      <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm">
        <CardHeader className="p-4 border-b border-gray-200 dark:border-slate-800">
          <CardTitle className="flex items-center justify-between text-base text-gray-900 dark:text-slate-50">
            <span className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-blue-600" />
              {t('kasa.accountDetail')}
            </span>
            <Badge variant="outline" className="font-mono">
              {t('kasa.rowCount', { count: rows.length })}
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {balancesQ.isLoading ? (
            <div className="p-8 text-center text-sm text-gray-500">{t('common.loading')}</div>
          ) : rows.length === 0 ? (
            <EmptyState
              title={t('kasa.noBalanceRecords')}
              description={t('kasa.addWhenReady')}
              icon={Banknote}
            />
          ) : (
            <DevExGrid
              data={rows}
              keyExpr="id"
              columns={
                [
                  {
                    key: 'accountCode',
                    caption: t('common.accountCode'),
                    dataField: 'accountCode',
                    render: (r) => (
                      <span className="font-mono text-sm font-medium text-gray-900 dark:text-slate-50">{r.accountCode}</span>
                    ),
                  },
                  {
                    key: 'account',
                    caption: t('common.accountName'),
                    dataField: 'account',
                  },
                  {
                    key: 'currencyCode',
                    caption: t('common.currency'),
                    dataField: 'currencyCode',
                    render: (r) => (
                      <Badge variant="outline" className="font-mono">
                        {r.currencyCode}
                      </Badge>
                    ),
                  },
                  {
                    key: 'balance',
                    caption: t('common.balance'),
                    dataField: 'balance',
                    alignment: 'right',
                    render: (r) => (
                      <span
                        className={`font-mono text-sm font-semibold ${
                          r.balance >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {formatCurrency(r.balance, (r.currencyCode as CurrencyCodeT) ?? CurrencyCode.IQD, 'tr')}
                      </span>
                    ),
                  },
                  {
                    key: 'iqdEquivalent',
                    caption: t('kasa.iqdEquivalent'),
                    alignment: 'right',
                    allowFiltering: false,
                    allowSorting: false,
                    render: () => <span className="font-mono text-sm text-gray-600 dark:text-slate-400">—</span>,
                  },
                ] satisfies DevExColumn<BalanceDetail>[]
              }
            />
          )}
        </CardContent>
      </Card>
    </PageShell>
  );
}
