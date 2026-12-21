import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { FileBarChart } from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { GoldJewelerNav } from '@/components/shared/GoldJewelerNav';
import { PageShell } from '@/components/ui/page-shell';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import { useBranchId } from '@/hooks/use-branch-id';
import { useQuoteCurrency } from '@/hooks/use-quote-currency';
import { currentNumberLocale } from '@/lib/format';

type Report = {
  stockFineGrams: number;
  stockGrams: number;
  openJobs: number;
  deals: {
    count: number;
    BUY: number;
    SELL: number;
    SCRAP: number;
    gramsBuy: number;
    gramsSell: number;
    gramsScrap: number;
  };
  lastCount: { countNo: string; status: string; diffLines: number } | null;
  stock: Array<{
    id: string;
    name: string;
    barcode?: string | null;
    modelCode?: string | null;
    milyem: number;
    stockQty: number;
    stockGrams: number;
    fineGrams: number;
    piece: boolean;
  }>;
};

function fmt(n: number, digits = 2) {
  return n.toLocaleString(currentNumberLocale(), {
    minimumFractionDigits: digits,
    maximumFractionDigits: 4,
  });
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

export function GoldReportsPage() {
  const { t } = useTranslation();
  const branchId = useBranchId() ?? '';
  const quoteCurrency = useQuoteCurrency();
  const [from, setFrom] = useState(today());
  const [to, setTo] = useState(today());
  const digits = quoteCurrency === 'TRY' ? 2 : 0;

  const reportQ = useQuery({
    queryKey: ['jeweler-reports', branchId, from, to],
    enabled: Boolean(branchId),
    queryFn: () =>
      api.get('/jeweler/reports', { params: { branchId, from, to } }).then((r) => r.data as Report),
  });

  const data = reportQ.data;

  return (
    <PageShell>
      <PageHeader icon={FileBarChart} title={t('gold.reportsTitle')} description={t('gold.reportsSubtitle')} />
      <GoldJewelerNav current="/vezne/gold-reports" />

      <div className="grid grid-cols-2 gap-2">
        <div>
          <Label htmlFor="rep-from">{t('gold.dateFrom')}</Label>
          <Input id="rep-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="rep-to">{t('gold.dateTo')}</Label>
          <Input id="rep-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-3">
            <p className="text-xs text-gray-500">{t('gold.stockHas')}</p>
            <p className="font-mono text-base font-semibold">{fmt(data?.stockFineGrams ?? 0, 4)} g</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3">
            <p className="text-xs text-gray-500">{t('gold.sellGold')}</p>
            <p className="font-mono text-base font-semibold">
              {fmt(data?.deals.SELL ?? 0, digits)} {quoteCurrency}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3">
            <p className="text-xs text-gray-500">{t('gold.buyGold')}</p>
            <p className="font-mono text-base font-semibold">
              {fmt((data?.deals.BUY ?? 0) + (data?.deals.SCRAP ?? 0), digits)} {quoteCurrency}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3">
            <p className="text-xs text-gray-500">{t('gold.openJobs')}</p>
            <p className="font-mono text-base font-semibold">{data?.openJobs ?? 0}</p>
          </CardContent>
        </Card>
      </div>

      {data?.lastCount ? (
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {t('gold.lastCount')}: {data.lastCount.countNo} · {data.lastCount.diffLines} {t('gold.countDiffLabel')}
        </p>
      ) : null}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle>{t('gold.stockHasList')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {(data?.stock ?? []).length === 0 ? (
            <p className="text-sm text-gray-500">{t('gold.noCatalog')}</p>
          ) : (
            data!.stock.map((row) => (
              <div
                key={row.id}
                className="flex items-start justify-between gap-2 rounded-lg border border-gray-200 px-2.5 py-2 dark:border-slate-700"
              >
                <div>
                  <p className="text-sm font-semibold">{row.name}</p>
                  <p className="text-[11px] text-gray-500">
                    {row.barcode || t('gold.noBarcode')}
                    {row.modelCode ? ` · ${row.modelCode}` : ''} · {t('gold.milyem')} {row.milyem}
                  </p>
                </div>
                <p className="text-end font-mono text-xs">
                  {row.piece ? `${fmt(row.stockQty, 0)} ${t('gold.quantity')}` : `${fmt(row.stockGrams, 4)} g`}
                  <span className="block text-gray-500">
                    {t('gold.fineGrams')} {fmt(row.fineGrams, 4)}
                  </span>
                </p>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </PageShell>
  );
}
