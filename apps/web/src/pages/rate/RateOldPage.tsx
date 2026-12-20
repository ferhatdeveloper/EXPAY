import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Clock, Filter, RefreshCw, History } from 'lucide-react';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { StatCard } from '@/components/ui/stat-card';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { formatDateForBranch } from '@/lib/format';
import { CURRENCY_META, CurrencyCode } from '@doviz/shared';
import { useBranchId } from '@/hooks/use-branch-id';

interface RateRow {
  id: string;
  currencyCode: string;
  rateType: string;
  buyRate: string;
  sellRate: string;
  effectiveAt: string;
  note: string | null;
  user?: { fullName: string } | null;
}

const rateTypeVariant: Record<string, string> = {
  RAW_FREE: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  FREE: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  CLOSING: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300',
  MANUAL: 'bg-gray-100 text-gray-700 dark:bg-slate-800 dark:text-slate-300',
};

const inputClass =
  'w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white';

export function RateOldPage() {
  const { t } = useTranslation();
  const branchId = useBranchId()!;
  const user = useAuthStore((s) => s.user);
  const country =
    (user as unknown as { branch?: { country?: string } })?.branch?.country === 'IQ' ? 'IQ' : 'TR';

  const rateTypeLabel = (type: string) => {
    if (type === 'RAW_FREE') return t('rate.typeRawFree');
    if (type === 'FREE') return t('rate.typeFree');
    if (type === 'CLOSING') return t('rate.typeClosing');
    if (type === 'MANUAL') return t('rate.manual');
    return type;
  };

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [rateType, setRateType] = useState('');
  const [currencyCode, setCurrencyCode] = useState('');

  const { data = { items: [], total: 0 } } = useQuery({
    queryKey: ['old-rates', branchId, startDate, endDate, rateType, currencyCode],
    queryFn: () =>
      api
        .get('/exchange-rates', {
          params: {
            branchId,
            startDate,
            endDate,
            rateType: rateType || undefined,
            currencyCode: currencyCode || undefined,
            pageSize: 200,
          },
        })
        .then((r) => r.data),
  });

  const items = (data.items as RateRow[]) ?? [];

  const stats = {
    total: items.length,
    free: items.filter((i) => i.rateType === 'FREE').length,
    raw: items.filter((i) => i.rateType === 'RAW_FREE').length,
    closing: items.filter((i) => i.rateType === 'CLOSING').length,
  };

  const decimalsFor = (code: string) => CURRENCY_META[code as CurrencyCode]?.decimalDigits ?? 4;

  return (
    <div className="-mx-3 -my-3 min-h-[calc(100dvh-3.5rem)] bg-gray-50 dark:bg-slate-950 sm:-mx-4 sm:-my-4 lg:-mx-6 lg:-my-6">
      <div className="border-b bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="px-3 py-3 sm:px-6 sm:py-4">
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-gray-900 dark:text-slate-50">
            <Clock className="h-6 w-6 text-blue-600" />
            {t('rate.old')}
          </h1>
          <p className="mt-1 text-sm text-gray-600 dark:text-slate-400">
            {t('rate.oldSubtitle')}
          </p>
        </div>
      </div>

      <div className="space-y-4 p-3 sm:space-y-6 sm:p-4 lg:p-6">
        {/* Filters */}
        <Card className="bg-white dark:bg-slate-900 rounded-lg shadow-sm border border-gray-200 dark:border-slate-800">
          <CardHeader className="border-b border-gray-200 dark:border-slate-800 p-4">
            <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
              <Filter className="h-5 w-5 text-blue-600" />
              {t('common.filters')}
            </CardTitle>
            <CardDescription className="text-gray-600 dark:text-slate-400">
              {t('rate.oldFilterHint')}
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
              <div className="space-y-2">
                <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.from')}</Label>
                <Input
                  type="date"
                  className={inputClass}
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.to')}</Label>
                <Input
                  type="date"
                  className={inputClass}
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.type')}</Label>
                <select value={rateType} onChange={(e) => setRateType(e.target.value)} className={inputClass}>
                  <option value="">{t('common.all')}</option>
                  <option value="RAW_FREE">{t('rate.typeRawFree')}</option>
                  <option value="FREE">{t('rate.typeFree')}</option>
                  <option value="CLOSING">{t('rate.typeClosing')}</option>
                  <option value="MANUAL">{t('rate.manual')}</option>
                </select>
              </div>
              <div className="space-y-2">
                <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.fx')}</Label>
                <Input
                  className={inputClass}
                  value={currencyCode}
                  onChange={(e) => setCurrencyCode(e.target.value.toUpperCase())}
                  placeholder="USD"
                  maxLength={4}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Stats */}
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <StatCard
            title={t('rate.totalRecords')}
            value={String(stats.total)}
            icon={<History className="h-5 w-5" />}
            tone="blue"
          />
          <StatCard
            title={t('rate.free')}
            value={String(stats.free)}
            icon={<RefreshCw className="h-5 w-5" />}
            tone="emerald"
          />
          <StatCard
            title={t('rate.typeRawFree')}
            value={String(stats.raw)}
            icon={<Clock className="h-5 w-5" />}
            tone="amber"
          />
          <StatCard
            title={t('rate.typeClosing')}
            value={String(stats.closing)}
            icon={<Clock className="h-5 w-5" />}
            tone="violet"
          />
        </div>

        {/* Table */}
        <Card className="bg-white dark:bg-slate-900 rounded-lg shadow-sm border border-gray-200 dark:border-slate-800">
          <CardHeader className="border-b border-gray-200 dark:border-slate-800 p-4">
            <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
              <History className="h-5 w-5 text-blue-600" />
              {t('rate.history')}
            </CardTitle>
            <CardDescription className="text-gray-600 dark:text-slate-400">
              {t('rate.recordsListed', { count: stats.total })}
            </CardDescription>
          </CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200 dark:bg-slate-900 dark:border-slate-800">
                  <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400 font-semibold">
                    {t('common.date')}
                  </th>
                  <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400 font-semibold">
                    {t('common.fx')}
                  </th>
                  <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400 font-semibold">
                    {t('common.type')}
                  </th>
                  <th className="px-4 py-3 text-right text-xs text-gray-600 dark:text-slate-400 font-semibold">
                    {t('rate.buy')}
                  </th>
                  <th className="px-4 py-3 text-right text-xs text-gray-600 dark:text-slate-400 font-semibold">
                    {t('rate.sell')}
                  </th>
                  <th className="px-4 py-3 text-right text-xs text-gray-600 dark:text-slate-400 font-semibold">
                    {t('rate.spreadPct')}
                  </th>
                  <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400 font-semibold">
                    {t('common.user')}
                  </th>
                  <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400 font-semibold">
                    {t('common.note')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-12 text-center text-gray-400 text-sm">
                      {t('rate.noMatchingRecords')}
                    </td>
                  </tr>
                ) : (
                  items.map((r) => {
                    const buy = Number(r.buyRate);
                    const sell = Number(r.sellRate);
                    const pct = buy ? ((sell - buy) / buy) * 100 : 0;
                    return (
                      <tr
                        key={r.id}
                        className="border-b border-gray-100 hover:bg-gray-50 cursor-pointer transition-colors dark:border-slate-800 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-4 py-3 text-sm text-gray-700 dark:text-slate-300">
                          {formatDateForBranch(r.effectiveAt, country)}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant="outline" className="font-mono">
                            {r.currencyCode}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                              rateTypeVariant[r.rateType] ?? ''
                            }`}
                          >
                            {rateTypeLabel(r.rateType)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-semibold text-emerald-600">
                          {buy.toFixed(decimalsFor(r.currencyCode))}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-semibold text-rose-600">
                          {sell.toFixed(decimalsFor(r.currencyCode))}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-sm text-gray-600 dark:text-slate-400">
                          {buy ? `%${pct.toFixed(2)}` : '-'}
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-700 dark:text-slate-300">
                          {r.user?.fullName ?? '-'}
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-500">{r.note ?? '-'}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}
