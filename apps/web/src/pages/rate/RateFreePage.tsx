import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { DollarSign, TrendingUp, TrendingDown, Activity, Globe, Filter } from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { StatCard } from '@/components/ui/stat-card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { formatCurrency, formatDateTime } from '@/lib/format';
import { CurrencyCode } from '@doviz/shared';
import { useBranchId } from '@/hooks/use-branch-id';

interface RateRow {
  code: string;
  buyRate: number;
  sellRate: number;
  rawBuyRate: number | null;
  rawSellRate: number | null;
  effectiveAt: string | null;
  spreadPct?: number;
}

const PIE_COLORS = ['#2563eb', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#f97316', '#ec4899'];

const inputClass =
  'w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white';

export function RateFreePage() {
  const { t } = useTranslation();
  const branchId = useBranchId();
  const [currencyFilter, setCurrencyFilter] = useState('');

  const { data: items = [] } = useQuery({
    queryKey: ['current-rates', branchId],
    queryFn: () => api.get('/exchange-rates/current', { params: { branchId } }).then((r) => r.data),
    enabled: !!branchId,
    refetchInterval: 15_000,
  });

  const stats = useMemo(() => {
    const arr = items as RateRow[];
    const total = arr.length;
    const avgSpread =
      total > 0
        ? arr.reduce((acc, r) => acc + (r.spreadPct ?? ((r.sellRate - r.buyRate) / r.buyRate) * 100), 0) /
          total
        : 0;
    const top = [...arr].sort((a, b) => b.sellRate - a.sellRate)[0];
    const raw = arr.filter((r) => r.rawBuyRate != null).length;
    return { total, avgSpread, top, raw };
  }, [items]);

  const pieData = useMemo(() => {
    return (items as RateRow[])
      .filter((r) => r.rawBuyRate != null)
      .slice(0, 8)
      .map((r) => ({ name: r.code, value: Number(r.buyRate.toFixed(2)) }));
  }, [items]);

  const filteredItems = useMemo(() => {
    if (!currencyFilter) return items as RateRow[];
    return (items as RateRow[]).filter((r) =>
      r.code.toLowerCase().includes(currencyFilter.toLowerCase()),
    );
  }, [items, currencyFilter]);

  return (
    <div className="-mx-3 -my-3 min-h-[calc(100dvh-3.5rem)] bg-gray-50 dark:bg-slate-950 sm:-mx-4 sm:-my-4 lg:-mx-6 lg:-my-6">
      <div className="border-b bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="px-3 py-3 sm:px-6 sm:py-4">
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-gray-900 dark:text-slate-50">
            <DollarSign className="h-6 w-6 text-blue-600" />
            {t('rate.free')}
          </h1>
          <p className="mt-1 text-sm text-gray-600 dark:text-slate-400">
            {t('rate.freeSubtitle')}
          </p>
        </div>
      </div>

      <div className="space-y-4 p-3 sm:space-y-6 sm:p-4 lg:p-6">
        {/* KPI Stats */}
        <div className="grid grid-cols-2 gap-2 md:grid-cols-2 lg:grid-cols-4 lg:gap-4">
          <StatCard
            title={t('rate.totalFx')}
            value={String(stats.total)}
            icon={<Globe className="h-5 w-5" />}
            tone="blue"
            sublabel={t('rate.activeRateCount')}
          />
          <StatCard
            title={t('rate.avgSpread')}
            value={`%${stats.avgSpread.toFixed(2)}`}
            icon={<Activity className="h-5 w-5" />}
            tone="violet"
            sublabel={t('rate.allFxLower')}
          />
          <StatCard
            title={t('rate.highestSell')}
            value={stats.top ? stats.top.code : '-'}
            icon={<TrendingUp className="h-5 w-5" />}
            tone="emerald"
            sublabel={stats.top ? formatCurrency(stats.top.sellRate, CurrencyCode.IQD) : '-'}
          />
          <StatCard
            title={t('rate.fromRaw')}
            value={`${stats.raw}/${stats.total}`}
            icon={<TrendingDown className="h-5 w-5" />}
            tone="amber"
            sublabel={t('rate.autoCalculatedLower')}
          />
        </div>

        {/* Filter Card */}
        <Card className="bg-white dark:bg-slate-900 rounded-lg shadow-sm border border-gray-200 dark:border-slate-800">
          <CardHeader className="border-b border-gray-200 dark:border-slate-800 p-4">
            <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
              <Filter className="h-5 w-5 text-blue-600" />
              {t('common.filters')}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
              <div className="space-y-2 md:col-span-2">
                <Label className="text-xs text-gray-600 dark:text-slate-400">{t('rate.searchFx')}</Label>
                <Input
                  className={inputClass}
                  placeholder="USD, EUR..."
                  value={currencyFilter}
                  onChange={(e) => setCurrencyFilter(e.target.value.toUpperCase())}
                />
              </div>
              <div className="flex items-end">
                <Button
                  variant="outline"
                  className="bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200"
                  onClick={() => setCurrencyFilter('')}
                >
                  {t('common.clear')}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Data Table */}
          <Card className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-lg shadow-sm border border-gray-200 dark:border-slate-800">
            <CardHeader className="border-b border-gray-200 dark:border-slate-800 p-4">
              <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
                <DollarSign className="h-5 w-5 text-blue-600" />
                {t('rate.liveTable')}
              </CardTitle>
              <CardDescription className="text-gray-600 dark:text-slate-400">
                {t('rate.ratesListed', { count: filteredItems.length })}
              </CardDescription>
            </CardHeader>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200 dark:bg-slate-900 dark:border-slate-800">
                    <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400 font-semibold">
                      {t('common.fx')}
                    </th>
                    <th className="px-4 py-3 text-right text-xs text-gray-600 dark:text-slate-400 font-semibold">
                      {t('rate.rawBuy')}
                    </th>
                    <th className="px-4 py-3 text-right text-xs text-gray-600 dark:text-slate-400 font-semibold">
                      {t('rate.rawSell')}
                    </th>
                    <th className="px-4 py-3 text-right text-xs text-gray-600 dark:text-slate-400 font-semibold">
                      {t('rate.buy')}
                    </th>
                    <th className="px-4 py-3 text-right text-xs text-gray-600 dark:text-slate-400 font-semibold">
                      {t('rate.sell')}
                    </th>
                    <th className="px-4 py-3 text-right text-xs text-gray-600 dark:text-slate-400 font-semibold">
                      {t('rate.spreadPct')}
                    </th>
                    <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400 font-semibold">
                      {t('rate.effectiveAt')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredItems.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-12 text-center text-gray-400 text-sm">
                        {t('rate.noRatesDefined')}
                      </td>
                    </tr>
                  ) : (
                    filteredItems.map((r) => {
                      const pct = ((r.sellRate - r.buyRate) / r.buyRate) * 100;
                      return (
                        <tr
                          key={r.code}
                          className="border-b border-gray-100 hover:bg-gray-50 cursor-pointer transition-colors dark:border-slate-800 dark:hover:bg-slate-800/40"
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-gradient-to-br from-blue-500 to-blue-600 text-xs font-bold text-white">
                                {r.code.slice(0, 3)}
                              </div>
                              <span className="font-semibold text-gray-900 dark:text-slate-100">
                                {r.code}
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-gray-600 dark:text-slate-400">
                            {r.rawBuyRate != null
                              ? formatCurrency(r.rawBuyRate, CurrencyCode.IQD)
                              : '-'}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-gray-600 dark:text-slate-400">
                            {r.rawSellRate != null
                              ? formatCurrency(r.rawSellRate, CurrencyCode.IQD)
                              : '-'}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold text-emerald-600">
                            {formatCurrency(r.buyRate, CurrencyCode.IQD)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold text-rose-600">
                            {formatCurrency(r.sellRate, CurrencyCode.IQD)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Badge variant="outline" className="font-mono">
                              %{pct.toFixed(2)}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-sm text-gray-600 dark:text-slate-400">
                            {r.effectiveAt ? formatDateTime(r.effectiveAt) : '-'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Pie chart */}
          <Card className="bg-white dark:bg-slate-900 rounded-lg shadow-sm border border-gray-200 dark:border-slate-800">
            <CardHeader className="border-b border-gray-200 dark:border-slate-800 p-4">
              <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
                <Globe className="h-5 w-5 text-blue-600" />
                {t('rate.fxDistribution')}
              </CardTitle>
              <CardDescription className="text-gray-600 dark:text-slate-400">
                {t('rate.byBuySize')}
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4">
              <div className="h-72">
                {pieData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={pieData}
                        cx="50%"
                        cy="50%"
                        innerRadius={50}
                        outerRadius={90}
                        paddingAngle={3}
                        dataKey="value"
                        label={(entry) => entry.name}
                        labelLine={false}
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
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="flex h-full items-center justify-center text-sm text-gray-400">
                    {t('common.noData')}
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
