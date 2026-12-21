import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Wrench } from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { GoldJewelerNav } from '@/components/shared/GoldJewelerNav';
import { PageShell } from '@/components/ui/page-shell';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import { useBranchId } from '@/hooks/use-branch-id';
import { useQuoteCurrency } from '@/hooks/use-quote-currency';
import { currentNumberLocale } from '@/lib/format';
import { GOLD_PURITIES, SILVER_PURITIES, parseDecimal } from '@/lib/gold-counter';

type JobRow = {
  id: string;
  jobNo: string;
  jobKind: string;
  status: string;
  productName: string;
  barcode?: string | null;
  craftsmanName?: string | null;
  gramsIn: number | string;
  gramsOut?: number | string | null;
  fireGrams: number | string;
  laborAmount: number | string;
  currencyCode: string;
  customer?: { fullName?: string | null } | null;
};

function fmt(n: number, digits = 2) {
  return n.toLocaleString(currentNumberLocale(), {
    minimumFractionDigits: digits,
    maximumFractionDigits: 4,
  });
}

const NEXT: Record<string, string[]> = {
  RECEIVED: ['IN_PROGRESS', 'CANCELLED'],
  IN_PROGRESS: ['READY', 'CANCELLED'],
  READY: ['DELIVERED', 'CANCELLED'],
};

export function GoldWorkshopPage() {
  const { t } = useTranslation();
  const branchId = useBranchId() ?? '';
  const quoteCurrency = useQuoteCurrency();
  const qc = useQueryClient();
  const [jobKind, setJobKind] = useState<'REPAIR' | 'WORKSHOP'>('REPAIR');
  const [productName, setProductName] = useState('');
  const [barcode, setBarcode] = useState('');
  const [craftsmanName, setCraftsmanName] = useState('');
  const [metalCode, setMetalCode] = useState<'XAU' | 'XAG'>('XAU');
  const [purity, setPurity] = useState('0.916');
  const [gramsIn, setGramsIn] = useState('');
  const [laborAmount, setLaborAmount] = useState('0');
  const [dueDate, setDueDate] = useState('');
  const [note, setNote] = useState('');
  const [gramsOutDraft, setGramsOutDraft] = useState<Record<string, string>>({});

  const jobsQ = useQuery({
    queryKey: ['jeweler-jobs', branchId],
    enabled: Boolean(branchId),
    queryFn: () => api.get('/jeweler/jobs', { params: { branchId } }).then((r) => r.data as JobRow[]),
  });

  const purityOptions = metalCode === 'XAG' ? SILVER_PURITIES : GOLD_PURITIES;

  const create = useMutation({
    mutationFn: () =>
      api
        .post('/jeweler/jobs', {
          branchId,
          jobKind,
          productName,
          barcode: barcode || undefined,
          craftsmanName: craftsmanName || undefined,
          metalCode,
          purity: Number(purity),
          gramsIn: parseDecimal(gramsIn),
          laborAmount: parseDecimal(laborAmount) || 0,
          dueDate: dueDate || undefined,
          note: note || undefined,
        })
        .then((r) => r.data),
    onSuccess: () => {
      toast.success(t('gold.jobSaved'));
      setProductName('');
      setBarcode('');
      setGramsIn('');
      setNote('');
      qc.invalidateQueries({ queryKey: ['jeweler-jobs', branchId] });
    },
    onError: (e: { response?: { data?: { message?: string } } }) =>
      toast.error(e.response?.data?.message ?? t('common.error')),
  });

  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api
        .post(`/jeweler/jobs/${id}/status`, {
          branchId,
          status,
          gramsOut: gramsOutDraft[id] ? parseDecimal(gramsOutDraft[id]) : undefined,
        })
        .then((r) => r.data),
    onSuccess: () => {
      toast.success(t('gold.jobUpdated'));
      qc.invalidateQueries({ queryKey: ['jeweler-jobs', branchId] });
    },
    onError: (e: { response?: { data?: { message?: string } } }) =>
      toast.error(e.response?.data?.message ?? t('common.error')),
  });

  const openJobs = useMemo(
    () => (jobsQ.data ?? []).filter((row) => row.status !== 'DELIVERED' && row.status !== 'CANCELLED'),
    [jobsQ.data],
  );

  return (
    <PageShell>
      <PageHeader icon={Wrench} title={t('gold.workshopTitle')} description={t('gold.workshopSubtitle')} />
      <GoldJewelerNav current="/vezne/gold-workshop" />

      <Card>
        <CardHeader className="pb-3">
          <CardTitle>{t('gold.jobForm')}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <div className="grid grid-cols-2 gap-2 sm:col-span-2">
            <Button type="button" variant={jobKind === 'REPAIR' ? 'default' : 'outline'} onClick={() => setJobKind('REPAIR')}>
              {t('gold.jobRepair')}
            </Button>
            <Button
              type="button"
              variant={jobKind === 'WORKSHOP' ? 'default' : 'outline'}
              onClick={() => setJobKind('WORKSHOP')}
            >
              {t('gold.jobWorkshop')}
            </Button>
          </div>
          <div>
            <Label htmlFor="job-name">{t('gold.productName')}</Label>
            <Input id="job-name" value={productName} onChange={(e) => setProductName(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="job-barcode">{t('gold.barcode')}</Label>
            <Input id="job-barcode" value={barcode} onChange={(e) => setBarcode(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="job-craftsman">{t('gold.craftsman')}</Label>
            <Input id="job-craftsman" value={craftsmanName} onChange={(e) => setCraftsmanName(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="job-grams">{t('gold.gramsIn')}</Label>
            <Input id="job-grams" inputMode="decimal" value={gramsIn} onChange={(e) => setGramsIn(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant={metalCode === 'XAU' ? 'default' : 'outline'} onClick={() => setMetalCode('XAU')}>
              {t('gold.goldItem')}
            </Button>
            <Button type="button" variant={metalCode === 'XAG' ? 'default' : 'outline'} onClick={() => setMetalCode('XAG')}>
              {t('gold.silverItem')}
            </Button>
          </div>
          <div>
            <Label htmlFor="job-purity">{t('gold.ayar')}</Label>
            <select
              id="job-purity"
              className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
              value={purity}
              onChange={(e) => setPurity(e.target.value)}
            >
              {purityOptions.map((opt) => (
                <option key={opt.id} value={String(opt.purity)}>
                  {t(opt.labelKey)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor="job-labor">{t('gold.labor', { currency: quoteCurrency })}</Label>
            <Input id="job-labor" inputMode="decimal" value={laborAmount} onChange={(e) => setLaborAmount(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="job-due">{t('gold.dueDate')}</Label>
            <Input id="job-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="job-note">{t('gold.note')}</Label>
            <Input id="job-note" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <Button
              type="button"
              disabled={create.isPending || productName.trim().length < 2 || !(parseDecimal(gramsIn) > 0)}
              onClick={() => create.mutate()}
            >
              {t('gold.saveJob')}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle>
            {t('gold.openJobs')} · {openJobs.length}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {(jobsQ.data ?? []).length === 0 ? (
            <p className="text-sm text-gray-500">{t('gold.noJobs')}</p>
          ) : (
            (jobsQ.data ?? []).map((job) => (
              <div
                key={job.id}
                className="rounded-xl border border-gray-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold">
                      {job.jobNo} · {job.productName}
                    </p>
                    <p className="text-[11px] text-gray-500">
                      {job.jobKind === 'WORKSHOP' ? t('gold.jobWorkshop') : t('gold.jobRepair')} ·{' '}
                      {t(`gold.jobStatus.${job.status}`)} · {fmt(Number(job.gramsIn), 4)} g
                      {job.gramsOut != null ? ` → ${fmt(Number(job.gramsOut), 4)} g` : ''}
                    </p>
                  </div>
                  <p className="font-mono text-sm">
                    {fmt(Number(job.laborAmount), quoteCurrency === 'TRY' ? 2 : 0)} {job.currencyCode}
                  </p>
                </div>
                {NEXT[job.status] ? (
                  <div className="mt-2 flex flex-wrap items-end gap-2">
                    <div className="min-w-[7rem] flex-1">
                      <Label htmlFor={`out-${job.id}`}>{t('gold.gramsOut')}</Label>
                      <Input
                        id={`out-${job.id}`}
                        inputMode="decimal"
                        value={gramsOutDraft[job.id] ?? ''}
                        onChange={(e) => setGramsOutDraft((prev) => ({ ...prev, [job.id]: e.target.value }))}
                      />
                    </div>
                    {NEXT[job.status].map((status) => (
                      <Button
                        key={status}
                        type="button"
                        size="sm"
                        variant={status === 'CANCELLED' ? 'outline' : 'default'}
                        disabled={updateStatus.isPending}
                        onClick={() => updateStatus.mutate({ id: job.id, status })}
                      >
                        {t(`gold.jobStatus.${status}`)}
                      </Button>
                    ))}
                  </div>
                ) : null}
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </PageShell>
  );
}
