import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  SendHorizontal,
  RefreshCw,
  Plus,
  Search,
  Filter,
  Eye,
  Loader2,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/PageHeader';
import { PageShell } from '@/components/ui/page-shell';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { EmptyState } from '@/components/ui/empty-state';
import { api } from '@/lib/api';
import { formatNumber, formatDateTime } from '@/lib/format';
import { useAuthStore } from '@/stores/auth-store';
import { useBranchId } from '@/hooks/use-branch-id';

type TransferStatus = 'DRAFT' | 'POSTED' | 'PAID_OUT' | 'CANCELLED' | 'REFUNDED';
type TransferChannel = 'CASH_PICKUP' | 'BANK_ACCOUNT' | 'WALLET';

interface Transfer {
  id: string;
  transferNo: string;
  status: TransferStatus;
  channel: TransferChannel;
  amount: string;
  currency: string;
  feeFixed: string;
  feePercent: string;
  feeTotal: string;
  feeIncluded: boolean;
  payoutAmount: string;
  payoutCurrency: string;
  appliedRate?: string | null;
  createdAt: string;
  sender?: { id: string; fullName: string; phone?: string | null } | null;
  receiver?: { id?: string; fullName: string; phone?: string | null; country?: string | null } | null;
  branch?: { id: string; code: string; name: string } | null;
  user?: { id: string; fullName: string; username: string } | null;
}

const STATUS_TONE: Record<TransferStatus, { labelKey: string; cls: string }> = {
  DRAFT: { labelKey: 'transfer.status.DRAFT', cls: 'bg-gray-100 text-gray-700 dark:bg-slate-800 dark:text-slate-300' },
  POSTED: { labelKey: 'transfer.status.POSTED', cls: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300' },
  PAID_OUT: { labelKey: 'transfer.status.PAID_OUT', cls: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300' },
  CANCELLED: { labelKey: 'transfer.status.CANCELLED', cls: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300' },
  REFUNDED: { labelKey: 'transfer.status.REFUNDED', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' },
};

export function TransferListPage() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const branchId = useBranchId();

  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [channel, setChannel] = useState<string>('all');
  const [status, setStatus] = useState<string>('all');
  const [search, setSearch] = useState('');

  const params = useMemo(
    () => ({
      from: from || undefined,
      to: to || undefined,
      channel: channel !== 'all' ? channel : undefined,
      status: status !== 'all' ? status : undefined,
      q: search || undefined,
      branchId,
    }),
    [from, to, channel, status, search, branchId],
  );

  const transfersQ = useQuery({
    queryKey: ['money-transfer', params],
    queryFn: () =>
      api
        .get('/money-transfer', { params })
        .then((r) => (Array.isArray(r.data) ? r.data : r.data?.items ?? []) as Transfer[]),
  });

  const transfers = transfersQ.data ?? [];

  return (
    <PageShell>
      <PageHeader
        title={t('transfer.title')}
        description={t('transfer.listSubtitle')}
        icon={SendHorizontal}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => transfersQ.refetch()}
              disabled={transfersQ.isFetching}
              className="bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200"
            >
              <RefreshCw className={`mr-2 h-4 w-4 ${transfersQ.isFetching ? 'animate-spin' : ''}`} />
              {t('common.refresh')}
            </Button>
            <Link to="/transfer/new">
              <Button size="sm" className="bg-blue-600 text-white hover:bg-blue-700 transition-colors">
                <Plus className="mr-2 h-4 w-4" />
                {t('transfer.new')}
              </Button>
            </Link>
          </div>
        }
      />

      {/* Filters */}
      <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm">
        <CardHeader className="p-4 border-b border-gray-200 dark:border-slate-800">
          <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
            <Filter className="h-5 w-5 text-blue-600" />
            {t('common.filters')}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
            <div className="space-y-1">
              <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.from')}</Label>
              <Input
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.to')}</Label>
              <Input
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-gray-600 dark:text-slate-400">{t('transfer.channel')}</Label>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value)}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
              >
                <option value="all">{t('common.all')}</option>
                <option value="CASH_PICKUP">{t('transfer.channel.CASH_PICKUP')}</option>
                <option value="BANK_ACCOUNT">{t('transfer.channel.BANK_ACCOUNT')}</option>
                <option value="WALLET">{t('transfer.channel.WALLET')}</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.status')}</Label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
              >
                <option value="all">{t('common.all')}</option>
                <option value="DRAFT">{t('transfer.status.DRAFT')}</option>
                <option value="POSTED">{t('transfer.status.POSTED')}</option>
                <option value="PAID_OUT">{t('transfer.status.PAID_OUT')}</option>
                <option value="CANCELLED">{t('transfer.status.CANCELLED')}</option>
                <option value="REFUNDED">{t('transfer.status.REFUNDED')}</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.search')}</Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <Input
                  placeholder={t('transfer.searchPlaceholder')}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-8 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Table */}
      <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm">
        <CardHeader className="p-4 border-b border-gray-200 dark:border-slate-800">
          <CardTitle className="flex items-center justify-between text-base text-gray-900 dark:text-slate-50">
            <span className="flex items-center gap-2">
              <SendHorizontal className="h-5 w-5 text-blue-600" />
              {t('transfer.title')}
            </span>
            <span className="text-xs font-mono text-gray-500 dark:text-slate-400">
              {transfers.length} {t('common.total').toLowerCase()}
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {transfersQ.isLoading ? (
            <div className="flex items-center justify-center p-12">
              <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
            </div>
          ) : transfers.length === 0 ? (
            <EmptyState
              title={t('common.noData')}
              description={t('transfer.emptyDesc')}
              icon={SendHorizontal}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200 dark:bg-slate-900/40 dark:border-slate-800">
                    <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400">{t('transfer.transferNo')}</th>
                    <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400">{t('transfer.sender')}</th>
                    <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400">{t('transfer.receiver')}</th>
                    <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400">{t('transfer.channel')}</th>
                    <th className="px-4 py-3 text-right text-xs text-gray-600 dark:text-slate-400">{t('transfer.amount')}</th>
                    <th className="px-4 py-3 text-right text-xs text-gray-600 dark:text-slate-400">{t('transfer.fee')}</th>
                    <th className="px-4 py-3 text-right text-xs text-gray-600 dark:text-slate-400">{t('transfer.payout')}</th>
                    <th className="px-4 py-3 text-center text-xs text-gray-600 dark:text-slate-400">{t('common.status')}</th>
                    <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400">{t('common.date')}</th>
                    <th className="px-4 py-3 text-right text-xs text-gray-600 dark:text-slate-400">{t('common.actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {transfers.map((tr) => {
                    const tone = STATUS_TONE[tr.status] ?? STATUS_TONE.DRAFT;
                    return (
                      <tr
                        key={tr.id}
                        className="border-b border-gray-100 dark:border-slate-800 hover:bg-gray-50 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="px-4 py-3 font-mono text-sm font-semibold text-gray-900 dark:text-slate-50">
                          {tr.transferNo}
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-sm font-medium text-gray-900 dark:text-slate-50">
                            {tr.sender?.fullName ?? '-'}
                          </div>
                          {tr.sender?.phone && (
                            <div className="text-xs text-gray-500">{tr.sender.phone}</div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-sm font-medium text-gray-900 dark:text-slate-50">
                            {tr.receiver?.fullName ?? '-'}
                          </div>
                          <div className="text-xs text-gray-500">
                            {tr.receiver?.country ?? '-'}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-gray-700 dark:text-slate-300">
                          {t(`transfer.channel.${tr.channel}` as any, { defaultValue: tr.channel })}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-sm font-semibold text-gray-900 dark:text-slate-50">
                          {formatNumber(Number(tr.amount), undefined, 2)} {tr.currency}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-sm text-gray-700 dark:text-slate-300">
                          {formatNumber(Number(tr.feeTotal ?? 0), undefined, 2)} {tr.currency}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-sm font-semibold text-green-700 dark:text-green-400">
                          {formatNumber(Number(tr.payoutAmount ?? 0), undefined, 2)} {tr.payoutCurrency}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-semibold ${tone.cls}`}
                          >
                            {t(tone.labelKey as any, { defaultValue: tr.status })}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-gray-600 dark:text-slate-400">
                          {formatDateTime(tr.createdAt)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Link to={`/transfer/${tr.id}`}>
                            <Button
                              variant="outline"
                              size="sm"
                              className="bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200"
                            >
                              <Eye className="mr-1.5 h-3.5 w-3.5" />
                              {t('common.view')}
                            </Button>
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </PageShell>
  );
}

export default TransferListPage;
