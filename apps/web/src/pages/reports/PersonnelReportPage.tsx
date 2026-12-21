import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import {
  Users,
  FileText,
  FileSpreadsheet,
  Printer,
  FileDown,
  UserCheck,
  Activity,
  Coins,
  Filter,
  Search,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { exportToCSV, exportToExcel, printHtml } from '@/components/shared/exporters';
import {  formatCurrency, currentNumberLocale  } from '@/lib/format';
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

interface P {
  id?: string;
  userId: string;
  fullName: string;
  username?: string;
  vezneCode?: string;
  transactionCount?: number;
  count?: number;
  totalVolume?: number;
  totalTry?: number;
  totalForeign?: number;
  grossProfit?: number;
}

const num = (v: unknown, fallback = 0): number => {
  if (v == null) return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

const safeStr = (v: unknown, fallback = ''): string =>
  v == null ? fallback : String(v);

export function PersonnelReportPage() {
  const { t } = useTranslation();
  const { branchId, setBranchId, canQueryAll } = useReportBranch(true);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [userId, setUserId] = useState('');
  const [search, setSearch] = useState('');

  const { data: items = [], isLoading } = useQuery({
    queryKey: ['report-personnel', branchId, startDate, endDate, userId],
    queryFn: () =>
      api
        .get('/reports/personnel', {
          params: { branchId: branchId || undefined, startDate, endDate, userId: userId || undefined },
        })
        .then((r) => r.data?.items ?? r.data ?? []),
  });

  const arr = items as P[];

  const filtered = useMemo(() => {
    if (!search) return arr;
    const q = search.toLowerCase();
    return arr.filter(
      (p) =>
        (p.fullName ?? '').toLowerCase().includes(q) ||
        (p.username ?? '').toLowerCase().includes(q) ||
        (p.vezneCode ?? '').toLowerCase().includes(q),
    );
  }, [arr, search]);

  const stats = useMemo(() => {
    const total = arr.length;
    const totalTransactions = arr.reduce(
      (acc, p) => acc + num(p.transactionCount ?? p.count),
      0,
    );
    const totalVolume = arr.reduce(
      (acc, p) => acc + num(p.totalVolume ?? p.totalTry),
      0,
    );
    const mostActive = arr.length
      ? [...arr].sort(
          (a, b) =>
            num(b.transactionCount ?? b.count) - num(a.transactionCount ?? a.count),
        )[0]
      : undefined;
    return { total, totalTransactions, totalVolume, mostActive };
  }, [arr]);

  const exportColumns = [
    { key: 'fullName' as const, header: t('reports.staff') },
    { key: 'username' as const, header: t('common.username') },
    { key: 'vezneCode' as const, header: t('reports.commissionVezne') },
    { key: 'transactionCount' as const, header: t('dashboard.transactions') },
    { key: 'totalVolume' as const, header: t('reports.totalVolume') },
    { key: 'grossProfit' as const, header: t('reports.grossProfit') },
  ];

  const handlePrint = () => {
    const rows = filtered
      .map(
        (p) =>
          `<tr><td>${safeStr(p.fullName)}</td><td>${safeStr(p.vezneCode, '-')}</td><td>${num(p.transactionCount ?? p.count)}</td><td>${num(p.totalVolume ?? p.totalTry).toFixed(2)}</td><td>${num(p.grossProfit).toFixed(2)}</td></tr>`,
      )
      .join('');
    const html = `<h2>${t('reports.personnel')}</h2><table border="1" cellpadding="6" cellspacing="0"><thead><tr><th>${t('reports.staff')}</th><th>${t('reports.commissionVezne')}</th><th>${t('dashboard.transactionsCount')}</th><th>${t('reports.volume')}</th><th>${t('reports.grossProfit')}</th></tr></thead><tbody>${rows}</tbody></table>`;
    printHtml(t('reports.staff'), html);
  };

  return (
    <div className="-mx-3 -my-3 min-h-[calc(100dvh-3.5rem)] bg-gray-50 p-3 dark:bg-slate-950 sm:-mx-4 sm:-my-4 sm:p-4 lg:-mx-6 lg:-my-6 lg:p-6">
      <div className="mx-auto max-w-[1600px] space-y-6">
        <ReportBranchSelect value={branchId} onChange={setBranchId} allowAll={canQueryAll} />
        {/* HEADER */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900 dark:text-slate-50">
              <Users className="h-6 w-6 text-blue-600" />
              {t('reports.personnel')}
            </h1>
            <p className="mt-1 text-sm text-gray-600 dark:text-slate-400">
              {t('reports.personnelDesc')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="bg-gray-100 text-gray-700 hover:bg-gray-200"
              onClick={() =>
                exportToExcel('personel-raporu', filtered as never, exportColumns as never)
              }
            >
              <FileSpreadsheet className="mr-2 h-4 w-4" /> Excel
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="bg-gray-100 text-gray-700 hover:bg-gray-200"
              onClick={() => exportToCSV('personel-raporu', filtered as never)}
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
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Card className="border-gray-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <CardContent className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100 dark:bg-blue-900/40">
                  <Users className="h-5 w-5 text-blue-600" />
                </div>
              </div>
              <div className="mb-1 text-2xl font-bold text-gray-900 dark:text-slate-50">
                {stats.total.toLocaleString(currentNumberLocale())}
              </div>
              <div className="text-sm text-gray-600 dark:text-slate-400">{t('admin.totalUsers')}</div>
              <div className="mt-2 text-xs text-blue-600">{t('reports.activePersonnel')}</div>
            </CardContent>
          </Card>
          <Card className="border-gray-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <CardContent className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-100 dark:bg-emerald-900/40">
                  <UserCheck className="h-5 w-5 text-emerald-600" />
                </div>
              </div>
              <div className="mb-1 text-2xl font-bold text-gray-900 dark:text-slate-50">
                {stats.mostActive?.fullName ?? '—'}
              </div>
              <div className="text-sm text-gray-600 dark:text-slate-400">{t('reports.mostActivePersonnel')}</div>
              <div className="mt-2 text-xs text-emerald-600">
                {stats.mostActive
                  ? `${num(stats.mostActive.transactionCount ?? stats.mostActive.count)} ${t('reports.commissionTxns')}`
                  : t('common.noData')}
              </div>
            </CardContent>
          </Card>
          <Card className="border-gray-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <CardContent className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-violet-100 dark:bg-violet-900/40">
                  <Activity className="h-5 w-5 text-violet-600" />
                </div>
              </div>
              <div className="mb-1 text-2xl font-bold text-gray-900 dark:text-slate-50">
                {stats.totalTransactions.toLocaleString(currentNumberLocale())}
              </div>
              <div className="text-sm text-gray-600 dark:text-slate-400">{t('reports.totalTransactions')}</div>
              <div className="mt-2 text-xs text-violet-600">
                {formatCurrency(stats.totalVolume, CurrencyCode.IQD)} {t('reports.volume')}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* FILTERS */}
        <Card className="border-gray-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <CardHeader className="border-b border-gray-200 dark:border-slate-800">
            <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
              <Filter className="h-4 w-4 text-blue-600" />
              {t('common.filters')}
            </CardTitle>
            <CardDescription>{t('reports.personnelFilterHint')}</CardDescription>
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

        {/* TABLE */}
        <Card className="border-gray-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <CardHeader className="border-b border-gray-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
                  <Coins className="h-4 w-4 text-blue-600" />
                  {t('reports.personnelPerformance')}
                </CardTitle>
                <CardDescription>{t('reports.personnelSummary', { count: filtered.length })}</CardDescription>
              </div>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <Input
                  placeholder={t('reports.searchPersonnel')}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-10 w-full bg-gray-50 pl-9 lg:h-9 lg:w-64"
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
                      {t('common.user')}
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 dark:text-slate-400">
                      {t('reports.commissionVezne')}
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 dark:text-slate-400">
                      {t('dashboard.transactions')}
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 dark:text-slate-400">
                      {t('reports.totalVolume')}
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 dark:text-slate-400">
                      {t('reports.grossProfit')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-12 text-center text-sm text-gray-400"
                      >
                        {t('reports.noMatchingStaff')}
                      </td>
                    </tr>
                  ) : (
                    filtered.map((p) => {
                      const txCount = num(p.transactionCount ?? p.count);
                      const volume = num(p.totalVolume ?? p.totalTry);
                      const profit = num(p.grossProfit);
                      const initials = safeStr(p.fullName)
                        .split(' ')
                        .filter(Boolean)
                        .map((s) => s[0])
                        .slice(0, 2)
                        .join('')
                        .toUpperCase() || '?';
                      return (
                      <tr
                        key={p.id ?? p.userId}
                        className="cursor-pointer border-b border-gray-100 transition-colors hover:bg-gray-50 dark:border-slate-800 dark:hover:bg-slate-800/50"
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-violet-600 text-xs font-bold text-white">
                              {initials}
                            </div>
                            <div>
                              <div className="text-sm font-medium text-gray-900 dark:text-slate-100">
                                {safeStr(p.fullName)}
                              </div>
                              {p.username && (
                                <div className="font-mono text-xs text-gray-500">
                                  @{p.username}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          {p.vezneCode ? (
                            <span className="inline-flex items-center rounded-md border border-gray-200 px-2 py-0.5 font-mono text-xs font-semibold dark:border-slate-700">
                              {p.vezneCode}
                            </span>
                          ) : (
                            <span className="text-xs text-gray-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-sm font-semibold text-gray-900 dark:text-slate-100">
                          {txCount.toLocaleString(currentNumberLocale())}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-sm text-gray-700 dark:text-slate-300">
                          {formatCurrency(volume, CurrencyCode.IQD)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-sm font-semibold text-emerald-600">
                          {formatCurrency(profit, CurrencyCode.IQD)}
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
    </div>
  );
}
