import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import {
  Wallet,
  FileSpreadsheet,
  Printer,
  FileDown,
  FileText,
  Filter,
  Coins,
  ArrowLeftRight,
  Receipt,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { exportToCSV, exportToExcel, printHtml } from '@/components/shared/exporters';
import { formatCurrency, formatNumber } from '@/lib/format';
import { CurrencyCode } from '@doviz/shared';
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
import { Badge } from '@/components/ui/badge';
import { useReportBranch } from '@/hooks/use-report-branch';
import { ReportBranchSelect } from '@/components/shared/ReportBranchSelect';

interface CommissionRow {
  id: string;
  source: 'VEZNE' | 'TRANSFER';
  refNo: string;
  date: string;
  currencyCode: string;
  amount: number;
  feeIncluded: boolean;
  feePercent: number;
  feeFixed: number;
  feeExpected: number;
  feeCollected: number;
  variance: number;
  userId: string;
  userName: string;
  description: string | null;
}

interface CommissionSummary {
  totalCollected: number;
  totalExpected: number;
  totalVariance: number;
  count: number;
  vezneCount: number;
  transferCount: number;
  vezneCollected: number;
  transferCollected: number;
  includedCount: number;
  excludedCount: number;
}

const PIE_COLORS = ['#2563eb', '#10b981', '#f59e0b', '#ef4444'];

export function CommissionIncomeReportPage() {
  const { t, i18n } = useTranslation();
  const locale = (['tr', 'en', 'ar', 'ku', 'ckb', 'fa'].includes(i18n.language)
    ? i18n.language
    : 'tr') as 'tr' | 'en' | 'ar' | 'ku' | 'ckb' | 'fa';
  const { branchId, setBranchId } = useReportBranch(false);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [source, setSource] = useState<'ALL' | 'VEZNE' | 'TRANSFER'>('ALL');

  const { data, isLoading } = useQuery({
    queryKey: ['report-commission', branchId, startDate, endDate, source],
    queryFn: () =>
      api
        .get('/reports/commission-income', {
          params: { branchId, startDate, endDate, source },
        })
        .then((r) => r.data as { summary: CommissionSummary; items: CommissionRow[] }),
    enabled: !!branchId,
  });

  const items = data?.items ?? [];
  const summary = data?.summary ?? {
    totalCollected: 0,
    totalExpected: 0,
    totalVariance: 0,
    count: 0,
    vezneCount: 0,
    transferCount: 0,
    vezneCollected: 0,
    transferCollected: 0,
    includedCount: 0,
    excludedCount: 0,
  };

  const pieData = useMemo(
    () =>
      [
        { name: t('reports.commissionVezne'), value: summary.vezneCollected },
        { name: t('reports.commissionTransfer'), value: summary.transferCollected },
      ].filter((d) => d.value > 0),
    [summary.vezneCollected, summary.transferCollected, t],
  );

  const exportColumns = [
    { key: 'date' as const, header: t('common.date') },
    { key: 'source' as const, header: t('reports.commissionSource') },
    { key: 'refNo' as const, header: t('reports.commissionRef') },
    { key: 'currencyCode' as const, header: t('common.currency') },
    { key: 'feeIncluded' as const, header: t('reports.commissionMode') },
    { key: 'feeExpected' as const, header: t('reports.feeExpected') },
    { key: 'feeCollected' as const, header: t('reports.feeCollected') },
    { key: 'variance' as const, header: t('reports.feeVariance') },
    { key: 'userName' as const, header: t('common.user') },
  ];

  const exportRows = items.map((r) => ({
    ...r,
    date: new Date(r.date).toLocaleString(locale),
    feeIncluded: r.feeIncluded
      ? t('transfer.feeIncluded')
      : t('transfer.feeExcluded'),
  }));

  const handlePrint = () => {
    const rows = items
      .map(
        (r) =>
          `<tr>
            <td>${new Date(r.date).toLocaleString(locale)}</td>
            <td>${r.source}</td>
            <td>${r.refNo}</td>
            <td>${r.feeIncluded ? t('reports.feeInside') : t('reports.feeOutside')}</td>
            <td>${r.feeExpected.toFixed(2)}</td>
            <td>${r.feeCollected.toFixed(2)}</td>
            <td>${r.variance.toFixed(2)}</td>
            <td>${r.userName}</td>
          </tr>`,
      )
      .join('');
    const html = `<h2>${t('reports.commissionIncome')}</h2>
      <p>${t('reports.totalCollectedLabel')}: ${summary.totalCollected.toFixed(2)} IQD |
         ${t('reports.feeExpected')}: ${summary.totalExpected.toFixed(2)} IQD |
         ${t('reports.feeVariance')}: ${summary.totalVariance.toFixed(2)} IQD</p>
      <table border="1" cellpadding="6" cellspacing="0">
        <thead><tr>
          <th>${t('common.date')}</th><th>${t('reports.commissionSource')}</th><th>${t('reports.commissionRef')}</th><th>${t('reports.printMode')}</th>
          <th>${t('reports.feeExpected')}</th><th>${t('reports.feeCollected')}</th><th>${t('reports.feeVariance')}</th><th>${t('common.user')}</th>
        </tr></thead>
        <tbody>${rows}</tbody>
      </table>`;
    printHtml(t('reports.commissionIncome'), html);
  };

  return (
    <div className="-mx-3 -my-3 min-h-[calc(100dvh-3.5rem)] bg-gray-50 p-3 dark:bg-slate-950 sm:-mx-4 sm:-my-4 sm:p-4 lg:-mx-6 lg:-my-6 lg:p-6">
      <div className="mx-auto max-w-[1600px] space-y-6">
        <ReportBranchSelect value={branchId} onChange={setBranchId} />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900 dark:text-slate-50">
              <Wallet className="h-6 w-6 text-blue-600" />
              {t('reports.commissionIncome')}
            </h1>
            <p className="mt-1 text-sm text-gray-600 dark:text-slate-400">
              {t('reports.commissionIncomeDesc')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="bg-gray-100 text-gray-700 hover:bg-gray-200"
              onClick={() =>
                exportToExcel('komisyon-gelir', exportRows as never, exportColumns as never)
              }
            >
              <FileSpreadsheet className="mr-2 h-4 w-4" /> Excel
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="bg-gray-100 text-gray-700 hover:bg-gray-200"
              onClick={() => exportToCSV('komisyon-gelir', exportRows as never)}
            >
              <FileDown className="mr-2 h-4 w-4" /> CSV
            </Button>
            <Button variant="outline" size="sm" onClick={handlePrint}>
              <Printer className="mr-2 h-4 w-4" /> {t('common.print')}
            </Button>
            <Button
              size="sm"
              className="bg-blue-600 text-white hover:bg-blue-700"
              onClick={handlePrint}
            >
              <FileText className="mr-2 h-4 w-4" /> PDF
            </Button>
          </div>
        </div>

        {/* KPI */}
        <div className="grid grid-cols-2 gap-2 md:grid-cols-2 lg:grid-cols-4">
          <Card className="border-gray-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <CardContent className="p-4">
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-100 dark:bg-emerald-900/40">
                <Coins className="h-5 w-5 text-emerald-600" />
              </div>
              <div className="mb-1 text-2xl font-bold text-gray-900 dark:text-slate-50">
                {formatCurrency(summary.totalCollected, CurrencyCode.IQD, locale)}
              </div>
              <div className="text-sm text-gray-600 dark:text-slate-400">
                {t('reports.feeCollected')}
              </div>
              <div className="mt-2 text-xs text-emerald-600">
                {summary.count} {t('reports.commissionTxns')}
              </div>
            </CardContent>
          </Card>

          <Card className="border-gray-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <CardContent className="p-4">
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100 dark:bg-blue-900/40">
                <CheckCircle2 className="h-5 w-5 text-blue-600" />
              </div>
              <div className="mb-1 text-2xl font-bold text-gray-900 dark:text-slate-50">
                {formatCurrency(summary.totalExpected, CurrencyCode.IQD, locale)}
              </div>
              <div className="text-sm text-gray-600 dark:text-slate-400">
                {t('reports.feeExpected')}
              </div>
            </CardContent>
          </Card>

          <Card className="border-gray-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <CardContent className="p-4">
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-amber-100 dark:bg-amber-900/40">
                <AlertTriangle className="h-5 w-5 text-amber-600" />
              </div>
              <div
                className={`mb-1 text-2xl font-bold ${
                  Math.abs(summary.totalVariance) > 0.01
                    ? 'text-amber-700 dark:text-amber-300'
                    : 'text-gray-900 dark:text-slate-50'
                }`}
              >
                {formatCurrency(summary.totalVariance, CurrencyCode.IQD, locale)}
              </div>
              <div className="text-sm text-gray-600 dark:text-slate-400">
                {t('reports.feeVariance')}
              </div>
              <div className="mt-2 text-xs text-amber-600">
                {t('reports.feeVarianceHint')}
              </div>
            </CardContent>
          </Card>

          <Card className="border-gray-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <CardContent className="p-4">
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-violet-100 dark:bg-violet-900/40">
                <ArrowLeftRight className="h-5 w-5 text-violet-600" />
              </div>
              <div className="mb-1 text-sm font-semibold text-gray-900 dark:text-slate-50">
                <span className="inline-flex items-center gap-1">
                  <Receipt className="h-3.5 w-3.5" />
                  {summary.vezneCount} {t('reports.commissionVezne')}
                </span>
              </div>
              <div className="text-xs text-gray-500">
                {formatCurrency(summary.vezneCollected, CurrencyCode.IQD, locale)}
              </div>
              <div className="mt-2 text-sm font-semibold text-gray-900 dark:text-slate-50">
                <span className="inline-flex items-center gap-1">
                  <Wallet className="h-3.5 w-3.5" />
                  {summary.transferCount} {t('reports.commissionTransfer')}
                </span>
              </div>
              <div className="text-xs text-gray-500">
                {formatCurrency(summary.transferCollected, CurrencyCode.IQD, locale)}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filters */}
        <Card className="border-gray-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <CardHeader className="border-b border-gray-200 dark:border-slate-800">
            <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
              <Filter className="h-4 w-4 text-blue-600" />
              {t('common.filters')}
            </CardTitle>
            <CardDescription>{t('reports.commissionFilterHint')}</CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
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
                <Label>{t('reports.commissionSource')}</Label>
                <select
                  value={source}
                  onChange={(e) =>
                    setSource(e.target.value as 'ALL' | 'VEZNE' | 'TRANSFER')
                  }
                  className="h-10 w-full rounded-md border border-gray-200 bg-gray-50 px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="ALL">{t('common.all')}</option>
                  <option value="VEZNE">{t('reports.commissionVezne')}</option>
                  <option value="TRANSFER">{t('reports.commissionTransfer')}</option>
                </select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Table + pie */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Card className="border-gray-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-2">
            <CardHeader className="border-b border-gray-200 dark:border-slate-800">
              <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
                <Wallet className="h-4 w-4 text-emerald-600" />
                {t('reports.commissionDetail')}
              </CardTitle>
              <CardDescription>
                {isLoading ? '…' : `${items.length} ${t('reports.commissionTxns')}`}
              </CardDescription>
            </CardHeader>
            <div className="overflow-x-auto">
              {items.length === 0 ? (
                <div className="px-4 py-12 text-center text-sm text-gray-400">
                  {t('reports.commissionEmpty')}
                </div>
              ) : (
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-gray-200 bg-gray-50 dark:border-slate-800 dark:bg-slate-900">
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600">
                        {t('common.date')}
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600">
                        {t('reports.commissionSource')}
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600">
                        {t('reports.commissionRef')}
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600">
                        {t('reports.commissionMode')}
                      </th>
                      <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600">
                        {t('reports.feeExpected')}
                      </th>
                      <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600">
                        {t('reports.feeCollected')}
                      </th>
                      <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600">
                        {t('reports.feeVariance')}
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600">
                        {t('common.user')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((r) => (
                      <tr
                        key={`${r.source}-${r.id}`}
                        className="border-b border-gray-100 transition-colors hover:bg-gray-50 dark:border-slate-800 dark:hover:bg-slate-800/50"
                      >
                        <td className="px-4 py-3 text-sm text-gray-700 dark:text-slate-300">
                          {new Date(r.date).toLocaleString(locale, {
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })}
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            variant="outline"
                            className={
                              r.source === 'VEZNE'
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : 'border-blue-200 bg-blue-50 text-blue-700'
                            }
                          >
                            {r.source === 'VEZNE'
                              ? t('reports.commissionVezne')
                              : t('reports.commissionTransfer')}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 font-mono text-sm font-semibold text-gray-900 dark:text-slate-100">
                          {r.refNo}
                        </td>
                        <td className="px-4 py-3 text-xs text-gray-600 dark:text-slate-400">
                          {r.feeIncluded
                            ? t('transfer.feeIncluded')
                            : t('transfer.feeExcluded')}
                          {r.feePercent > 0 && (
                            <span className="ml-1 text-gray-400">
                              (%{formatNumber(r.feePercent, locale, 2)})
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-sm text-gray-700 dark:text-slate-300">
                          {formatCurrency(r.feeExpected, CurrencyCode.IQD, locale)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                          {formatCurrency(r.feeCollected, CurrencyCode.IQD, locale)}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-mono text-sm font-semibold ${
                            Math.abs(r.variance) > 0.01
                              ? 'text-amber-700 dark:text-amber-300'
                              : 'text-gray-500'
                          }`}
                        >
                          {formatCurrency(r.variance, CurrencyCode.IQD, locale)}
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-700 dark:text-slate-300">
                          {r.userName}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </Card>

          <Card className="border-gray-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <CardHeader className="border-b border-gray-200 dark:border-slate-800">
              <CardTitle className="text-base text-gray-900 dark:text-slate-50">
                {t('reports.commissionBySource')}
              </CardTitle>
              <CardDescription>{t('reports.commissionBySourceDesc')}</CardDescription>
            </CardHeader>
            <CardContent className="p-4">
              <div className="h-64">
                {pieData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={pieData}
                        cx="50%"
                        cy="50%"
                        innerRadius={45}
                        outerRadius={85}
                        paddingAngle={3}
                        dataKey="value"
                        label={(e: { name: string }) => e.name}
                        labelLine={false}
                      >
                        {pieData.map((_, i) => (
                          <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(v: number) =>
                          formatCurrency(v, CurrencyCode.IQD, locale)
                        }
                      />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center text-sm text-gray-400">
                    {t('reports.commissionEmpty')}
                  </div>
                )}
              </div>
              <div className="mt-4 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-gray-600">{t('transfer.feeIncluded')}</span>
                  <span className="font-semibold">{summary.includedCount}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">{t('transfer.feeExcluded')}</span>
                  <span className="font-semibold">{summary.excludedCount}</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
