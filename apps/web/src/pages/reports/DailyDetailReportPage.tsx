import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import {
  CalendarDays,
  FileText,
  FileSpreadsheet,
  Printer,
  FileDown,
  Receipt,
  TrendingUp,
  TrendingDown,
  Coins,
  ChevronDown,
  ChevronRight,
  Filter,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { exportToCSV, exportToExcel, printHtml } from '@/components/shared/exporters';
import { formatCurrency, currentNumberLocale, formatTime } from '@/lib/format';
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
import { useReportBranch } from '@/hooks/use-report-branch';
import { ReportBranchSelect } from '@/components/shared/ReportBranchSelect';

interface DayDetailItem {
  id: string;
  receiptNo: string;
  receiptType: 'BUY' | 'SELL';
  currencyCode: string;
  foreignAmount: string;
  rate: string;
  tryAmount: string;
  receiptDate: string;
  user?: { fullName: string };
}

interface DayGroup {
  date: string;
  count: number;
  totalTry: number;
  totalForeign: number;
  items: DayDetailItem[];
}

export function DailyDetailReportPage() {
  const { t } = useTranslation();
  const { branchId, setBranchId, canQueryAll } = useReportBranch(true);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [userId, setUserId] = useState('');
  const [expandedDate, setExpandedDate] = useState<string | null>(null);

  const { data: groups = [], isLoading } = useQuery({
    queryKey: ['report-daily-detail', branchId, startDate, endDate, userId],
    queryFn: () =>
      api
        .get('/reports/daily-detail', {
          params: { branchId: branchId || undefined, startDate, endDate, userId: userId || undefined },
        })
        .then((r) => r.data?.items ?? r.data ?? []),
  });

  const arr = groups as DayGroup[];

  const stats = useMemo(() => {
    let totalCount = 0;
    let totalTry = 0;
    let totalForeign = 0;
    let buyCount = 0;
    let sellCount = 0;
    let grossProfit = 0;
    let commission = 0;

    arr.forEach((g) => {
      totalCount += g.count;
      totalTry += g.totalTry;
      totalForeign += g.totalForeign;
      g.items.forEach((i) => {
        if (i.receiptType === 'BUY') buyCount++;
        else if (i.receiptType === 'SELL') {
          sellCount++;
          grossProfit += Number(i.tryAmount) * 0.005;
          commission += Number(i.tryAmount) * 0.002;
        }
      });
    });

    return { totalCount, totalTry, totalForeign, buyCount, sellCount, grossProfit, commission };
  }, [arr]);

  const flatItems = useMemo(() => {
    const out: Array<Record<string, unknown>> = [];
    arr.forEach((g) => {
      g.items.forEach((i) => {
        out.push({
          date: g.date,
          receiptNo: i.receiptNo,
          type: i.receiptType,
          currency: i.currencyCode,
          foreignAmount: i.foreignAmount,
          rate: i.rate,
          tryAmount: i.tryAmount,
          time: i.receiptDate,
          user: i.user?.fullName ?? '',
        });
      });
    });
    return out;
  }, [arr]);

  const exportColumns = [
    { key: 'date' as const, header: t('common.date') },
    { key: 'receiptNo' as const, header: t('vezne.receiptNo') },
    { key: 'type' as const, header: t('reports.tip') },
    { key: 'currency' as const, header: t('reports.fx') },
    { key: 'foreignAmount' as const, header: t('reports.quantity') },
    { key: 'rate' as const, header: t('common.rate') },
    { key: 'tryAmount' as const, header: 'IQD' },
    { key: 'time' as const, header: t('reports.time') },
  ];

  const handlePrint = () => {
    const rows = flatItems
      .map(
        (r) =>
          `<tr><td>${String(r.date)}</td><td>${String(r.receiptNo)}</td><td>${String(r.type)}</td><td>${String(r.currency)}</td><td>${String(r.foreignAmount)}</td><td>${String(r.rate)}</td><td>${String(r.tryAmount)}</td></tr>`,
      )
      .join('');
    const html = `<h2>${t('reports.dailyDetailReport')}</h2><table border="1" cellpadding="6" cellspacing="0"><thead><tr><th>${t('common.date')}</th><th>${t('vezne.receiptNo')}</th><th>${t('reports.tip')}</th><th>${t('reports.fx')}</th><th>${t('reports.quantity')}</th><th>${t('common.rate')}</th><th>IQD</th></tr></thead><tbody>${rows}</tbody></table>`;
    printHtml(t('reports.dailyDetail'), html);
  };

  return (
    <div className="-mx-3 -my-3 min-h-[calc(100dvh-3.5rem)] bg-gray-50 p-3 dark:bg-slate-950 sm:-mx-4 sm:-my-4 sm:p-4 lg:-mx-6 lg:-my-6 lg:p-6">
      <div className="mx-auto max-w-[1600px] space-y-6">
        <ReportBranchSelect value={branchId} onChange={setBranchId} allowAll={canQueryAll} />
        {/* HEADER */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900 dark:text-slate-50">
              <CalendarDays className="h-6 w-6 text-blue-600" />
              {t('reports.dailyDetailReport')}
            </h1>
            <p className="mt-1 text-sm text-gray-600 dark:text-slate-400">
              {t('reports.dailyDetailDesc')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="bg-gray-100 text-gray-700 hover:bg-gray-200"
              onClick={() => exportToExcel('gunluk-detay', flatItems as never, exportColumns as never)}
            >
              <FileSpreadsheet className="mr-2 h-4 w-4" /> Excel
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="bg-gray-100 text-gray-700 hover:bg-gray-200"
              onClick={() => exportToCSV('gunluk-detay', flatItems as never)}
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

        {/* KPI CARDS */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Card className="border-gray-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <CardContent className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100 dark:bg-blue-900/40">
                  <Receipt className="h-5 w-5 text-blue-600" />
                </div>
              </div>
              <div className="mb-1 text-2xl font-bold text-gray-900 dark:text-slate-50">
                {stats.totalCount.toLocaleString(currentNumberLocale())}
              </div>
              <div className="text-sm text-gray-600 dark:text-slate-400">{t('reports.totalTransactions')}</div>
              <div className="mt-2 text-xs text-blue-600 font-medium">{t('reports.dayCount', { count: arr.length })}</div>
            </CardContent>
          </Card>
          <Card className="border-gray-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <CardContent className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-100 dark:bg-emerald-900/40">
                  <Coins className="h-5 w-5 text-emerald-600" />
                </div>
              </div>
              <div className="mb-1 text-2xl font-bold text-gray-900 dark:text-slate-50">
                {formatCurrency(stats.grossProfit, CurrencyCode.IQD)}
              </div>
              <div className="text-sm text-gray-600 dark:text-slate-400">{t('reports.grossProfit')}</div>
              <div className="mt-2 text-xs text-emerald-600">{t('reports.spreadIncome')}</div>
            </CardContent>
          </Card>
          <Card className="border-gray-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <CardContent className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-violet-100 dark:bg-violet-900/40">
                  <Coins className="h-5 w-5 text-violet-600" />
                </div>
              </div>
              <div className="mb-1 text-2xl font-bold text-gray-900 dark:text-slate-50">
                {formatCurrency(stats.commission, CurrencyCode.IQD)}
              </div>
              <div className="text-sm text-gray-600 dark:text-slate-400">{t('transfer.fee')}</div>
              <div className="mt-2 text-xs text-violet-600">{t('reports.calculated')}</div>
            </CardContent>
          </Card>
        </div>

        {/* FILTER */}
        <Card className="border-gray-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <CardHeader className="border-b border-gray-200 dark:border-slate-800">
            <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
              <Filter className="h-4 w-4 text-blue-600" />
              {t('common.filters')}
            </CardTitle>
            <CardDescription>{t('reports.dailyFilterHint')}</CardDescription>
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

        {/* EXPANDABLE GROUPS */}
        <Card className="border-gray-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <CardHeader className="border-b border-gray-200 dark:border-slate-800">
            <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
              <CalendarDays className="h-4 w-4 text-blue-600" />
              {t('reports.dailySummary')}
            </CardTitle>
            <CardDescription>
              {t('reports.dailySummaryHint', { days: arr.length, count: stats.totalCount })}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 p-4">
            {isLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-14 w-full animate-pulse rounded bg-gray-100 dark:bg-slate-800"
                  />
                ))}
              </div>
            ) : arr.length === 0 ? (
              <div className="px-4 py-12 text-center text-sm text-gray-400">
                {t('reports.noMatchingDays')}
              </div>
            ) : (
              arr.map((g) => {
                const isOpen = expandedDate === g.date;
                return (
                  <div
                    key={g.date}
                    className="rounded-lg border border-gray-200 dark:border-slate-800"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedDate(isOpen ? null : g.date)}
                      className="flex w-full items-center justify-between gap-3 rounded-t-lg bg-gray-50 p-4 text-left transition-colors hover:bg-gray-100 dark:bg-slate-900 dark:hover:bg-slate-800"
                    >
                      <div className="flex items-center gap-3">
                        {isOpen ? (
                          <ChevronDown className="h-4 w-4 text-blue-600" />
                        ) : (
                          <ChevronRight className="h-4 w-4 text-gray-400" />
                        )}
                        <span className="text-sm font-semibold text-gray-900 dark:text-slate-100">
                          {g.date}
                        </span>
                        <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">
                          {t('reports.receiptCount', { count: g.count })}
                        </span>
                      </div>
                      <div className="flex items-center gap-6 text-sm">
                        <div>
                          <span className="text-xs text-gray-500">{t('reports.foreignLabel')} </span>
                          <span className="font-mono font-medium">
                            {g.totalForeign.toFixed(2)}
                          </span>
                        </div>
                        <div>
                          <span className="text-xs text-gray-500">IQD: </span>
                          <span className="font-mono font-semibold text-gray-900 dark:text-slate-100">
                            {formatCurrency(g.totalTry, CurrencyCode.IQD)}
                          </span>
                        </div>
                      </div>
                    </button>
                    {isOpen && (
                      <div className="overflow-x-auto border-t border-gray-200 bg-white dark:border-slate-800 dark:bg-slate-950">
                        <table className="w-full">
                          <thead>
                            <tr className="border-b border-gray-100 bg-gray-50 dark:border-slate-800">
                              <th className="px-4 py-2 text-left text-xs font-semibold text-gray-600">
                                {t('reports.time')}
                              </th>
                              <th className="px-4 py-2 text-left text-xs font-semibold text-gray-600">
                                {t('vezne.receiptNo')}
                              </th>
                              <th className="px-4 py-2 text-left text-xs font-semibold text-gray-600">
                                {t('reports.tip')}
                              </th>
                              <th className="px-4 py-2 text-left text-xs font-semibold text-gray-600">
                                {t('reports.fx')}
                              </th>
                              <th className="px-4 py-2 text-right text-xs font-semibold text-gray-600">
                                {t('reports.quantity')}
                              </th>
                              <th className="px-4 py-2 text-right text-xs font-semibold text-gray-600">
                                {t('common.rate')}
                              </th>
                              <th className="px-4 py-2 text-right text-xs font-semibold text-gray-600">
                                IQD
                              </th>
                              <th className="px-4 py-2 text-left text-xs font-semibold text-gray-600">
                                {t('common.user')}
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {g.items.length === 0 ? (
                              <tr>
                                <td
                                  colSpan={8}
                                  className="px-4 py-6 text-center text-sm text-gray-400"
                                >
                                  {t('reports.noTxnsThisDay')}
                                </td>
                              </tr>
                            ) : (
                              g.items.map((i) => (
                                <tr
                                  key={i.id}
                                  className="border-b border-gray-100 hover:bg-gray-50 dark:border-slate-800 dark:hover:bg-slate-800/50"
                                >
                                  <td className="px-4 py-2 font-mono text-xs text-gray-600 dark:text-slate-400">
                                    {formatTime(i.receiptDate)}
                                  </td>
                                  <td className="px-4 py-2 font-mono text-sm font-medium text-gray-900 dark:text-slate-100">
                                    {i.receiptNo}
                                  </td>
                                  <td className="px-4 py-2">
                                    {i.receiptType === 'BUY' ? (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                                        <TrendingDown className="h-3 w-3" />
                                        {t('reports.buyAbbr')}
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-xs font-medium text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">
                                        <TrendingUp className="h-3 w-3" />
                                        {t('reports.sellAbbr')}
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-4 py-2">
                                    <span className="inline-flex items-center rounded-md border border-gray-200 px-2 py-0.5 font-mono text-xs font-semibold dark:border-slate-700">
                                      {i.currencyCode}
                                    </span>
                                  </td>
                                  <td className="px-4 py-2 text-right font-mono text-sm">
                                    {Number(i.foreignAmount).toFixed(2)}
                                  </td>
                                  <td className="px-4 py-2 text-right font-mono text-sm text-gray-600">
                                    {Number(i.rate).toFixed(4)}
                                  </td>
                                  <td className="px-4 py-2 text-right font-mono text-sm font-semibold">
                                    {formatCurrency(Number(i.tryAmount), CurrencyCode.IQD, 'tr')}
                                  </td>
                                  <td className="px-4 py-2 text-sm text-gray-700 dark:text-slate-300">
                                    {i.user?.fullName ?? '—'}
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
