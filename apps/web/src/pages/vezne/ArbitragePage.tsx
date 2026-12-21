import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ArrowLeftRight } from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { PageShell } from '@/components/ui/page-shell';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import { useBranchId } from '@/hooks/use-branch-id';
import { IdCameraScanner } from '@/components/shared/IdCameraScanner';
import { currentNumberLocale } from '@/lib/format';

const FX = ['USD', 'EUR', 'GBP', 'CHF', 'SAR', 'AED'];

function fmt(n: number) {
  return n.toLocaleString(currentNumberLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 4 });
}

export function ArbitragePage() {
  const { t } = useTranslation();
  const branchId = useBranchId() ?? '';
  const qc = useQueryClient();
  const [fromCurrency, setFromCurrency] = useState('USD');
  const [toCurrency, setToCurrency] = useState('EUR');
  const [fromAmount, setFromAmount] = useState('100');
  const [customerName, setCustomerName] = useState('');
  const [idType, setIdType] = useState('');
  const [idNumber, setIdNumber] = useState('');

  const quoteQ = useQuery({
    queryKey: ['arbitrage-quote', branchId, fromCurrency, toCurrency, fromAmount],
    enabled: Boolean(branchId) && Number(fromAmount) > 0 && fromCurrency !== toCurrency,
    queryFn: () =>
      api
        .post('/arbitrage/quote', {
          branchId,
          fromCurrency,
          toCurrency,
          fromAmount: Number(fromAmount),
        })
        .then((r) => r.data),
  });

  const listQ = useQuery({
    queryKey: ['arbitrage-list', branchId],
    enabled: Boolean(branchId),
    queryFn: () => api.get('/arbitrage', { params: { branchId } }).then((r) => r.data),
  });

  const save = useMutation({
    mutationFn: () =>
      api.post('/arbitrage', {
        branchId,
        fromCurrency,
        toCurrency,
        fromAmount: Number(fromAmount),
        toAmount: quoteQ.data?.toAmount,
        customerName: customerName || undefined,
        idType: idType || undefined,
        idNumber: idNumber || undefined,
      }),
    onSuccess: () => {
      toast.success(t('arbitrage.saved'));
      qc.invalidateQueries({ queryKey: ['arbitrage-list', branchId] });
    },
    onError: (e: { response?: { data?: { message?: string } } }) =>
      toast.error(e.response?.data?.message ?? t('common.error')),
  });

  return (
    <PageShell>
      <PageHeader icon={ArrowLeftRight} title={t('arbitrage.title')} description={t('arbitrage.subtitle')} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t('arbitrage.form')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label>{t('arbitrage.fromCurrency')}</Label>
                <select className="w-full rounded-lg border px-3 py-2 text-sm" value={fromCurrency} onChange={(e) => setFromCurrency(e.target.value)}>
                  {FX.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <Label>{t('arbitrage.toCurrency')}</Label>
                <select className="w-full rounded-lg border px-3 py-2 text-sm" value={toCurrency} onChange={(e) => setToCurrency(e.target.value)}>
                  {FX.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <Label>{t('arbitrage.fromAmount')}</Label>
              <Input type="number" inputMode="decimal" value={fromAmount} onChange={(e) => setFromAmount(e.target.value)} />
            </div>
            {quoteQ.data && (
              <p className="text-sm text-gray-600">
                {t('arbitrage.quote', {
                  toAmount: fmt(Number(quoteQ.data.toAmount)),
                  toCurrency,
                  iqd: fmt(Number(quoteQ.data.iqdEquivalent)),
                })}
              </p>
            )}
            {quoteQ.error && (
              <p className="text-sm text-red-600">
                {(quoteQ.error as { response?: { data?: { message?: string } } }).response?.data?.message}
              </p>
            )}
            <div>
              <Label>{t('arbitrage.customer')}</Label>
              <Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
            </div>
            <IdCameraScanner
              onResult={(result) => {
                if (result.idType) setIdType(result.idType);
                if (result.idNumber) setIdNumber(result.idNumber);
                if (result.fullName) setCustomerName(result.fullName);
              }}
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label>{t('vezne.idType')}</Label>
                <Input value={idType} onChange={(e) => setIdType(e.target.value)} />
              </div>
              <div>
                <Label>{t('vezne.idNumber')}</Label>
                <Input value={idNumber} onChange={(e) => setIdNumber(e.target.value)} />
              </div>
            </div>
            <Button onClick={() => save.mutate()} disabled={save.isPending || fromCurrency === toCurrency}>
              {t('arbitrage.save')}
            </Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t('arbitrage.recent')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {(listQ.data ?? []).map((row: { id: string; dealNo: string; fromCurrency: string; toCurrency: string; fromAmount: number; toAmount: number }) => (
              <div key={row.id} className="flex justify-between border-b py-2">
                <span className="font-mono">{row.dealNo}</span>
                <span>
                  {fmt(Number(row.fromAmount))} {row.fromCurrency} → {fmt(Number(row.toAmount))} {row.toCurrency}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </PageShell>
  );
}
