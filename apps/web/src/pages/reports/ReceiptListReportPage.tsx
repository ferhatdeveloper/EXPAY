import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import {
  FileText,
  FileSpreadsheet,
  Printer,
  FileDown,
  Receipt,
  TrendingUp,
  TrendingDown,
  XCircle,
  Filter,
  Search,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { exportToCSV, exportToExcel, printHtml } from '@/components/shared/exporters';
import { formatCurrency, formatDateTime, currentNumberLocale } from '@/lib/format';
import { CurrencyCode } from '@doviz/shared';
import { Receipt80mmModal } from '@/components/shared/Receipt80mmModal';
import type { PrintableReceipt } from '@/lib/receipt-80mm';
import { DevExGrid, type DevExColumn } from '@/components/shared/DevExGrid';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useBranchId } from '@/hooks/use-branch-id';

interface R {
  id: string;
  receiptNo: string;
  receiptType: 'BUY' | 'SELL';
  currencyCode: string;
  foreignAmount: string;
  rate: string;
  tryAmount: string;
  receiptDate: string;
  status: string;
  branch?: { code: string; name: string };
  user?: { fullName: string };
  feeTotal?: string | number;
  feeIncluded?: boolean;
  customerName?: string | null;
  customerPhone?: string | null;
  idType?: string | null;
  idNumber?: string | null;
  description?: string | null;
  cashDrawer?: { code: string; name: string };
}

const statusVariant: Record<
  string,
  { labelKey: string; classes: string }
> = {
  POSTED: {
    labelKey: 'status.posted',
    classes: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  },
  DRAFT: {
    labelKey: 'status.draft',
    classes: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  },
  VOIDED: {
    labelKey: 'status.voided',
    classes: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300',
  },
  CANCELLED: {
    labelKey: 'status.voided',
    classes: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300',
  },
  CORRECTED: {
    labelKey: 'status.corrected',
    classes: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
};

export function ReceiptListReportPage() {
  const { t } = useTranslation();
  const branchId = useBranchId() ?? '';
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [status, setStatus] = useState('');
  const [printReceipt, setPrintReceipt] = useState<PrintableReceipt | null>(null);
  const [currencyCode, setCurrencyCode] = useState('');
  const [userId, setUserId] = useState('');
  const [search, setSearch] = useState('');

  const { data: items = [], isLoading } = useQuery({
    queryKey: ['report-receipt-list', branchId, startDate, endDate, status, currencyCode, userId],
    queryFn: () =>
      api
        .get('/reports/receipt-list', {
          params: {
            branchId,
            startDate,
            endDate,
            status: status || undefined,
            currencyCode: currencyCode || undefined,
            userId: userId || undefined,
          },
        })
        .then((r) => r.data?.items ?? r.data ?? []),
  });

  const arr = items as R[];

  const filtered = useMemo(() => {
    if (!search) return arr;
    const q = search.toLowerCase();
    return arr.filter(
      (r) =>
        r.receiptNo.toLowerCase().includes(q) ||
        (r.user?.fullName ?? '').toLowerCase().includes(q) ||
        r.currencyCode.toLowerCase().includes(q),
    );
  }, [arr, search]);

  const stats = useMemo(() => {
    const buy = arr.filter((r) => r.receiptType === 'BUY');
    const sell = arr.filter((r) => r.receiptType === 'SELL');
    const voided = arr.filter((r) => r.status === 'VOIDED' || r.status === 'CANCELLED');
    const total = arr.length;
    const totalTry = arr.reduce((acc, r) => acc + Number(r.tryAmount), 0);
    return { total, buy: buy.length, sell: sell.length, voided: voided.length, totalTry };
  }, [arr]);

  const columns = useMemo<DevExColumn<R>[]>(
    () => [
      {
        key: 'receiptNo',
        caption: t('vezne.receiptNo'),
        dataField: 'receiptNo',
        render: (r) => (
          <span className="font-mono text-sm font-semibold text-gray-900 dark:text-slate-100">
            {r.receiptNo}
          </span>
        ),
      },
      {
        key: 'receiptDate',
        caption: t('common.date'),
        dataField: 'receiptDate',
        calculateCellValue: (r) => r.receiptDate,
        render: (r) => (
          <span className="text-sm text-gray-700 dark:text-slate-300">{formatDateTime(r.receiptDate)}</span>
        ),
      },
      {
        key: 'branch',
        caption: t('common.branch'),
        calculateCellValue: (r) => r.branch?.code ?? '—',
        render: (r) => (
          <span className="text-sm text-gray-700 dark:text-slate-300">{r.branch?.code ?? '—'}</span>
        ),
      },
      {
        key: 'receiptType',
        caption: t('vezne.type'),
        dataField: 'receiptType',
        render: (r) =>
          r.receiptType === 'BUY' ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
              <TrendingDown className="h-3 w-3" />
              {t('reports.buyUpper')}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-xs font-medium text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">
              <TrendingUp className="h-3 w-3" />
              {t('reports.sellUpper')}
            </span>
          ),
      },
      {
        key: 'currencyCode',
        caption: t('reports.fx'),
        dataField: 'currencyCode',
        render: (r) => (
          <span className="inline-flex items-center rounded-md border border-gray-200 px-2 py-0.5 font-mono text-xs font-semibold dark:border-slate-700">
            {r.currencyCode}
          </span>
        ),
      },
      {
        key: 'foreignAmount',
        caption: t('common.amount'),
        dataField: 'foreignAmount',
        alignment: 'right',
        calculateCellValue: (r) => Number(r.foreignAmount),
        render: (r) => (
          <span className="font-mono text-sm font-medium text-gray-900 dark:text-slate-100">
            {Number(r.foreignAmount).toFixed(2)}
          </span>
        ),
      },
      {
        key: 'rate',
        caption: t('common.rate'),
        dataField: 'rate',
        alignment: 'right',
        calculateCellValue: (r) => Number(r.rate),
        render: (r) => (
          <span className="font-mono text-sm text-gray-600 dark:text-slate-400">
            {Number(r.rate).toFixed(4)}
          </span>
        ),
      },
      {
        key: 'tryAmount',
        caption: 'IQD',
        dataField: 'tryAmount',
        alignment: 'right',
        calculateCellValue: (r) => Number(r.tryAmount),
        render: (r) => (
          <span className="font-mono text-sm font-semibold text-gray-900 dark:text-slate-100">
            {formatCurrency(Number(r.tryAmount), CurrencyCode.IQD, 'tr')}
          </span>
        ),
      },
      {
        key: 'status',
        caption: t('common.status'),
        dataField: 'status',
        render: (r) => {
          const sBadge = statusVariant[r.status] ?? {
            labelKey: '',
            classes: 'bg-gray-100 text-gray-700',
          };
          return (
            <span
              className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${sBadge.classes}`}
            >
              {sBadge.labelKey ? t(sBadge.labelKey) : r.status}
            </span>
          );
        },
      },
    ],
    [t],
  );

  const exportColumns = [
    { key: 'receiptNo' as const, header: t('vezne.receiptNo') },
    { key: 'receiptType' as const, header: t('vezne.type') },
    { key: 'currencyCode' as const, header: t('reports.fx') },
    { key: 'foreignAmount' as const, header: t('common.amount') },
    { key: 'rate' as const, header: t('common.rate') },
    { key: 'tryAmount' as const, header: 'IQD' },
    { key: 'receiptDate' as const, header: t('common.date') },
    { key: 'status' as const, header: t('common.status') },
  ];

  const handlePrint = () => {
    const rows = arr
      .map(
        (r) =>
          `<tr><td>${r.receiptNo}</td><td>${formatDateTime(r.receiptDate)}</td><td>${r.receiptType === 'BUY' ? t('common.buy') : t('common.sell')}</td><td>${r.currencyCode}</td><td>${Number(r.foreignAmount).toFixed(2)}</td><td>${Number(r.rate).toFixed(4)}</td><td>${Number(r.tryAmount).toFixed(2)}</td><td>${r.status === 'POSTED' ? t('status.posted') : r.status === 'DRAFT' ? t('status.draft') : r.status === 'VOIDED' ? t('status.voided') : r.status === 'CORRECTED' ? t('status.corrected') : r.status}</td></tr>`,
      )
      .join('');
    const html = `<h2>${t('reports.receiptListReport')}</h2><table border="1" cellpadding="6" cellspacing="0"><thead><tr><th>${t('vezne.receiptNo')}</th><th>${t('common.date')}</th><th>${t('vezne.type')}</th><th>${t('reports.fx')}</th><th>${t('common.amount')}</th><th>${t('common.rate')}</th><th>IQD</th><th>${t('common.status')}</th></tr></thead><tbody>${rows}</tbody></table>`;
    printHtml(t('reports.receiptList'), html);
  };

  return (
    <div className="-mx-3 -my-3 min-h-[calc(100dvh-3.5rem)] bg-gray-50 p-3 dark:bg-slate-950 sm:-mx-4 sm:-my-4 sm:p-4 lg:-mx-6 lg:-my-6 lg:p-6">
      <div className="mx-auto max-w-[1600px] space-y-6">
        {/* HEADER */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900 dark:text-slate-50">
              <FileText className="h-6 w-6 text-blue-600" />
              {t('reports.receiptListReport')}
            </h1>
            <p className="mt-1 text-sm text-gray-600 dark:text-slate-400">
              {t('reports.receiptListDesc')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="bg-gray-100 text-gray-700 hover:bg-gray-200"
              onClick={() => exportToExcel('fis-listesi', arr as never, exportColumns as never)}
            >
              <FileSpreadsheet className="mr-2 h-4 w-4" />
              Excel
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="bg-gray-100 text-gray-700 hover:bg-gray-200"
              onClick={() => exportToCSV('fis-listesi', arr as never)}
            >
              <FileDown className="mr-2 h-4 w-4" />
              CSV
            </Button>
            <Button variant="outline" size="sm" onClick={handlePrint}>
              <Printer className="mr-2 h-4 w-4" />
              {t('common.print')}
            </Button>
            <Button
              size="sm"
              className="bg-blue-600 text-white hover:bg-blue-700"
              onClick={handlePrint}
            >
              <FileText className="mr-2 h-4 w-4" />
              PDF
            </Button>
          </div>
        </div>

        {/* KPI CARDS */}
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <Card className="border-gray-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <CardContent className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100 dark:bg-blue-900/40">
                  <Receipt className="h-5 w-5 text-blue-600" />
                </div>
              </div>
              <div className="mb-1 text-2xl font-bold text-gray-900 dark:text-slate-50">
                {stats.total.toLocaleString(currentNumberLocale())}
              </div>
              <div className="text-sm text-gray-600 dark:text-slate-400">{t('reports.totalReceipts')}</div>
              <div className="mt-2 text-xs text-blue-600 font-medium">
                {formatCurrency(stats.totalTry, CurrencyCode.IQD)}
              </div>
            </CardContent>
          </Card>
          <Card className="border-gray-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <CardContent className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-100 dark:bg-emerald-900/40">
                  <TrendingDown className="h-5 w-5 text-emerald-600" />
                </div>
              </div>
              <div className="mb-1 text-2xl font-bold text-gray-900 dark:text-slate-50">
                {stats.buy.toLocaleString(currentNumberLocale())}
              </div>
              <div className="text-sm text-gray-600 dark:text-slate-400">{t('reports.buyTransactions')}</div>
              <div className="mt-2 text-xs text-emerald-600">
                {stats.total ? `%${((stats.buy / stats.total) * 100).toFixed(0)}` : '%0'}
              </div>
            </CardContent>
          </Card>
          <Card className="border-gray-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <CardContent className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-rose-100 dark:bg-rose-900/40">
                  <TrendingUp className="h-5 w-5 text-rose-600" />
                </div>
              </div>
              <div className="mb-1 text-2xl font-bold text-gray-900 dark:text-slate-50">
                {stats.sell.toLocaleString(currentNumberLocale())}
              </div>
              <div className="text-sm text-gray-600 dark:text-slate-400">{t('reports.sellTransactions')}</div>
              <div className="mt-2 text-xs text-rose-600">
                {stats.total ? `%${((stats.sell / stats.total) * 100).toFixed(0)}` : '%0'}
              </div>
            </CardContent>
          </Card>
          <Card className="border-gray-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <CardContent className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-100 dark:bg-amber-900/40">
                  <XCircle className="h-5 w-5 text-amber-600" />
                </div>
              </div>
              <div className="mb-1 text-2xl font-bold text-gray-900 dark:text-slate-50">
                {stats.voided.toLocaleString(currentNumberLocale())}
              </div>
              <div className="text-sm text-gray-600 dark:text-slate-400">{t('reports.voidedCount')}</div>
              <div className="mt-2 text-xs text-amber-600">
                {stats.total ? `%${((stats.voided / stats.total) * 100).toFixed(0)}` : '%0'}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* FILTER CARD */}
        <Card className="border-gray-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <CardHeader className="border-b border-gray-200 dark:border-slate-800">
            <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
              <Filter className="h-4 w-4 text-blue-600" />
              {t('common.filters')}
            </CardTitle>
            <CardDescription>{t('reports.receiptFilterHint')}</CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-5">
              <div className="space-y-2">
                <Label>{t('common.from')}</Label>
                <Input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="bg-gray-50"
                />
              </div>
              <div className="space-y-2">
                <Label>{t('common.to')}</Label>
                <Input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="bg-gray-50"
                />
              </div>
              <div className="space-y-2">
                <Label>{t('common.status')}</Label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 hover:bg-white"
                >
                  <option value="">{t('common.all')}</option>
                  <option value="POSTED">{t('status.posted')}</option>
                  <option value="DRAFT">{t('status.draft')}</option>
                  <option value="VOIDED">{t('status.voided')}</option>
                  <option value="CORRECTED">{t('status.corrected')}</option>
                </select>
              </div>
              <div className="space-y-2">
                <Label>{t('reports.fx')}</Label>
                <Input
                  value={currencyCode}
                  onChange={(e) => setCurrencyCode(e.target.value.toUpperCase())}
                  placeholder="USD"
                  maxLength={4}
                  className="bg-gray-50"
                />
              </div>
              <div className="space-y-2">
                <Label>{t('reports.userId')}</Label>
                <Input
                  value={userId}
                  onChange={(e) => setUserId(e.target.value)}
                  placeholder="UUID"
                  className="bg-gray-50"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* DATA TABLE */}
        <Card className="border-gray-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <CardHeader className="border-b border-gray-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
                  <Receipt className="h-4 w-4 text-blue-600" />
                  {t('reports.receiptList')}
                </CardTitle>
                <CardDescription>
                  {t('reports.receiptsListed', { shown: filtered.length, total: stats.total })}
                </CardDescription>
              </div>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <Input
                  placeholder={t('reports.searchReceipt')}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-9 w-64 bg-gray-50 pl-9"
                />
              </div>
            </div>
          </CardHeader>
          <div className="overflow-x-auto">
            {isLoading ? (
              <div className="space-y-2 p-6">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-10 w-full animate-pulse rounded bg-gray-100 dark:bg-slate-800"
                  />
                ))}
              </div>
            ) : (
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-200 bg-gray-50 dark:border-slate-800 dark:bg-slate-900">
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 dark:text-slate-400">
                      {t('vezne.receiptNo')}
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 dark:text-slate-400">
                      {t('common.date')}
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 dark:text-slate-400">
                      {t('common.branch')}
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 dark:text-slate-400">
                      {t('vezne.type')}
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 dark:text-slate-400">
                      {t('reports.fx')}
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 dark:text-slate-400">
                      {t('common.amount')}
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 dark:text-slate-400">
                      {t('common.rate')}
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 dark:text-slate-400">
                      IQD
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 dark:text-slate-400">
                      {t('common.status')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 ? (
                    <tr>
                      <td
                        colSpan={9}
                        className="px-4 py-12 text-center text-sm text-gray-400"
                      >
                        {t('reports.noMatchingReceipts')}
                      </td>
                    </tr>
                  ) : (
                    filtered.map((r) => {
                      const sBadge = statusVariant[r.status] ?? {
                        labelKey: '',
                        classes: 'bg-gray-100 text-gray-700',
                      };
                      return (
                        <tr
                          key={r.id}
                          className="cursor-pointer border-b border-gray-100 transition-colors hover:bg-gray-50 dark:border-slate-800 dark:hover:bg-slate-800/50"
                          onClick={() => setPrintReceipt(r)}
                        >
                          <td className="px-4 py-3 font-mono text-sm font-semibold text-gray-900 dark:text-slate-100">
                            {r.receiptNo}
                          </td>
                          <td className="px-4 py-3 text-sm text-gray-700 dark:text-slate-300">
                            {formatDateTime(r.receiptDate)}
                          </td>
                          <td className="px-4 py-3 text-sm text-gray-700 dark:text-slate-300">
                            {r.branch?.code ?? '—'}
                          </td>
                          <td className="px-4 py-3">
                            {r.receiptType === 'BUY' ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                                <TrendingDown className="h-3 w-3" />
                                {t('reports.buyUpper')}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-xs font-medium text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">
                                <TrendingUp className="h-3 w-3" />
                                {t('reports.sellUpper')}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <span className="inline-flex items-center rounded-md border border-gray-200 px-2 py-0.5 font-mono text-xs font-semibold dark:border-slate-700">
                              {r.currencyCode}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-sm font-medium text-gray-900 dark:text-slate-100">
                            {Number(r.foreignAmount).toFixed(2)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-sm text-gray-600 dark:text-slate-400">
                            {Number(r.rate).toFixed(4)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-sm font-semibold text-gray-900 dark:text-slate-100">
                            {formatCurrency(Number(r.tryAmount), CurrencyCode.IQD, 'tr')}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${sBadge.classes}`}
                            >
                              {sBadge.labelKey ? t(sBadge.labelKey) : r.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            )}
          </div>
        </Card>
      </div>
      <Receipt80mmModal receipt={printReceipt} open={!!printReceipt} onClose={() => setPrintReceipt(null)} />
    </div>
  );
}
