import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Coins, ClipboardCheck, Calculator, AlertCircle } from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { CurrencyCode } from '@doviz/shared';
import {  currentNumberLocale  } from '@/lib/format';
import { useBranchId } from '@/hooks/use-branch-id';

const inputClass =
  'w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white';

export function VezneBanknoteCountPage() {
  const { t } = useTranslation();
  const branchId = useBranchId()!;
  const [denoms, setDenoms] = useState(
    [200, 100, 50, 20, 10, 5, 1].map((denom) => ({ denom, count: 0 })),
  );
  const [expected, setExpected] = useState<number>(0);

  const { data: drawers = [] } = useQuery({
    queryKey: ['cash-drawers', branchId],
    queryFn: () =>
      api.get('/vezne/cash-drawers', { params: { branchId } }).then((r) => r.data).catch(() => []),
  });

  const { register, handleSubmit, watch } = useForm<any>({
    defaultValues: { currencyCode: CurrencyCode.USD },
  });

  const mutation = useMutation({
    mutationFn: (d: any) => api.post('/vezne/banknote-count', d),
    onSuccess: () => toast.success(t('common.success')),
    onError: () => toast.error(t('common.error')),
  });

  const total = denoms.reduce((s, d) => s + d.denom * d.count, 0);
  const diff = total - expected;
  const currency = watch('currencyCode');

  return (
    <div className="-mx-3 -my-3 min-h-[calc(100dvh-3.5rem)] bg-gray-50 dark:bg-slate-950 sm:-mx-4 sm:-my-4 lg:-mx-6 lg:-my-6">
      <div className="border-b bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="px-3 py-3 sm:px-6 sm:py-4">
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-gray-900 dark:text-slate-50">
            <Coins className="h-6 w-6 text-blue-600" />
            {t('vezne.banknoteCount')}
          </h1>
          <p className="mt-1 text-sm text-gray-600 dark:text-slate-400">
            {t('vezne.banknoteCountSubtitle')}
          </p>
        </div>
      </div>

      <div className="space-y-4 p-3 sm:space-y-6 sm:p-4 lg:p-6">
        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          {/* Sol: Sayım Formu */}
          <Card className="bg-white dark:bg-slate-900 rounded-lg shadow-sm border border-gray-200 dark:border-slate-800">
            <CardHeader className="border-b border-gray-200 dark:border-slate-800 p-4">
              <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
                <ClipboardCheck className="h-5 w-5 text-blue-600" />
                {t('vezne.countForm')}
              </CardTitle>
              <CardDescription className="text-gray-600 dark:text-slate-400">
                {t('vezne.countFormDesc')}
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4">
              <form
                className="space-y-5"
                onSubmit={handleSubmit((d) =>
                  mutation.mutate({
                    cashDrawerId: d.cashDrawerId,
                    currencyCode: d.currencyCode,
                    denominations: denoms
                      .filter((x) => x.count > 0)
                      .map((x) => ({ denomValue: x.denom, count: x.count })),
                    note: d.note,
                  }),
                )}
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-2 sm:col-span-2">
                    <Label className="text-xs text-gray-600 dark:text-slate-400">{t('vezne.vezne')}</Label>
                    <select
                      {...register('cashDrawerId')}
                      className={inputClass}
                    >
                      <option value="">{t('common.select')}</option>
                      {drawers.map((d: any) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.currency')}</Label>
<select {...register('currencyCode')} className={inputClass}>
          {[CurrencyCode.USD, CurrencyCode.EUR, CurrencyCode.IQD].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
                  </div>
                  <div className="space-y-2 md:col-span-2">
                    <Label className="text-xs text-gray-600 dark:text-slate-400">
                      {t('vezne.expectedAmountSystem')}
                    </Label>
                    <Input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      className={`${inputClass} font-mono`}
                      value={expected}
                      onChange={(e) => setExpected(Number(e.target.value) || 0)}
                    />
                  </div>
                </div>

                <div>
                  <Label className="mb-3 block text-xs text-gray-600 dark:text-slate-400">
                    {t('vezne.denominationCounts')}
                  </Label>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {denoms.map((d, i) => (
                      <div
                        className="rounded-lg border border-gray-200 bg-gray-50 p-3 transition-colors hover:bg-white dark:border-slate-800 dark:bg-slate-800/40 dark:hover:bg-slate-800"
                        key={d.denom}
                      >
                        <span className="text-xs text-gray-600 dark:text-slate-400">
                          {d.denom} {currency}
                        </span>
                        <Input
                          className={`mt-1 ${inputClass} font-mono`}
                          type="number"
                          inputMode="numeric"
                          min="0"
                          value={d.count}
                          onChange={(e) =>
                            setDenoms((p) =>
                              p.map((x, j) =>
                                j === i ? { ...x, count: Number(e.target.value) || 0 } : x,
                              ),
                            )
                          }
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs text-gray-600 dark:text-slate-400">{t('vezne.note')}</Label>
                  <Input className={inputClass} {...register('note')} />
                </div>

                <Button
                  className="w-full bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                  disabled={mutation.isPending || !watch('cashDrawerId')}
                >
                  <ClipboardCheck className="mr-2 h-4 w-4" />
                  {t('vezne.saveCount')}
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Sağ: Fark Hesabı */}
          <Card className="bg-white dark:bg-slate-900 rounded-lg shadow-sm border border-gray-200 dark:border-slate-800">
            <CardHeader className="border-b border-gray-200 dark:border-slate-800 p-4">
              <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
                <Calculator className="h-5 w-5 text-blue-600" />
                {t('vezne.differenceCalc')}
              </CardTitle>
              <CardDescription className="text-gray-600 dark:text-slate-400">
                {t('vezne.differenceCalcDesc')}
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 space-y-5">
              <div>
                <p className="text-xs uppercase tracking-wide text-gray-600 dark:text-slate-400">
                  {t('vezne.actualTotal')}
                </p>
                <p className="mt-1 text-3xl font-bold text-emerald-600">
                  {total.toLocaleString(currentNumberLocale(), { minimumFractionDigits: 2 })} {currency}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                  <span className="text-xs text-gray-600 dark:text-slate-400">{t('vezne.expected')}</span>
                  <p className="mt-1 font-mono font-semibold text-gray-900 dark:text-slate-100">
                    {expected.toLocaleString(currentNumberLocale(), { minimumFractionDigits: 2 })}
                  </p>
                </div>
                <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                  <span className="text-xs text-gray-600 dark:text-slate-400">{t('vezne.actual')}</span>
                  <p className="mt-1 font-mono font-semibold text-gray-900 dark:text-slate-100">
                    {total.toLocaleString(currentNumberLocale(), { minimumFractionDigits: 2 })}
                  </p>
                </div>
              </div>

              <div
                className={`rounded-lg border p-4 ${
                  diff === 0
                    ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-900/40 dark:bg-emerald-950/20'
                    : diff > 0
                      ? 'border-blue-200 bg-blue-50 dark:border-blue-900/40 dark:bg-blue-950/20'
                      : 'border-rose-200 bg-rose-50 dark:border-rose-900/40 dark:bg-rose-950/20'
                }`}
              >
                <div className="flex items-center gap-2 text-sm text-gray-700 dark:text-slate-300">
                  <AlertCircle className="h-4 w-4" />
                  <span>{t('vezne.difference')}</span>
                </div>
                <p
                  className={`mt-1 text-2xl font-bold ${
                    diff === 0
                      ? 'text-emerald-600'
                      : diff > 0
                        ? 'text-blue-600'
                        : 'text-rose-600'
                  }`}
                >
                  {diff > 0 ? '+' : ''}
                  {diff.toLocaleString(currentNumberLocale(), { minimumFractionDigits: 2 })} {currency}
                </p>
                {diff !== 0 && (
                  <Badge
                    className={
                      diff > 0
                        ? 'mt-2 bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
                        : 'mt-2 bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
                    }
                  >
                    {diff > 0 ? t('vezne.surplus') : t('vezne.shortage')}
                  </Badge>
                )}
              </div>

              <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 dark:border-amber-900/40 dark:bg-amber-950/20">
                <p className="text-sm font-medium text-amber-700 dark:text-amber-300">
                  {t('vezne.adjustmentPreview')}
                </p>
                <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">
                  {t('vezne.countConfirmPrefix')}{' '}
                  <strong>{Math.abs(diff).toFixed(2)} {currency}</strong>{' '}
                  {t('vezne.countConfirmSuffix')}
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
