import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  Activity,
  Filter,
  LineChart as LineChartIcon,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { StatCard } from '@/components/ui/stat-card';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { formatDateTime } from '@/lib/format';
import { useBranchId } from '@/hooks/use-branch-id';

interface DevRow {
  id: string;
  currencyCode: string;
  rateType: string;
  previousRate: string;
  newRate: string;
  deviationPct: string;
  direction: string;
  createdAt: string;
  user: { fullName: string };
}

const rateTypeVariant: Record<string, string> = {
  RAW_FREE: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  FREE: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  CLOSING: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300',
  MANUAL: 'bg-gray-100 text-gray-700 dark:bg-slate-800 dark:text-slate-300',
};

type Severity = 'critical' | 'warning' | 'normal';

function getSeverity(pct: number): Severity {
  const abs = Math.abs(pct);
  if (abs >= 5) return 'critical';
  if (abs >= 2) return 'warning';
  return 'normal';
}

const severityVariant: Record<Severity, string> = {
  critical: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300',
  warning: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  normal: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
};

const inputClass =
  'w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white';

export function RateDeviationPage() {
  const { t } = useTranslation();
  const branchId = useBranchId();
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [currencyCode, setCurrencyCode] = useState('');
  const [threshold, setThreshold] = useState('2');

  const rateTypeLabel = (type: string) => {
    if (type === 'RAW_FREE') return t('rate.typeRawFree');
    if (type === 'FREE') return t('rate.typeFree');
    if (type === 'CLOSING') return t('rate.typeClosing');
    if (type === 'MANUAL') return t('rate.manual');
    return type;
  };

  const severityLabel = (sev: Severity) => t(`sapma.${sev}`);

  const { data = { items: [] } } = useQuery({
    queryKey: ['rate-deviations', branchId, startDate, endDate, currencyCode],
    queryFn: () =>
      api
        .get('/exchange-rates/deviations', {
          params: {
            branchId,
            currencyCode: currencyCode || undefined,
            startDate,
            endDate,
            pageSize: 200,
          },
        })
        .then((r) => r.data),
  });

  const items = (data.items as DevRow[]) ?? [];

  const thresholdNum = parseFloat(threshold) || 0;

  const stats = useMemo(() => {
    const critical = items.filter((i) => Math.abs(Number(i.deviationPct)) >= 5).length;
    const warning = items.filter(
      (i) => Math.abs(Number(i.deviationPct)) >= 2 && Math.abs(Number(i.deviationPct)) < 5,
    ).length;
    const normal = items.filter((i) => Math.abs(Number(i.deviationPct)) < 2).length;
    const totalDeviation = items.reduce((acc, i) => acc + Math.abs(Number(i.deviationPct)), 0);
    const avg = items.length > 0 ? totalDeviation / items.length : 0;
    return { critical, warning, normal, avg, total: items.length };
  }, [items]);

  const filtered = items.filter((i) => Math.abs(Number(i.deviationPct)) >= thresholdNum);

  // Trend chart
  const trendData = useMemo(() => {
    const map = new Map<string, { sum: number; count: number; date: string }>();
    items.forEach((i) => {
      const d = new Date(i.createdAt).toISOString().slice(0, 10);
      const cur = map.get(d) ?? { sum: 0, count: 0, date: d };
      cur.sum += Math.abs(Number(i.deviationPct));
      cur.count += 1;
      map.set(d, cur);
    });
    return Array.from(map.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-30)
      .map((d) => ({
        date: d.date.slice(5),
        value: Number((d.sum / d.count).toFixed(2)),
      }));
  }, [items]);

  return (
    <div className="-mx-3 -my-3 min-h-[calc(100dvh-3.5rem)] bg-gray-50 dark:bg-slate-950 sm:-mx-4 sm:-my-4 lg:-mx-6 lg:-my-6">
      <div className="border-b bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="px-3 py-3 sm:px-6 sm:py-4">
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-gray-900 dark:text-slate-50">
            <AlertTriangle className="h-6 w-6 text-blue-600" />
            {t('sapma.title')}
          </h1>
          <p className="mt-1 text-sm text-gray-600 dark:text-slate-400">
            {t('sapma.subtitle')}
          </p>
        </div>
      </div>

      <div className="space-y-4 p-3 sm:space-y-6 sm:p-4 lg:p-6">
        {/* KPI Stats */}
        <div className="grid grid-cols-2 gap-2 md:grid-cols-2 lg:grid-cols-4 lg:gap-4">
          <StatCard
            title={t('sapma.total')}
            value={String(stats.total)}
            icon={<Activity className="h-5 w-5" />}
            tone="blue"
            sublabel={t('sapma.thresholdSublabel', { value: thresholdNum })}
          />
          <StatCard
            title={t('sapma.critical')}
            value={String(stats.critical)}
            icon={<AlertTriangle className="h-5 w-5" />}
            tone="rose"
            sublabel={t('sapma.criticalHint')}
            progress={stats.total > 0 ? (stats.critical / stats.total) * 100 : 0}
          />
          <StatCard
            title={t('sapma.warning')}
            value={String(stats.warning)}
            icon={<AlertTriangle className="h-5 w-5" />}
            tone="amber"
            sublabel={t('sapma.warningHint')}
            progress={stats.total > 0 ? (stats.warning / stats.total) * 100 : 0}
          />
          <StatCard
            title={t('sapma.normal')}
            value={String(stats.normal)}
            icon={<Activity className="h-5 w-5" />}
            tone="emerald"
            sublabel={t('sapma.normalHint')}
            progress={stats.total > 0 ? (stats.normal / stats.total) * 100 : 0}
          />
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Filters + table */}
          <div className="space-y-6 lg:col-span-2">
            <Card className="bg-white dark:bg-slate-900 rounded-lg shadow-sm border border-gray-200 dark:border-slate-800">
              <CardHeader className="border-b border-gray-200 dark:border-slate-800 p-4">
                <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
                  <Filter className="h-5 w-5 text-blue-600" />
                  {t('common.filters')}
                </CardTitle>
                <CardDescription className="text-gray-600 dark:text-slate-400">
                  {t('sapma.filterHint')}
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                  <div className="space-y-2">
                    <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.from')}</Label>
                    <Input
                      type="date"
                      className={inputClass}
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.to')}</Label>
                    <Input
                      type="date"
                      className={inputClass}
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.fx')}</Label>
                    <Input
                      className={inputClass}
                      value={currencyCode}
                      onChange={(e) => setCurrencyCode(e.target.value.toUpperCase())}
                      placeholder="USD"
                      maxLength={4}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs text-gray-600 dark:text-slate-400">{t('sapma.thresholdPct')}</Label>
                    <Input
                      type="number"
                      step="0.1"
                      min="0"
                      className={inputClass}
                      value={threshold}
                      onChange={(e) => setThreshold(e.target.value)}
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="bg-white dark:bg-slate-900 rounded-lg shadow-sm border border-gray-200 dark:border-slate-800">
              <CardHeader className="border-b border-gray-200 dark:border-slate-800 p-4">
                <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
                  <AlertTriangle className="h-5 w-5 text-amber-600" />
                  {t('sapma.records')}
                </CardTitle>
                <CardDescription className="text-gray-600 dark:text-slate-400">
                  {t('sapma.thresholdPassCount', { filtered: filtered.length, total: items.length })}
                </CardDescription>
              </CardHeader>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200 dark:bg-slate-900 dark:border-slate-800">
                      <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400 font-semibold">
                        {t('common.date')}
                      </th>
                      <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400 font-semibold">
                        {t('common.fx')}
                      </th>
                      <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400 font-semibold">
                        {t('common.type')}
                      </th>
                      <th className="px-4 py-3 text-right text-xs text-gray-600 dark:text-slate-400 font-semibold">
                        {t('common.previous')}
                      </th>
                      <th className="px-4 py-3 text-right text-xs text-gray-600 dark:text-slate-400 font-semibold">
                        {t('common.new')}
                      </th>
                      <th className="px-4 py-3 text-right text-xs text-gray-600 dark:text-slate-400 font-semibold">
                        {t('sapma.pct')}
                      </th>
                      <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400 font-semibold">
                        {t('sapma.severity')}
                      </th>
                      <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400 font-semibold">
                        {t('common.user')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-12 text-center text-gray-400 text-sm">
                          {t('sapma.noneMatching')}
                        </td>
                      </tr>
                    ) : (
                      filtered.map((r) => {
                        const pct = Number(r.deviationPct);
                        const Icon = pct >= 0 ? TrendingUp : TrendingDown;
                        const color = pct >= 0 ? 'text-emerald-600' : 'text-rose-600';
                        const sev = getSeverity(pct);
                        return (
                          <tr
                            key={r.id}
                            className="border-b border-gray-100 hover:bg-gray-50 cursor-pointer transition-colors dark:border-slate-800 dark:hover:bg-slate-800/40"
                          >
                            <td className="px-4 py-3 text-sm text-gray-700 dark:text-slate-300">
                              {formatDateTime(r.createdAt)}
                            </td>
                            <td className="px-4 py-3">
                              <Badge variant="outline" className="font-mono">
                                {r.currencyCode}
                              </Badge>
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                                  rateTypeVariant[r.rateType] ?? ''
                                }`}
                              >
                                {rateTypeLabel(r.rateType)}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-gray-600 dark:text-slate-400">
                              {Number(r.previousRate).toFixed(4)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-semibold text-gray-900 dark:text-slate-100">
                              {Number(r.newRate).toFixed(4)}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <span
                                className={`inline-flex items-center gap-1 font-mono font-medium ${color}`}
                              >
                                <Icon className="h-3 w-3" />
                                {pct.toFixed(2)}%
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                                  severityVariant[sev]
                                }`}
                              >
                                {severityLabel(sev)}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-sm text-gray-700 dark:text-slate-300">
                              {r.user?.fullName ?? '-'}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>

          {/* Trend chart */}
          <Card className="bg-white dark:bg-slate-900 rounded-lg shadow-sm border border-gray-200 dark:border-slate-800">
            <CardHeader className="border-b border-gray-200 dark:border-slate-800 p-4">
              <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
                <LineChartIcon className="h-5 w-5 text-violet-600" />
                {t('sapma.trend')}
              </CardTitle>
              <CardDescription className="text-gray-600 dark:text-slate-400">
                {t('sapma.dailyAvg')}
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4">
              <div className="h-72">
                {trendData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trendData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis dataKey="date" className="text-xs" />
                      <YAxis className="text-xs" />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'hsl(var(--popover))',
                          border: '1px solid hsl(var(--border))',
                          borderRadius: 8,
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="value"
                        stroke="#8b5cf6"
                        strokeWidth={2}
                        dot={{ fill: '#8b5cf6', r: 3 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="flex h-full items-center justify-center text-sm text-gray-400">
                    {t('sapma.noTrend')}
                  </p>
                )}
              </div>
              <div className="mt-4 rounded-lg border border-gray-200 bg-gray-50 p-3 text-sm dark:border-slate-800 dark:bg-slate-800/40">
                <div className="text-xs uppercase tracking-wide text-gray-600 dark:text-slate-400">
                  {t('sapma.average')}
                </div>
                <div className="mt-1 font-mono text-xl font-bold text-violet-600">
                  %{stats.avg.toFixed(2)}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
