import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { CircleDollarSign, Euro, Wallet, DollarSign, Globe, Receipt, TrendingUp } from 'lucide-react';
import { DevExGrid, type DevExColumn } from '@/components/shared/DevExGrid';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { StatCard } from '@/components/ui/stat-card';
import { Badge } from '@/components/ui/badge';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { currentNumberLocale, formatIqd, isPreciousMetalCode } from '@/lib/format';
import { useBranchId } from '@/hooks/use-branch-id';

interface BalanceRow {
  currencyCode: string;
  totalForeign: number;
  totalTry: number;
  feeTotal: number;
  spreadProfit: number;
  profit: number;
}

interface BalanceReport {
  items: BalanceRow[];
  feeTotal: number;
  spreadProfit: number;
  profit: number;
}

export function VezneBalancePage() {
  const { t } = useTranslation();
  const branchId = useBranchId();
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));

  const { data } = useQuery({
    queryKey: ['vezne-balances', branchId, date],
    queryFn: () =>
      api.get('/vezne/balances', { params: { branchId, date: date || undefined } }).then((r) => r.data as BalanceReport),
    enabled: !!branchId,
  });

  const list = data?.items ?? [];
  const feeTotal = data?.feeTotal ?? 0;
  const spreadProfit = data?.spreadProfit ?? 0;
  const profit = data?.profit ?? 0;
  const columns: DevExColumn<BalanceRow>[] = [
    {
      key: 'currencyCode',
      caption: t('common.currency'),
      dataField: 'currencyCode',
      render: (row) => (
        <span className="font-mono font-semibold text-gray-900 dark:text-slate-100">{row.currencyCode}</span>
      ),
    },
    {
      key: 'totalForeign',
      caption: t('vezne.foreignTotal'),
      dataField: 'totalForeign',
      alignment: 'right',
      render: (row) => (
        <span className="font-mono text-gray-900 dark:text-slate-100">
          {Number(row.totalForeign).toLocaleString(currentNumberLocale(), {
            minimumFractionDigits: isPreciousMetalCode(row.currencyCode) ? 4 : 2,
          })}
          {isPreciousMetalCode(row.currencyCode) ? ' g' : ''}
        </span>
      ),
    },
    {
      key: 'iqdEquivalent',
      caption: t('vezne.iqdEquivalent'),
      dataField: 'totalTry',
      alignment: 'right',
      render: (row) => (
        <span className="font-mono text-gray-600 dark:text-slate-400">
          IQD {Number(row.totalTry).toLocaleString(currentNumberLocale(), { minimumFractionDigits: 2 })}
        </span>
      ),
    },
    {
      key: 'totalInIqd',
      caption: t('vezne.totalInIqd'),
      dataField: 'totalTry',
      alignment: 'right',
      render: (row) => (
        <span className="font-mono font-semibold text-gray-900 dark:text-slate-100">
          IQD {Number(row.totalTry).toLocaleString(currentNumberLocale(), { minimumFractionDigits: 2 })}
        </span>
      ),
    },
    {
      key: 'feeTotal',
      caption: t('reports.feeProfit'),
      dataField: 'feeTotal',
      alignment: 'right',
      render: (row) => (
        <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-300">
          {formatIqd(Number(row.feeTotal ?? 0))}
        </span>
      ),
    },
    {
      key: 'spreadProfit',
      caption: t('reports.spreadProfit'),
      dataField: 'spreadProfit',
      alignment: 'right',
      render: (row) => (
        <span className="font-mono text-gray-900 dark:text-slate-100">
          {formatIqd(Number(row.spreadProfit ?? 0))}
        </span>
      ),
    },
    {
      key: 'profit',
      caption: t('reports.profit'),
      dataField: 'profit',
      alignment: 'right',
      render: (row) => (
        <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-300">
          {formatIqd(Number(row.profit ?? 0))}
        </span>
      ),
    },
  ];
  const find = (c: string) => list.find((x) => x.currencyCode === c);
  const total = (c: string) => find(c)?.totalTry ?? 0;
  const otherCount = list.filter((x) => !['IQD', 'USD', 'EUR'].includes(x.currencyCode)).length;

  return (
    <div className="-mx-3 -my-3 min-h-[calc(100dvh-3.5rem)] bg-gray-50 dark:bg-slate-950 sm:-mx-4 sm:-my-4 lg:-mx-6 lg:-my-6">
      <div className="border-b bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="px-3 py-3 sm:px-6 sm:py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-gray-900 dark:text-slate-50">
                <Wallet className="h-6 w-6 text-blue-600" />
                {t('vezne.balancesTitle')}
              </h1>
              <p className="mt-1 text-sm text-gray-600 dark:text-slate-400">
                {t('vezne.balancesSubtitle')}
              </p>
            </div>
            <div className="w-40">
              <Input
                type="date"
                className="w-40"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-4 p-3 sm:space-y-6 sm:p-4 lg:p-6">
        {/* KPI */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-2 lg:grid-cols-4 lg:gap-4">
<StatCard
          title={t('vezne.totalIqd')}
          value={`IQD ${total('IQD').toLocaleString(currentNumberLocale())}`}
          icon={<CircleDollarSign className="h-5 w-5" />}
          tone="blue"
        />
          <StatCard
            title={t('vezne.totalUsd')}
            value={`IQD ${total('USD').toLocaleString(currentNumberLocale())}`}
            icon={<DollarSign className="h-5 w-5" />}
            tone="emerald"
          />
          <StatCard
            title={t('vezne.totalEur')}
            value={`IQD ${total('EUR').toLocaleString(currentNumberLocale())}`}
            icon={<Euro className="h-5 w-5" />}
            tone="amber"
          />
          <StatCard
            title={t('vezne.otherShort')}
            value={String(otherCount)}
            icon={<Globe className="h-5 w-5" />}
            tone="rose"
            sublabel={t('vezne.otherCurrencies')}
          />
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:gap-4">
          <StatCard
            title={t('reports.feeProfit')}
            value={`IQD ${formatIqd(feeTotal)}`}
            icon={<Receipt className="h-5 w-5" />}
            tone="emerald"
            sublabel={t('reports.feeProfitHint')}
          />
          <StatCard
            title={t('reports.spreadProfit')}
            value={`IQD ${formatIqd(spreadProfit)}`}
            icon={<TrendingUp className="h-5 w-5" />}
            tone="blue"
          />
          <StatCard
            title={t('reports.profit')}
            value={`IQD ${formatIqd(profit)}`}
            icon={<CircleDollarSign className="h-5 w-5" />}
            tone="amber"
            sublabel={t('reports.profitabilityDesc')}
          />
        </div>

        {/* Para Birimi Kartlar */}
        <Card className="bg-white dark:bg-slate-900 rounded-lg shadow-sm border border-gray-200 dark:border-slate-800">
          <CardHeader className="border-b border-gray-200 dark:border-slate-800 p-4">
            <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
              <Globe className="h-5 w-5 text-blue-600" />
              {t('vezne.currencyCards')}
            </CardTitle>
            <CardDescription className="text-gray-600 dark:text-slate-400">
              {t('vezne.currenciesListed', { count: list.length })}
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {list.length === 0 ? (
                <p className="col-span-full text-gray-400 text-sm py-8 text-center">
                  {t('vezne.noBalance')}
                </p>
              ) : (
                list.map((row) => (
                  <div
                    key={row.currencyCode}
                    className="rounded-lg border border-gray-200 bg-gray-50 p-4 transition-colors hover:bg-white dark:border-slate-800 dark:bg-slate-800/40 dark:hover:bg-slate-800"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-sm font-semibold text-gray-900 dark:text-slate-100">
                        {row.currencyCode}
                      </span>
                      <Badge
                        className={
                          row.currencyCode === 'IQD'
                            ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
                            : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                        }
                      >
                        {t('common.balance')}
                      </Badge>
                    </div>
                    <p className="mt-3 text-3xl font-bold text-gray-900 dark:text-slate-50">
                      {Number(row.totalForeign).toLocaleString(currentNumberLocale(), {
                        minimumFractionDigits: isPreciousMetalCode(row.currencyCode) ? 4 : 2,
                      })}
                      {isPreciousMetalCode(row.currencyCode) ? ' g' : ''}
                    </p>
                    <p className="mt-2 text-xs text-gray-600 dark:text-slate-400">
                      {t('vezne.iqdEquivalentColon')} IQD
                      {Number(row.totalTry).toLocaleString(currentNumberLocale(), { minimumFractionDigits: 2 })}
                    </p>
                    <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-300">
                      {t('reports.feeProfit')}: {formatIqd(Number(row.feeTotal ?? 0))} IQD
                    </p>
                    <p className="mt-1 text-xs font-medium text-gray-800 dark:text-slate-200">
                      {t('reports.profit')}: {formatIqd(Number(row.profit ?? 0))} IQD
                    </p>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>

        {/* Detay Tablosu */}
        <Card className="bg-white dark:bg-slate-900 rounded-lg shadow-sm border border-gray-200 dark:border-slate-800">
          <CardHeader className="border-b border-gray-200 dark:border-slate-800 p-4">
            <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
              <Wallet className="h-5 w-5 text-blue-600" />
              {t('vezne.detailTable')}
            </CardTitle>
          </CardHeader>
          <DevExGrid
            data={list}
            columns={columns}
            keyExpr="currencyCode"
            noDataText={t('common.noData')}
            pageSize={50}
          />
        </Card>
      </div>
    </div>
  );
}
