import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import {
  FileText,
  Filter,
  Download,
  Printer,
  FileSpreadsheet,
  ArrowDownRight,
  ArrowUpRight,
} from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { DevExGrid, type DevExColumn } from '@/components/shared/DevExGrid';
import { exportToCSV, exportToExcel } from '@/components/shared/exporters';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { currentNumberLocale, formatIqd, formatRate } from '@/lib/format';
import { Receipt80mmModal } from '@/components/shared/Receipt80mmModal';
import type { PrintableReceipt } from '@/lib/receipt-80mm';
import { useBranchId } from '@/hooks/use-branch-id';

interface ReceiptRow {
  id: string;
  receiptNo: string;
  receiptType: 'BUY' | 'SELL';
  currencyCode: string;
  foreignAmount: string;
  rate: string;
  tryAmount: string;
  feeTotal?: string | number;
  feeIncluded?: boolean;
  feePercent?: string | number;
  customerName?: string | null;
  customerPhone?: string | null;
  idType?: string | null;
  idNumber?: string | null;
  description?: string | null;
  status: string;
  receiptDate: string;
  user: { fullName: string };
  cashDrawer?: { code: string; name: string };
  customer?: { fullName: string } | null;
}

const statusVariant: Record<string, string> = {
  POSTED: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  DRAFT: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  VOIDED: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300',
  CORRECTED: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
};

export function VezneReceiptListPage() {
  const { t } = useTranslation();
  const branchId = useBranchId();
  const [filters, setFilters] = useState({
    currencyCode: '',
    status: '',
    startDate: '',
    endDate: '',
  });
  const [printReceipt, setPrintReceipt] = useState<PrintableReceipt | null>(null);

  const { data: items = [], isLoading } = useQuery({
    queryKey: ['vezne-receipts', branchId, filters],
    queryFn: () =>
      api.get('/vezne/receipts', { params: { branchId, ...filters } }).then((r) => r.data.items ?? []),
    enabled: !!branchId,
  });

  const receipts = items as ReceiptRow[];

  const statusLabel = (status: string) =>
    status === 'POSTED'
      ? t('status.posted')
      : status === 'DRAFT'
        ? t('status.draft')
        : status === 'VOIDED'
          ? t('status.voided')
          : status === 'CORRECTED'
            ? t('status.corrected')
            : status;

  const columns = useMemo<DevExColumn<ReceiptRow>[]>(
    () => [
      {
        key: 'receiptNo',
        caption: t('vezne.receiptNo'),
        dataField: 'receiptNo',
        render: (r) => (
          <span className="font-mono font-semibold text-gray-900 dark:text-slate-100">{r.receiptNo}</span>
        ),
      },
      {
        key: 'receiptType',
        caption: t('vezne.type'),
        dataField: 'receiptType',
        calculateCellValue: (r) => (r.receiptType === 'BUY' ? t('common.buy') : t('common.sell')),
        render: (r) => (
          <Badge
            className={
              r.receiptType === 'BUY'
                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                : 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
            }
          >
            {r.receiptType === 'BUY' ? (
              <ArrowDownRight className="mr-1 h-3 w-3" />
            ) : (
              <ArrowUpRight className="mr-1 h-3 w-3" />
            )}
            {r.receiptType === 'BUY' ? t('common.buy') : t('common.sell')}
          </Badge>
        ),
      },
      {
        key: 'currencyCode',
        caption: t('common.currency'),
        dataField: 'currencyCode',
        render: (r) => (
          <span className="font-medium text-gray-900 dark:text-slate-100">{r.currencyCode}</span>
        ),
      },
      {
        key: 'foreignAmount',
        caption: t('common.amount'),
        dataField: 'foreignAmount',
        alignment: 'right',
        calculateCellValue: (r) =>
          Number(r.foreignAmount).toLocaleString(currentNumberLocale(), {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          }),
        render: (r) => (
          <span className="font-mono text-gray-900 dark:text-slate-100">
            {Number(r.foreignAmount).toLocaleString(currentNumberLocale(), {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </span>
        ),
      },
      {
        key: 'rate',
        caption: t('common.rate'),
        dataField: 'rate',
        alignment: 'right',
        calculateCellValue: (r) => formatRate(Number(r.rate)),
        render: (r) => (
          <span className="font-mono text-gray-600 dark:text-slate-400">{formatRate(Number(r.rate))}</span>
        ),
      },
      {
        key: 'tryAmount',
        caption: t('common.convertToBase'),
        dataField: 'tryAmount',
        alignment: 'right',
        calculateCellValue: (r) => formatIqd(Number(r.tryAmount)),
        render: (r) => (
          <span className="font-mono font-semibold text-gray-900 dark:text-slate-100">
            {formatIqd(Number(r.tryAmount))}
          </span>
        ),
      },
      {
        key: 'feeTotal',
        caption: t('reports.feeProfit'),
        dataField: 'feeTotal',
        alignment: 'right',
        calculateCellValue: (r) => formatIqd(Number(r.feeTotal ?? 0)),
        render: (r) => (
          <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-300">
            {formatIqd(Number(r.feeTotal ?? 0))}
          </span>
        ),
      },
      {
        key: 'status',
        caption: t('common.status'),
        dataField: 'status',
        calculateCellValue: (r) => statusLabel(r.status),
        render: (r) => (
          <span
            className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
              statusVariant[r.status] ?? ''
            }`}
          >
            {statusLabel(r.status)}
          </span>
        ),
      },
      {
        key: 'actions',
        caption: t('common.actions'),
        alignment: 'center',
        allowFiltering: false,
        allowSorting: false,
        render: (r) => (
          <Button
            variant="ghost"
            size="sm"
            onClick={(event) => {
              event.stopPropagation();
              setPrintReceipt(r);
            }}
          >
            <Printer className="mr-1 h-3 w-3" />
            {t('vezne.printReceipt80')}
          </Button>
        ),
      },
    ],
    [t],
  );

  return (
    <div className="-mx-3 -my-3 min-h-[calc(100dvh-3.5rem)] bg-gray-50 dark:bg-slate-950 sm:-mx-4 sm:-my-4 lg:-mx-6 lg:-my-6">
      <div className="border-b bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="px-3 py-3 sm:px-6 sm:py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-gray-900 dark:text-slate-50">
                <FileText className="h-6 w-6 text-blue-600" />
                {t('vezne.receiptList')}
              </h1>
              <p className="mt-1 text-sm text-gray-600 dark:text-slate-400">
                {t('vezne.receiptListSubtitle')}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                onClick={() => exportToExcel('fis-listesi', items as never, [] as never)}
              >
                <FileSpreadsheet className="mr-2 h-4 w-4" />
                {t('common.exportExcel')}
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                onClick={() => exportToCSV('fis-listesi', items as never)}
              >
                <Download className="mr-2 h-4 w-4" />
                {t('common.exportCsv')}
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                onClick={() => {
                  const first = (items as ReceiptRow[])[0];
                  if (first) setPrintReceipt(first);
                }}
              >
                <Printer className="mr-2 h-4 w-4" />
                {t('vezne.printReceipt80')}
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-4 p-3 sm:space-y-6 sm:p-4 lg:p-6">
        {/* Filter Bar */}
        <Card className="bg-white dark:bg-slate-900 rounded-lg shadow-sm border border-gray-200 dark:border-slate-800">
          <CardContent className="p-4">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-end lg:gap-4">
              <div className="col-span-2 flex items-center gap-2 text-gray-700 dark:text-slate-300 lg:col-span-1">
                <Filter className="h-4 w-4 text-blue-600" />
                <span className="text-sm font-medium">{t('common.filters')}</span>
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.currency')}</Label>
                <Input
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                  placeholder="USD"
                  autoCapitalize="characters"
                  value={filters.currencyCode}
                  onChange={(e) => setFilters({ ...filters, currencyCode: e.target.value.toUpperCase() })}
                />
              </div>
              <div className="space-y-1">
                  <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.status')}</Label>
                <select
                  value={filters.status}
                  onChange={(e) => setFilters({ ...filters, status: e.target.value })}
                  className="h-10 w-full px-3 bg-gray-50 border border-gray-200 rounded-lg text-base text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 lg:text-sm"
                >
                  <option value="">{t('common.all')}</option>
                  <option value="POSTED">{t('status.posted')}</option>
                  <option value="DRAFT">{t('status.draft')}</option>
                  <option value="VOIDED">{t('status.voided')}</option>
                  <option value="CORRECTED">{t('status.corrected')}</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.from')}</Label>
                <Input
                  type="date"
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                  value={filters.startDate}
                  onChange={(e) => setFilters({ ...filters, startDate: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.to')}</Label>
                <Input
                  type="date"
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                  value={filters.endDate}
                  onChange={(e) => setFilters({ ...filters, endDate: e.target.value })}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white dark:bg-slate-900 rounded-lg shadow-sm border border-gray-200 dark:border-slate-800">
          <DevExGrid
            data={receipts}
            columns={columns}
            keyExpr="id"
            loading={isLoading}
            noDataText={t('vezne.noReceiptsMatch')}
            onRowClick={(row) => setPrintReceipt(row)}
          />
        </Card>
      </div>
      <Receipt80mmModal receipt={printReceipt} open={!!printReceipt} onClose={() => setPrintReceipt(null)} />
    </div>
  );
}
