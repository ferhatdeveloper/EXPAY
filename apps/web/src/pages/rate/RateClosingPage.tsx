import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { BookOpen, Calendar, Calculator, Save, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { StatCard } from '@/components/ui/stat-card';
import { Badge } from '@/components/ui/badge';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { CURRENCY_META, CurrencyCode } from '@doviz/shared';
import { formatDateForBranch } from '@/lib/format';
import { useBranchId } from '@/hooks/use-branch-id';

interface ClosingRow {
  code: string;
  buyRate: number;
  sellRate: number;
  method?: 'AUTO' | 'MANUAL';
  updatedAt?: string;
  updatedBy?: string;
}

const inputClass =
  'w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white';

export function RateClosingPage() {
  const { t } = useTranslation();
  const branchId = useBranchId()!;
  const user = useAuthStore((s) => s.user);
  const country =
    (user as unknown as { branch?: { country?: string } })?.branch?.country === 'IQ' ? 'IQ' : 'TR';
  const queryClient = useQueryClient();
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));

  const { data: items = [], isLoading } = useQuery({
    queryKey: ['closing-rates', branchId, date],
    queryFn: () =>
      api.get('/exchange-rates/closing', { params: { branchId, date } }).then((r) => r.data),
  });

  const autoMutation = useMutation({
    mutationFn: () =>
      api.post('/exchange-rates/closing/auto', { branchId, date }).then((r) => r.data),
    onSuccess: () => {
      toast.success(t('rate.closingAutoSuccess'));
      queryClient.invalidateQueries({ queryKey: ['closing-rates', branchId, date] });
    },
    onError: () => toast.error(t('rate.autoCalcFailed')),
  });

  const arr = items as ClosingRow[];
  const stats = {
    total: arr.length,
    auto: arr.filter((r) => r.method === 'AUTO').length,
    manual: arr.filter((r) => r.method === 'MANUAL').length,
  };

  const decimalsFor = (code: string) => CURRENCY_META[code as CurrencyCode]?.decimalDigits ?? 4;

  return (
    <div className="-mx-3 -my-3 min-h-[calc(100dvh-3.5rem)] bg-gray-50 dark:bg-slate-950 sm:-mx-4 sm:-my-4 lg:-mx-6 lg:-my-6">
      <div className="border-b bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="px-3 py-3 sm:px-6 sm:py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-gray-900 dark:text-slate-50">
                <BookOpen className="h-6 w-6 text-blue-600" />
                {t('rate.closing')}
              </h1>
              <p className="mt-1 text-sm text-gray-600 dark:text-slate-400">
                {t('rate.closingSubtitle')}
              </p>
            </div>
            <Button
              onClick={() => autoMutation.mutate()}
              disabled={autoMutation.isPending}
              className="bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              {autoMutation.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Calculator className="mr-2 h-4 w-4" />
              )}
              {t('rate.autoCalc')}
            </Button>
          </div>
        </div>
      </div>

      <div className="space-y-4 p-3 sm:space-y-6 sm:p-4 lg:p-6">
        {/* Stats */}
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3 lg:gap-4">
          <StatCard
            title={t('rate.totalClosing')}
            value={String(stats.total)}
            icon={<BookOpen className="h-5 w-5" />}
            tone="violet"
            sublabel={t('rate.dated', { date })}
          />
          <StatCard
            title={t('rate.autoCalculated')}
            value={String(stats.auto)}
            icon={<Calculator className="h-5 w-5" />}
            tone="emerald"
            sublabel={t('rate.weightedAverage')}
            progress={stats.total > 0 ? (stats.auto / stats.total) * 100 : 0}
          />
          <StatCard
            title={t('rate.manuallyEntered')}
            value={String(stats.manual)}
            icon={<Save className="h-5 w-5" />}
            tone="amber"
            sublabel={t('rate.byAdmin')}
            progress={stats.total > 0 ? (stats.manual / stats.total) * 100 : 0}
          />
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Date Selection Form */}
          <Card className="bg-white dark:bg-slate-900 rounded-lg shadow-sm border border-gray-200 dark:border-slate-800">
            <CardHeader className="border-b border-gray-200 dark:border-slate-800 p-4">
              <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
                <Calendar className="h-5 w-5 text-blue-600" />
                {t('rate.dateSelection')}
              </CardTitle>
              <CardDescription className="text-gray-600 dark:text-slate-400">
                {t('rate.whichDayClosing')}
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 space-y-4">
              <div className="space-y-2">
                <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.date')}</Label>
                <Input
                  type="date"
                  className={inputClass}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </div>
              <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm dark:border-blue-900 dark:bg-blue-950">
                <div className="flex items-center gap-2 font-medium text-blue-700 dark:text-blue-300">
                  <Calculator className="h-4 w-4" />
                  {t('rate.autoCalcTitle')}
                </div>
                <p className="mt-1 text-xs text-blue-600 dark:text-blue-400">
                  {t('rate.autoCalcHint')}
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Closing rates table */}
          <Card className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-lg shadow-sm border border-gray-200 dark:border-slate-800">
            <CardHeader className="border-b border-gray-200 dark:border-slate-800 p-4">
              <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
                <BookOpen className="h-5 w-5 text-violet-600" />
                {t('rate.closingRates')}
              </CardTitle>
              <CardDescription className="text-gray-600 dark:text-slate-400">
                {isLoading ? t('common.loading') : t('rate.closingCount', { count: arr.length })}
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
                      {t('rate.buy')}
                    </th>
                    <th className="px-4 py-3 text-right text-xs text-gray-600 dark:text-slate-400 font-semibold">
                      {t('rate.sell')}
                    </th>
                    <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400 font-semibold">
                      {t('common.method')}
                    </th>
                    <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400 font-semibold">
                      {t('common.updatedAt')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {arr.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-12 text-center text-gray-400 text-sm">
                        {t('rate.noClosingForDate')}
                      </td>
                    </tr>
                  ) : (
                    arr.map((r) => (
                      <tr
                        key={r.code}
                        className="border-b border-gray-100 hover:bg-gray-50 cursor-pointer transition-colors dark:border-slate-800 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-gradient-to-br from-violet-500 to-violet-600 text-xs font-bold text-white">
                              {r.code.slice(0, 3)}
                            </div>
                            <span className="font-semibold text-gray-900 dark:text-slate-100">
                              {r.code}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-semibold text-emerald-600">
                          {r.buyRate.toFixed(decimalsFor(r.code))}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-semibold text-rose-600">
                          {r.sellRate.toFixed(decimalsFor(r.code))}
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            className={
                              r.method === 'AUTO'
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                                : r.method === 'MANUAL'
                                  ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                                  : 'bg-gray-100 text-gray-600 dark:bg-slate-800 dark:text-slate-400'
                            }
                          >
                            {r.method === 'AUTO'
                              ? t('rate.automatic')
                              : r.method === 'MANUAL'
                                ? t('rate.manual')
                                : t('common.undefined')}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-600 dark:text-slate-400">
                          {r.updatedAt ? formatDateForBranch(r.updatedAt, country) : '-'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
