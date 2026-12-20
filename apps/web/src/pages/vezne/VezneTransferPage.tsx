import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { ArrowLeftRight, Wallet, ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { currentNumberLocale } from '@/lib/format';
import { useBranchId } from '@/hooks/use-branch-id';

const inputClass =
  'w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white';

interface DrawerRow {
  id: string;
  code: string;
  name: string;
  currencyCode?: string;
  balance?: number;
  balances?: Record<string, number>;
}

interface CurrencyRow {
  code: string;
  name?: string;
  active?: boolean;
}

function formatAmount(value: number) {
  return value.toLocaleString(currentNumberLocale(), {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function VezneTransferPage() {
  const { t } = useTranslation();
  const branchId = useBranchId()!;
  const { register, handleSubmit, reset, watch, setValue } = useForm<any>({
    defaultValues: { currencyCode: 'USD', amount: 0, fromDrawerId: '', toDrawerId: '' },
  });
  const [error, setError] = useState<string | null>(null);

  const { data: drawers = [] } = useQuery({
    queryKey: ['cash-drawers', branchId],
    queryFn: () =>
      api.get('/vezne/cash-drawers', { params: { branchId } }).then((r) => r.data as DrawerRow[]).catch(() => []),
  });

  const { data: currencies = [] } = useQuery({
    queryKey: ['currencies-active'],
    queryFn: () =>
      api
        .get('/currencies', { params: { active: true } })
        .then((r) => (Array.isArray(r.data) ? r.data : r.data?.items ?? []) as CurrencyRow[])
        .catch(() => []),
  });

  const mutation = useMutation({
    mutationFn: (d: any) => api.post('/vezne/transfers', d),
    onSuccess: () => {
      toast.success(t('common.success'));
      reset({ currencyCode: 'USD', amount: 0, fromDrawerId: '', toDrawerId: '' });
      setError(null);
    },
    onError: (e: any) => setError(e.response?.data?.message ?? t('common.error')),
  });

  const selectedCurrency = watch('currencyCode') || 'USD';
  const fromDrawerId = watch('fromDrawerId');

  const currencyOptions = useMemo(() => {
    const codes = currencies.filter((item) => item.active !== false).map((item) => item.code);
    const fallback = ['IQD', 'USD', 'EUR'];
    return Array.from(new Set([...(codes.length ? codes : fallback), selectedCurrency]));
  }, [currencies, selectedCurrency]);

  const balanceOf = (drawer: DrawerRow, currencyCode: string) => {
    if (drawer.balances && currencyCode in drawer.balances) {
      return drawer.currencyCode === currencyCode ? Number(drawer.balances[currencyCode] ?? 0) : 0;
    }
    return drawer.currencyCode === currencyCode ? Number(drawer.balance ?? 0) : 0;
  };

  const sourceBalance = drawers.find((drawer) => drawer.id === fromDrawerId);

  return (
    <div className="-mx-3 -my-3 min-h-[calc(100dvh-3.5rem)] bg-gray-50 dark:bg-slate-950 sm:-mx-4 sm:-my-4 lg:-mx-6 lg:-my-6">
      <div className="border-b bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="px-3 py-3 sm:px-6 sm:py-4">
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-gray-900 dark:text-slate-50">
            <ArrowLeftRight className="h-6 w-6 text-blue-600" />
            {t('vezne.transfer')}
          </h1>
          <p className="mt-1 text-sm text-gray-600 dark:text-slate-400">
            {t('vezne.transferSubtitle')}
          </p>
        </div>
      </div>

      <div className="space-y-4 p-3 sm:space-y-6 sm:p-4 lg:p-6">
        <div className="grid gap-6 md:grid-cols-2">
          <Card className="bg-white dark:bg-slate-900 rounded-lg shadow-sm border border-gray-200 dark:border-slate-800">
            <CardHeader className="border-b border-gray-200 dark:border-slate-800 p-4">
              <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
                <ArrowLeftRight className="h-5 w-5 text-blue-600" />
                {t('vezne.transferForm')}
              </CardTitle>
              <CardDescription className="text-gray-600 dark:text-slate-400">
                {t('vezne.selectSourceTarget')}
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4">
              <form
                className="space-y-4"
                onSubmit={handleSubmit((d) =>
                  mutation.mutate({
                    branchId,
                    fromCashDrawerId: d.fromDrawerId,
                    toCashDrawerId: d.toDrawerId,
                    currencyCode: d.currencyCode,
                    amount: d.amount,
                    description: d.description,
                  }),
                )}
              >
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.currency')}</Label>
                    <select
                      className={inputClass}
                      value={selectedCurrency}
                      onChange={(event) => setValue('currencyCode', event.target.value)}
                    >
                      {currencyOptions.map((code) => (
                        <option key={code} value={code}>
                          {code}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.amount')}</Label>
                    <Input
                      type="number"
                      step="any"
                      className={`${inputClass} font-mono`}
                      {...register('amount', { valueAsNumber: true })}
                    />
                  </div>
                  {[
                    ['fromDrawerId', t('vezne.sourceDrawer')],
                    ['toDrawerId', t('vezne.targetDrawer')],
                  ].map(([name, label]) => (
                    <div className="space-y-2" key={name}>
                      <Label className="text-xs text-gray-600 dark:text-slate-400">{label}</Label>
                      <select {...register(name, { required: true })} className={inputClass}>
                        <option value="">{t('common.select')}</option>
                        {drawers.map((drawer) => (
                          <option key={drawer.id} value={drawer.id}>
                            {drawer.name} — {formatAmount(balanceOf(drawer, selectedCurrency))} {selectedCurrency}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                  <div className="space-y-2 md:col-span-2">
                    <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.description')}</Label>
                    <Input className={inputClass} {...register('description')} />
                  </div>
                </div>
                {sourceBalance ? (
                  <p className="text-sm text-gray-700 dark:text-slate-300">
                    {t('common.balance')}: {formatAmount(balanceOf(sourceBalance, selectedCurrency))} {selectedCurrency}
                  </p>
                ) : null}
                {error && <p className="text-sm text-rose-600">{error}</p>}
                <Button
                  className="w-full bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                  disabled={mutation.isPending}
                >
                  <ArrowLeftRight className="mr-2 h-4 w-4" />
                  {t('vezne.saveTransfer')}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="bg-white dark:bg-slate-900 rounded-lg shadow-sm border border-gray-200 dark:border-slate-800">
            <CardHeader className="border-b border-gray-200 dark:border-slate-800 p-4">
              <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
                <Wallet className="h-5 w-5 text-blue-600" />
                {t('vezne.drawerBalances')}
              </CardTitle>
              <CardDescription className="text-gray-600 dark:text-slate-400">
                {t('vezne.drawerBalancesDesc', { currency: selectedCurrency })}
              </CardDescription>
              <div className="pt-3">
                <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.currency')}</Label>
                <select
                  className={`${inputClass} mt-1`}
                  value={selectedCurrency}
                  onChange={(event) => setValue('currencyCode', event.target.value)}
                >
                  {currencyOptions.map((code) => (
                    <option key={code} value={code}>
                      {code} — {formatAmount(Number(drawers.find((drawer) => drawer.currencyCode === code)?.balances?.[code] ?? drawers.find((drawer) => drawer.currencyCode === code)?.balance ?? 0))}
                    </option>
                  ))}
                </select>
              </div>
            </CardHeader>
            <CardContent className="p-4 space-y-3">
              {drawers.length === 0 ? (
                <p className="text-gray-400 text-sm py-8 text-center">{t('vezne.noDrawers')}</p>
              ) : (
                drawers.map((drawer) => {
                  const amount = balanceOf(drawer, selectedCurrency);
                  return (
                    <div
                      key={drawer.id}
                      className="flex items-center justify-between rounded-lg border border-gray-200 bg-gray-50 p-3 transition-colors hover:bg-white dark:border-slate-800 dark:bg-slate-800/40 dark:hover:bg-slate-800"
                    >
                      <div>
                        <p className="font-medium text-gray-900 dark:text-slate-100">{drawer.name}</p>
                        <p className="text-xs text-gray-600 dark:text-slate-400">{selectedCurrency}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="font-mono">
                          {formatAmount(amount)}
                        </Badge>
                        {amount >= 0 ? (
                          <ArrowUpRight className="h-4 w-4 text-emerald-600" />
                        ) : (
                          <ArrowDownRight className="h-4 w-4 text-rose-600" />
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
