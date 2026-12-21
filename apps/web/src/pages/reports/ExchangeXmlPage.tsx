import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { FileCode } from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { PageShell } from '@/components/ui/page-shell';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import { useReportBranch } from '@/hooks/use-report-branch';
import { ReportBranchSelect } from '@/components/shared/ReportBranchSelect';

export function ExchangeXmlPage() {
  const { t } = useTranslation();
  const { branchId, setBranchId } = useReportBranch(false);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [xml, setXml] = useState('');

  const download = async () => {
    try {
      const { data } = await api.get('/reports/exchange-xml', { params: { branchId, date } });
      setXml(data.xml);
      const blob = new Blob([data.xml], { type: 'application/xml' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = data.filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      toast.error((e as { response?: { data?: { message?: string } } }).response?.data?.message ?? t('common.error'));
    }
  };

  return (
    <PageShell>
      <PageHeader icon={FileCode} title={t('xml.title')} description={t('xml.subtitle')} />
      <ReportBranchSelect value={branchId} onChange={setBranchId} />
      <Card>
        <CardContent className="space-y-3 p-4">
          <div>
            <Label>{t('common.date')}</Label>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <Button onClick={download}>{t('xml.download')}</Button>
          {xml && <pre className="max-h-96 overflow-auto rounded bg-slate-950 p-3 text-xs text-slate-100">{xml}</pre>}
        </CardContent>
      </Card>
    </PageShell>
  );
}
