import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Zap, Calculator, History, Save, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { StatCard } from '@/components/ui/stat-card';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { formatCurrency, formatDateTime } from '@/lib/format';
import { CurrencyCode } from '@doviz/shared';
import { useBranchId } from '@/hooks/use-branch-id';

interface RawRate {
  id: string;
  currencyCode: string;
  rawBuyRate: number;
  rawSellRate: number;
  note?: string | null;
  effectiveAt?: string | null;
  user?: { fullName: string } | null;
}

interface CurrencyDef {
  code: string;
  name: string;
  buySpread: number;
  sellSpread: number;
  decimalDigits: number;
}

const inputClass =
  'w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white';

export function RateRawFreePage() {
  const { t } = useTranslation();
  const branchId = useBranchId()!;
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const { data: currencies = [] } = useQuery({
    queryKey: ['currencies'],
    queryFn: () => api.get('/currencies').then((r) => r.data as CurrencyDef[]),
  });

  const { data: rawHistory = [] } = useQuery({
    queryKey: ['raw-free-history', branchId],
    queryFn: () =>
      api
        .get('/exchange-rates', { params: { branchId, rateType: 'RAW_FREE', pageSize: 10 } })
        .then((r) => r.data?.items ?? []),
  });

  const { register, handleSubmit, watch, reset, formState } = useForm<{
    currencyCode: string;
    rawBuyRate: number;
    rawSellRate: number;
    note?: string;
  }>({
    defaultValues: { currencyCode: CurrencyCode.USD, rawBuyRate: 0, rawSellRate: 0 },
  });

  const selectedCode = watch('currencyCode');
  const buy = Number(watch('rawBuyRate')) || 0;
  const sell = Number(watch('rawSellRate')) || 0;

  const selectedCurrency = useMemo(
    () => currencies.find((c) => c.code === selectedCode),
    [currencies, selectedCode],
  );

  const computedFree = useMemo(() => {
    if (!selectedCurrency || !buy || !sell) return null;
    return {
      freeBuy: buy * (1 - selectedCurrency.buySpread / 100),
      freeSell: sell * (1 + selectedCurrency.sellSpread / 100),
      spreadPct: sell && buy ? (((sell - buy) / buy) * 100) : 0,
    };
  }, [selectedCurrency, buy, sell]);

  const mutation = useMutation({
    mutationFn: (data: unknown) => api.post('/exchange-rates/raw-free', data).then((r) => r.data),
    onSuccess: () => {
      toast.success(t('common.success'));
      reset({ currencyCode: selectedCode, rawBuyRate: 0, rawSellRate: 0 });
      setError(null);
      queryClient.invalidateQueries({ queryKey: ['raw-free-history', branchId] });
      queryClient.invalidateQueries({ queryKey: ['current-rates', branchId] });
    },
    onError: (err: { response?: { data?: { message?: string } } }) =>
      setError(err.response?.data?.message ?? t('common.error')),
  });

  return (
    <div className="-mx-3 -my-3 min-h-[calc(100dvh-3.5rem)] bg-gray-50 dark:bg-slate-950 sm:-mx-4 sm:-my-4 lg:-mx-6 lg:-my-6">
      <div className="border-b bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="px-3 py-3 sm:px-6 sm:py-4">
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-gray-900 dark:text-slate-50">
            <Zap className="h-6 w-6 text-blue-600" />
            {t('rate.rawFree')}
          </h1>
          <p className="mt-1 text-sm text-gray-600 dark:text-slate-400">
            {t('rate.rawFreeSubtitle')}
          </p>
        </div>
      </div>

      <div className="space-y-4 p-3 sm:space-y-6 sm:p-4 lg:p-6">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* Form */}
          <Card className="bg-white dark:bg-slate-900 rounded-lg shadow-sm border border-gray-200 dark:border-slate-800">
            <CardHeader className="border-b border-gray-200 dark:border-slate-800 p-4">
              <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
                <Save className="h-5 w-5 text-blue-600" />
                {t('rate.rawInput')}
              </CardTitle>
              <CardDescription className="text-gray-600 dark:text-slate-400">
                {t('rate.spreadAutoHint')}
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4">
              <form
                onSubmit={handleSubmit((data) => mutation.mutate({ branchId, ...data }))}
                className="space-y-4"
              >
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="space-y-2 md:col-span-2">
                    <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.fx')}</Label>
                    <select {...register('currencyCode')} className={inputClass}>
                      {currencies.map((c) => (
                        <option key={c.code} value={c.code}>
                          {t('rate.spreadOption', {
                            code: c.code,
                            spread: t('rate.spread'),
                            buy: c.buySpread,
                            sell: c.sellSpread,
                          })}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-xs text-gray-600 dark:text-slate-400">{t('rate.rawBuyRate')}</Label>
                    <Input
                      type="number"
                      step="any"
                      placeholder="0.0000"
                      className={`${inputClass} font-mono text-lg`}
                      {...register('rawBuyRate', { valueAsNumber: true })}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label className="text-xs text-gray-600 dark:text-slate-400">{t('rate.rawSellRate')}</Label>
                    <Input
                      type="number"
                      step="any"
                      placeholder="0.0000"
                      className={`${inputClass} font-mono text-lg`}
                      {...register('rawSellRate', { valueAsNumber: true })}
                    />
                  </div>

                  <div className="space-y-2 md:col-span-2">
                    <Label className="text-xs text-gray-600 dark:text-slate-400">{t('rate.noteOptional')}</Label>
                    <Input
                      className={inputClass}
                      {...register('note')}
                      placeholder={t('rate.sourceNotePlaceholder')}
                    />
                  </div>
                </div>

                {error && (
                  <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-300">
                    <AlertCircle className="h-4 w-4 flex-shrink-0" />
                    {error}
                  </div>
                )}

                <Button
                  className="w-full bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                  type="submit"
                  disabled={mutation.isPending || !formState.isDirty}
                >
                  <Save className="mr-2 h-4 w-4" />
                  {mutation.isPending ? t('common.saving') : t('common.save')}
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Live Preview / Calculator */}
          <Card className="bg-white dark:bg-slate-900 rounded-lg shadow-sm border border-gray-200 dark:border-slate-800">
            <CardHeader className="border-b border-gray-200 dark:border-slate-800 p-4">
              <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
                <Calculator className="h-5 w-5 text-violet-600" />
                {t('rate.liveCalculator')}
              </CardTitle>
              <CardDescription className="text-gray-600 dark:text-slate-400">
                {t('rate.spreadPreview')}
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 space-y-4">
              {computedFree && selectedCurrency ? (
                <>
                  <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                    <div className="text-xs uppercase tracking-wide text-gray-600 dark:text-slate-400">
                      {t('rate.spread')}
                    </div>
                    <div className="mt-2 flex items-center justify-between text-sm">
                      <span className="text-gray-600 dark:text-slate-400">{t('rate.buy')}</span>
                      <span className="font-mono font-medium text-rose-600">
                        -%{selectedCurrency.buySpread}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-gray-600 dark:text-slate-400">{t('rate.sell')}</span>
                      <span className="font-mono font-medium text-emerald-600">
                        +%{selectedCurrency.sellSpread}
                      </span>
                    </div>
                  </div>

                  <Separator />

                  <div className="space-y-3">
                    <div>
                      <div className="text-xs uppercase tracking-wide text-gray-600 dark:text-slate-400">
                        {t('rate.freeBuy')}
                      </div>
                      <div className="font-mono text-2xl font-bold text-emerald-600">
                        {computedFree.freeBuy.toFixed(selectedCurrency.decimalDigits)}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs uppercase tracking-wide text-gray-600 dark:text-slate-400">
                        {t('rate.freeSell')}
                      </div>
                      <div className="font-mono text-2xl font-bold text-rose-600">
                        {computedFree.freeSell.toFixed(selectedCurrency.decimalDigits)}
                      </div>
                    </div>
                    <div className="rounded-md bg-gray-100 p-2 text-xs dark:bg-slate-800">
                      <div className="text-gray-600 dark:text-slate-400">{t('rate.totalSpread')}</div>
                      <div className="font-mono font-medium text-gray-900 dark:text-slate-100">
                        %{computedFree.spreadPct.toFixed(2)}
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex flex-col items-center justify-center gap-2 py-12 text-center text-sm text-gray-400">
                  <Calculator className="h-8 w-8" />
                  {t('rate.previewWhenEntered')}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <StatCard
            title={t('rate.todayRawInput')}
            value={String(rawHistory.length)}
            icon={<Zap className="h-5 w-5" />}
            tone="blue"
            sublabel={t('rate.last10')}
          />
          <StatCard
            title={t('rate.activeFxCount')}
            value={String(currencies.length)}
            icon={<History className="h-5 w-5" />}
            tone="emerald"
            sublabel={t('rate.allDefinedFx')}
          />
          <StatCard
            title={t('rate.avgSpread')}
            value={`%${(
              currencies.reduce((acc, c) => acc + (c.buySpread + c.sellSpread) / 2, 0) /
                (currencies.length || 1)
            ).toFixed(2)}`}
            icon={<Calculator className="h-5 w-5" />}
            tone="violet"
            sublabel={t('rate.avgAllFx')}
          />
        </div>

        {/* Last 10 Raw Rates */}
        <Card className="bg-white dark:bg-slate-900 rounded-lg shadow-sm border border-gray-200 dark:border-slate-800">
          <CardHeader className="border-b border-gray-200 dark:border-slate-800 p-4">
            <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
              <History className="h-5 w-5 text-blue-600" />
              {t('rate.last10RawTable')}
            </CardTitle>
            <CardDescription className="text-gray-600 dark:text-slate-400">
              {t('rate.lastRawRecords')}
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
                  <th className="px-4 py-3 text-right text-xs text-gray-600 dark:text-slate-400 font-semibold">
                    {t('rate.rawBuy')}
                  </th>
                  <th className="px-4 py-3 text-right text-xs text-gray-600 dark:text-slate-400 font-semibold">
                    {t('rate.rawSell')}
                  </th>
                  <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400 font-semibold">
                    {t('common.user')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rawHistory.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-12 text-center text-gray-400 text-sm">
                      {t('rate.noRawInputYet')}
                    </td>
                  </tr>
                ) : (
                  (rawHistory as RawRate[]).map((r) => (
                    <tr
                      key={r.id}
                      className="border-b border-gray-100 hover:bg-gray-50 cursor-pointer transition-colors dark:border-slate-800 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-4 py-3 text-sm text-gray-700 dark:text-slate-300">
                        {r.effectiveAt ? formatDateTime(r.effectiveAt) : '-'}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="outline" className="font-mono">
                          {r.currencyCode}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-gray-900 dark:text-slate-100">
                        {formatCurrency(Number(r.rawBuyRate), CurrencyCode.IQD, 'tr')}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-gray-900 dark:text-slate-100">
                        {formatCurrency(Number(r.rawSellRate), CurrencyCode.IQD, 'tr')}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-700 dark:text-slate-300">
                        {r.user?.fullName ?? '-'}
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
  );
}
