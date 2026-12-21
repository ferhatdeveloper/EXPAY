import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Inbox } from 'lucide-react';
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

function fmt(n: number) {
  return n.toLocaleString(currentNumberLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function IncomingRemittancePage() {
  const { t } = useTranslation();
  const branchId = useBranchId() ?? '';
  const qc = useQueryClient();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [correspondentId, setCorrespondentId] = useState('');
  const [currencyCode, setCurrencyCode] = useState('IQD');
  const [amount, setAmount] = useState('');
  const [beneficiaryName, setBeneficiaryName] = useState('');
  const [senderName, setSenderName] = useState('');
  const [idType, setIdType] = useState('');
  const [idNumber, setIdNumber] = useState('');
  const [pickup, setPickup] = useState<Record<string, string>>({});

  const corrQ = useQuery({
    queryKey: ['correspondents', branchId],
    enabled: Boolean(branchId),
    queryFn: () => api.get('/incoming-remittance/correspondents', { params: { branchId } }).then((r) => r.data),
  });
  const listQ = useQuery({
    queryKey: ['incoming-remittance', branchId],
    enabled: Boolean(branchId),
    queryFn: () => api.get('/incoming-remittance', { params: { branchId } }).then((r) => r.data),
  });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['correspondents', branchId] });
    qc.invalidateQueries({ queryKey: ['incoming-remittance', branchId] });
  };

  const addCorr = useMutation({
    mutationFn: () => api.post('/incoming-remittance/correspondents', { branchId, code, name }),
    onSuccess: () => {
      toast.success(t('incoming.correspondentSaved'));
      setCode('');
      setName('');
      refresh();
    },
    onError: (e: { response?: { data?: { message?: string } } }) =>
      toast.error(e.response?.data?.message ?? t('common.error')),
  });

  const receive = useMutation({
    mutationFn: () =>
      api.post('/incoming-remittance', {
        branchId,
        correspondentId,
        currencyCode,
        amount: Number(amount),
        beneficiaryName,
        senderName: senderName || undefined,
        idType: idType || undefined,
        idNumber: idNumber || undefined,
      }),
    onSuccess: (r) => {
      toast.success(t('incoming.received', { code: r.data.pickupCode }));
      refresh();
    },
    onError: (e: { response?: { data?: { message?: string } } }) =>
      toast.error(e.response?.data?.message ?? t('common.error')),
  });

  const cancel = useMutation({
    mutationFn: (id: string) => api.post(`/incoming-remittance/${id}/cancel`, { reason: 'ui' }),
    onSuccess: () => {
      toast.success(t('incoming.cancelled'));
      refresh();
    },
    onError: (e: { response?: { data?: { message?: string } } }) =>
      toast.error(e.response?.data?.message ?? t('common.error')),
  });

  const payout = useMutation({
    mutationFn: (id: string) =>
      api.post(`/incoming-remittance/${id}/payout`, {
        pickupCode: pickup[id] ?? '',
        idType: idType || undefined,
        idNumber: idNumber || undefined,
      }),
    onSuccess: () => {
      toast.success(t('incoming.paid'));
      refresh();
    },
    onError: (e: { response?: { data?: { message?: string } } }) =>
      toast.error(e.response?.data?.message ?? t('common.error')),
  });

  return (
    <PageShell>
      <PageHeader icon={Inbox} title={t('incoming.title')} description={t('incoming.subtitle')} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t('incoming.correspondent')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label>{t('incoming.code')}</Label>
                <Input value={code} onChange={(e) => setCode(e.target.value)} />
              </div>
              <div>
                <Label>{t('incoming.name')}</Label>
                <Input value={name} onChange={(e) => setName(e.target.value)} />
              </div>
            </div>
            <Button onClick={() => addCorr.mutate()}>{t('incoming.addCorrespondent')}</Button>
            <div className="space-y-1 text-sm">
              {(corrQ.data ?? []).map((c: { id: string; code: string; name: string; balances: Record<string, number> }) => (
                <div key={c.id} className="flex justify-between border-b py-1">
                  <span>
                    {c.code} · {c.name}
                  </span>
                  <span className="font-mono">
                    {Object.entries(c.balances ?? {})
                      .map(([ccy, bal]) => `${fmt(bal)} ${ccy}`)
                      .join(' · ') || '0'}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t('incoming.receive')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <Label>{t('incoming.correspondent')}</Label>
              <select
                className="w-full rounded-lg border px-3 py-2 text-sm"
                value={correspondentId}
                onChange={(e) => setCorrespondentId(e.target.value)}
              >
                <option value="">{t('common.select')}</option>
                {(corrQ.data ?? []).map((c: { id: string; name: string }) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label>{t('vezne.currency')}</Label>
                <select className="w-full rounded-lg border px-3 py-2 text-sm" value={currencyCode} onChange={(e) => setCurrencyCode(e.target.value)}>
                  {['IQD', 'USD', 'EUR'].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <Label>{t('incoming.amount')}</Label>
                <Input type="number" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
              </div>
            </div>
            <div>
              <Label>{t('incoming.beneficiary')}</Label>
              <Input value={beneficiaryName} onChange={(e) => setBeneficiaryName(e.target.value)} />
            </div>
            <div>
              <Label>{t('incoming.sender')}</Label>
              <Input value={senderName} onChange={(e) => setSenderName(e.target.value)} />
            </div>
            <IdCameraScanner
              onResult={(result) => {
                if (result.idType) setIdType(result.idType);
                if (result.idNumber) setIdNumber(result.idNumber);
                if (result.fullName) setBeneficiaryName(result.fullName);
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
            <Button onClick={() => receive.mutate()}>{t('incoming.save')}</Button>
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>{t('incoming.list')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {(listQ.data ?? []).map((row: { id: string; remittanceNo: string; status: string; amount: number; currencyCode: string; beneficiaryName: string; pickupCode: string }) => (
            <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 border-b py-2">
              <span>
                {row.remittanceNo} · {row.beneficiaryName} · {fmt(Number(row.amount))} {row.currencyCode} · {row.status}
              </span>
              {row.status === 'RECEIVED' && (
                <div className="flex gap-2">
                  <Input
                    className="w-28"
                    placeholder={t('incoming.pickup')}
                    value={pickup[row.id] ?? ''}
                    onChange={(e) => setPickup((p) => ({ ...p, [row.id]: e.target.value }))}
                  />
                  <Button size="sm" onClick={() => payout.mutate(row.id)}>
                    {t('incoming.payout')}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => cancel.mutate(row.id)}>
                    {t('incoming.cancel')}
                  </Button>
                </div>
              )}
            </div>
          ))}
        </CardContent>
      </Card>
    </PageShell>
  );
}
