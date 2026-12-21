import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { TrendingUp } from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { PageShell } from '@/components/ui/page-shell';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import { useReportBranch } from '@/hooks/use-report-branch';
import { ReportBranchSelect } from '@/components/shared/ReportBranchSelect';
import { currentNumberLocale } from '@/lib/format';

function fmt(n: number) {
  return Number(n ?? 0).toLocaleString(currentNumberLocale(), {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function FifoProfitPage() {
  const { t } = useTranslation();
  const { branchId, setBranchId } = useReportBranch(false);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const q = useQuery({
    queryKey: ['fifo-profit', branchId, startDate, endDate],
    enabled: Boolean(branchId),
    queryFn: () =>
      api
        .get('/reports/fifo-profit', {
          params: {
            branchId,
            startDate: startDate || undefined,
            endDate: endDate ? `${endDate}T23:59:59.999Z` : undefined,
          },
        })
        .then((r) => r.data),
  });

  return (
    <PageShell>
      <PageHeader icon={TrendingUp} title={t('fifo.title')} description={t('fifo.subtitle')} />
      <ReportBranchSelect value={branchId} onChange={setBranchId} />
      <div className="mb-4 grid gap-3 md:grid-cols-2">
        <div>
          <Label>{t('reports.from')}</Label>
          <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        </div>
        <div>
          <Label>{t('reports.to')}</Label>
          <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </div>
      </div>
      <Card>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left">
                <th className="p-3">{t('vezne.currency')}</th>
                <th className="p-3 text-right">{t('fifo.costOfSold')}</th>
                <th className="p-3 text-right">{t('fifo.realized')}</th>
                <th className="p-3 text-right">{t('fifo.remaining')}</th>
              </tr>
            </thead>
            <tbody>
              {(q.data ?? []).map((row: { currency: string; costOfSold: number; realizedProfit: number; remainingQty: number }) => (
                <tr key={row.currency} className="border-b">
                  <td className="p-3 font-mono">{row.currency}</td>
                  <td className="p-3 text-right font-mono">{fmt(row.costOfSold)}</td>
                  <td className="p-3 text-right font-mono">{fmt(row.realizedProfit)}</td>
                  <td className="p-3 text-right font-mono">{fmt(row.remainingQty)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </PageShell>
  );
}
