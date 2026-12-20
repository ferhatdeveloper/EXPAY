import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  SendHorizontal,
  ArrowLeft,
  Loader2,
  CheckCircle2,
  XCircle,
  Banknote,
  User,
  Building2,
  Calendar,
  Hash,
  Coins,
  Receipt,
  Activity,
  MapPin,
  Phone,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/PageHeader';
import { PageShell } from '@/components/ui/page-shell';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { api } from '@/lib/api';
import { formatNumber, formatDateTime } from '@/lib/format';

type TransferStatus = 'DRAFT' | 'POSTED' | 'PAID_OUT' | 'CANCELLED' | 'REFUNDED';
type TransferChannel = 'CASH_PICKUP' | 'BANK_ACCOUNT' | 'WALLET';

interface TransferDetail {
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
  pickupCode?: string | null;
  createdAt: string;
  notes?: string | null;
  sender?: { id: string; fullName: string; phone?: string | null; code?: string | null } | null;
  receiver?: {
    id?: string;
    fullName: string;
    phone?: string | null;
    country?: string | null;
    city?: string | null;
    address?: string | null;
    bankName?: string | null;
    iban?: string | null;
    walletId?: string | null;
    pickupCode?: string | null;
  } | null;
  branch?: { id: string; code: string; name: string } | null;
  payoutBranch?: { id: string; code: string; name: string } | null;
  user?: { id: string; fullName: string; username: string } | null;
  kyc?: {
    type: string;
    number: string;
    imageBase64?: string | null;
  } | null;
  voucherLines?: Array<{
    id: string;
    accountCode?: string;
    accountName?: string;
    debit?: string;
    credit?: string;
    currency?: string;
    description?: string;
  }> | null;
  linkedTransactions?: Array<{
    id: string;
    type: string;
    amount: string;
    currency: string;
    createdAt: string;
    description?: string | null;
  }> | null;
}

const STATUS_TONE: Record<TransferStatus, { labelKey: string; cls: string }> = {
  DRAFT: { labelKey: 'transfer.status.DRAFT', cls: 'bg-gray-100 text-gray-700 dark:bg-slate-800 dark:text-slate-300' },
  POSTED: { labelKey: 'transfer.status.POSTED', cls: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300' },
  PAID_OUT: { labelKey: 'transfer.status.PAID_OUT', cls: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300' },
  CANCELLED: { labelKey: 'transfer.status.CANCELLED', cls: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300' },
  REFUNDED: { labelKey: 'transfer.status.REFUNDED', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' },
};

export function TransferDetailPage() {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();

  const [cancelModal, setCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  const transferQ = useQuery({
    queryKey: ['money-transfer-detail', id],
    queryFn: () => api.get(`/money-transfer/${id}`).then((r) => r.data as TransferDetail),
    enabled: !!id,
  });

  const postM = useMutation({
    mutationFn: () => api.post(`/money-transfer/${id}/post`).then((r) => r.data),
    onSuccess: () => {
      toast.success(t('transfer.postedToast'));
      queryClient.invalidateQueries({ queryKey: ['money-transfer-detail', id] });
      queryClient.invalidateQueries({ queryKey: ['money-transfer'] });
    },
    onError: (e: any) => toast.error(e?.response?.data?.message ?? t('transfer.postFailed')),
  });

  const payOutM = useMutation({
    mutationFn: () => api.post(`/money-transfer/${id}/pay-out`).then((r) => r.data),
    onSuccess: () => {
      toast.success(t('transfer.payoutSuccess'));
      queryClient.invalidateQueries({ queryKey: ['money-transfer-detail', id] });
      queryClient.invalidateQueries({ queryKey: ['money-transfer'] });
    },
    onError: (e: any) => toast.error(e?.response?.data?.message ?? t('transfer.payoutFailed')),
  });

  const cancelM = useMutation({
    mutationFn: (reason: string) => api.post(`/money-transfer/${id}/cancel`, { reason }).then((r) => r.data),
    onSuccess: () => {
      toast.success(t('transfer.cancelledToast'));
      queryClient.invalidateQueries({ queryKey: ['money-transfer-detail', id] });
      queryClient.invalidateQueries({ queryKey: ['money-transfer'] });
      setCancelModal(false);
      setCancelReason('');
    },
    onError: (e: any) => toast.error(e?.response?.data?.message ?? t('transfer.cancelFailed')),
  });

  if (transferQ.isLoading) {
    return (
      <PageShell>
        <div className="flex items-center justify-center p-12">
          <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
        </div>
      </PageShell>
    );
  }

  if (!transferQ.data) {
    return (
      <PageShell>
        <PageHeader title={t('transfer.notFound')} icon={SendHorizontal} />
        <Link to="/transfer">
          <Button variant="outline" className="bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200">
            <ArrowLeft className="mr-2 h-4 w-4" />
            {t('transfer.backToList')}
          </Button>
        </Link>
      </PageShell>
    );
  }

  const tr = transferQ.data;
  const tone = STATUS_TONE[tr.status] ?? STATUS_TONE.DRAFT;
  const canPost = tr.status === 'DRAFT';
  const canPayOut = tr.status === 'POSTED' && tr.channel === 'CASH_PICKUP';
  const canCancel = tr.status === 'DRAFT' || tr.status === 'POSTED';

  return (
    <PageShell>
      <PageHeader
        title={tr.transferNo}
        description={`${tr.sender?.fullName ?? '-'} → ${tr.receiver?.fullName ?? '-'}`}
        icon={SendHorizontal}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/transfer">
              <Button
                variant="outline"
                size="sm"
                className="bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200"
              >
                <ArrowLeft className="mr-2 h-4 w-4" />
                {t('common.back')}
              </Button>
            </Link>
            {canPost && (
              <Button
                size="sm"
                onClick={() => postM.mutate()}
                disabled={postM.isPending}
                className="bg-blue-600 text-white hover:bg-blue-700 transition-colors"
              >
                {postM.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
                {t('transfer.post')}
              </Button>
            )}
            {canPayOut && (
              <Button
                size="sm"
                onClick={() => payOutM.mutate()}
                disabled={payOutM.isPending}
                className="bg-green-600 text-white hover:bg-green-700 transition-colors"
              >
                {payOutM.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Banknote className="mr-2 h-4 w-4" />}
                {t('transfer.payoutAction')}
              </Button>
            )}
            {canCancel && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setCancelModal(true)}
                className="bg-red-50 text-red-700 hover:bg-red-100 border-red-200"
              >
                <XCircle className="mr-2 h-4 w-4" />
                {t('transfer.cancel')}
              </Button>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-4">
          {/* Genel */}
          <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm">
            <CardHeader className="p-4 border-b border-gray-200 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
                  <SendHorizontal className="h-5 w-5 text-blue-600" />
                  {t('transfer.overview')}
                </CardTitle>
                <span className={`inline-flex items-center gap-1 px-3 py-1 rounded text-xs font-semibold ${tone.cls}`}>
                  {t(tone.labelKey as any)}
                </span>
              </div>
            </CardHeader>
            <CardContent className="p-4">
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                <Info label={t('transfer.transferNo')} value={tr.transferNo} mono />
                <Info label={t('transfer.channel')} value={t(`transfer.channel.${tr.channel}` as any, { defaultValue: tr.channel })} />
                <Info label={t('transfer.createdAt')} value={formatDateTime(tr.createdAt)} icon={<Calendar className="h-3 w-3" />} />
                <Info label={t('common.branch')} value={tr.branch?.name ?? '-'} icon={<Building2 className="h-3 w-3" />} />
                <Info label={t('transfer.payoutBranch')} value={tr.payoutBranch?.name ?? tr.branch?.name ?? '-'} icon={<Building2 className="h-3 w-3" />} />
                <Info label={t('common.user')} value={tr.user?.fullName ?? '-'} icon={<User className="h-3 w-3" />} />
                <Info
                  label={t('transfer.pickupCode')}
                  value={tr.pickupCode ?? (tr.receiver?.pickupCode ?? '-')}
                  mono
                />
              </div>
            </CardContent>
          </Card>

          {/* Gönderici */}
          <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm">
            <CardHeader className="p-4 border-b border-gray-200 dark:border-slate-800">
              <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
                <User className="h-5 w-5 text-blue-600" />
                {t('transfer.sender')}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4">
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                <Info label={t('common.name')} value={tr.sender?.fullName ?? '-'} />
                <Info label={t('common.phone')} value={tr.sender?.phone ?? '-'} icon={<Phone className="h-3 w-3" />} />
                <Info label={t('transfer.customerCode')} value={tr.sender?.code ?? '-'} mono />
              </div>
            </CardContent>
          </Card>

          {/* Alıcı */}
          <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm">
            <CardHeader className="p-4 border-b border-gray-200 dark:border-slate-800">
              <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
                <MapPin className="h-5 w-5 text-blue-600" />
                {t('transfer.receiver')}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4">
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                <Info label={t('common.name')} value={tr.receiver?.fullName ?? '-'} />
                <Info label={t('common.phone')} value={tr.receiver?.phone ?? '-'} icon={<Phone className="h-3 w-3" />} />
                <Info label={t('transfer.country')} value={tr.receiver?.country ?? '-'} />
                <Info label={t('transfer.city')} value={tr.receiver?.city ?? '-'} />
                <Info label={t('transfer.channel')} value={t(`transfer.channel.${tr.channel}` as any, { defaultValue: tr.channel })} />
                {tr.channel === 'BANK_ACCOUNT' && (
                  <>
                    <Info label={t('transfer.bank')} value={tr.receiver?.bankName ?? '-'} />
                    <Info label={t('transfer.receiverIBAN')} value={tr.receiver?.iban ?? '-'} mono />
                  </>
                )}
                {tr.channel === 'WALLET' && (
                  <Info label={t('transfer.receiverWalletId')} value={tr.receiver?.walletId ?? '-'} mono />
                )}
                {tr.channel === 'CASH_PICKUP' && (
                  <Info label={t('transfer.pickupCode')} value={tr.pickupCode ?? tr.receiver?.pickupCode ?? '-'} mono highlight />
                )}
              </div>
              {tr.receiver?.address && (
                <div className="mt-3 border-t border-gray-200 dark:border-slate-800 pt-3">
                  <p className="text-xs text-gray-500">{t('transfer.address')}</p>
                  <p className="text-sm text-gray-900 dark:text-slate-50 mt-1">{tr.receiver.address}</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Tutar */}
          <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm">
            <CardHeader className="p-4 border-b border-gray-200 dark:border-slate-800">
              <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
                <Coins className="h-5 w-5 text-blue-600" />
                {t('transfer.amount')}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4">
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                <Info
                  label={t('transfer.amount')}
                  value={`${formatNumber(Number(tr.amount), undefined, 2)} ${tr.currency}`}
                  mono
                />
                <Info
                  label={t('transfer.fixedFeeShort')}
                  value={`${formatNumber(Number(tr.feeFixed ?? 0), undefined, 2)} ${tr.currency}`}
                  mono
                />
                <Info
                  label={t('transfer.percentFeeShort')}
                  value={`%${formatNumber(Number(tr.feePercent ?? 0), undefined, 2)}`}
                  mono
                />
                <Info
                  label={t('transfer.totalFeeShort')}
                  value={`${formatNumber(Number(tr.feeTotal ?? 0), undefined, 2)} ${tr.currency}`}
                  mono
                />
                <Info
                  label={t('transfer.feeIncluded') + '?'}
                  value={tr.feeIncluded ? t('common.yes') : t('common.no')}
                />
                <Info
                  label={t('transfer.appliedRate')}
                  value={tr.appliedRate ? formatNumber(Number(tr.appliedRate), undefined, 4) : '-'}
                  mono
                />
                <Info
                  label={t('transfer.payout')}
                  value={`${formatNumber(Number(tr.payoutAmount ?? 0), undefined, 2)} ${tr.payoutCurrency}`}
                  mono
                  highlight
                />
              </div>
            </CardContent>
          </Card>

          {/* KYC */}
          <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm">
            <CardHeader className="p-4 border-b border-gray-200 dark:border-slate-800">
              <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
                <Hash className="h-5 w-5 text-blue-600" />
                {t('transfer.kyc')}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4">
              {tr.kyc ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <Info label={t('transfer.kycType')} value={tr.kyc.type} />
                    <Info label={t('transfer.kycNumber')} value={tr.kyc.number} mono />
                  </div>
                  {tr.kyc.imageBase64 && (
                    <img
                      src={tr.kyc.imageBase64}
                      alt="KYC"
                      className="mt-2 h-48 rounded border border-gray-200 dark:border-slate-700"
                    />
                  )}
                </div>
              ) : (
                <p className="text-sm text-gray-500">{t('transfer.kycMissing')}</p>
              )}
            </CardContent>
          </Card>

          {/* Notlar */}
          {tr.notes && (
            <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm">
              <CardContent className="p-4">
                <p className="text-xs text-gray-500">{t('transfer.notes')}</p>
                <p className="text-sm text-gray-900 dark:text-slate-50 mt-1">{tr.notes}</p>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Sağ kolon */}
        <div className="space-y-4">
          {/* Muhasebe */}
          <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm">
            <CardHeader className="p-4 border-b border-gray-200 dark:border-slate-800">
              <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
                <Receipt className="h-5 w-5 text-blue-600" />
                {t('transfer.accounting')}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4">
              {tr.voucherLines && tr.voucherLines.length > 0 ? (
                <div className="space-y-2">
                  {tr.voucherLines.map((l) => (
                    <div
                      key={l.id}
                      className="flex items-start justify-between gap-2 text-xs border-b border-gray-100 dark:border-slate-800 pb-2 last:border-0"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-mono text-gray-900 dark:text-slate-50">{l.accountCode}</p>
                        <p className="text-gray-500 truncate">{l.accountName ?? l.description ?? '-'}</p>
                      </div>
                      <div className="text-right whitespace-nowrap">
                        {Number(l.debit ?? 0) > 0 && (
                          <p className="font-mono text-blue-600">
                            D {formatNumber(Number(l.debit), undefined, 2)}
                          </p>
                        )}
                        {Number(l.credit ?? 0) > 0 && (
                          <p className="font-mono text-green-600">
                            C {formatNumber(Number(l.credit), undefined, 2)}
                          </p>
                        )}
                        {l.currency && (
                          <p className="text-[10px] text-gray-500">{l.currency}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-gray-500">{t('transfer.noVoucherLines')}</p>
              )}
            </CardContent>
          </Card>

          {/* Bağlı Hareketler */}
          <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm">
            <CardHeader className="p-4 border-b border-gray-200 dark:border-slate-800">
              <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
                <Activity className="h-5 w-5 text-blue-600" />
                {t('transfer.linkedTx')}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4">
              {tr.linkedTransactions && tr.linkedTransactions.length > 0 ? (
                <ol className="space-y-2">
                  {tr.linkedTransactions.map((tx) => (
                    <li
                      key={tx.id}
                      className="text-xs border-b border-gray-100 dark:border-slate-800 pb-2 last:border-0"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-gray-900 dark:text-slate-50">{tx.type}</span>
                        <span className="font-mono text-gray-700 dark:text-slate-300">
                          {formatNumber(Number(tx.amount), undefined, 2)} {tx.currency}
                        </span>
                      </div>
                      <p className="text-gray-500 mt-0.5">{formatDateTime(tx.createdAt)}</p>
                      {tx.description && (
                        <p className="text-gray-600 dark:text-slate-400 mt-0.5">{tx.description}</p>
                      )}
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-gray-500">{t('transfer.noLinkedTx')}</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Cancel Modal */}
      {cancelModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-3 sm:items-center">
          <Card className="max-h-[92dvh] w-full max-w-md overflow-y-auto bg-white shadow-xl dark:bg-slate-900">
            <CardHeader className="p-4 border-b border-gray-200 dark:border-slate-800">
              <CardTitle className="text-base text-gray-900 dark:text-slate-50">
                {t('transfer.cancel')}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 space-y-3">
              <div className="space-y-1">
                <Label className="text-xs text-gray-600 dark:text-slate-400">
                  {t('transfer.cancelReason')} *
                </Label>
                <textarea
                  rows={3}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setCancelModal(false);
                    setCancelReason('');
                  }}
                  className="bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200"
                >
                  {t('common.cancel')}
                </Button>
                <Button
                  onClick={() => {
                    if (cancelReason.trim().length < 3) {
                      toast.error(t('transfer.minReasonChars'));
                      return;
                    }
                    cancelM.mutate(cancelReason.trim());
                  }}
                  disabled={cancelM.isPending}
                  className="bg-red-600 text-white hover:bg-red-700 transition-colors"
                >
                  {cancelM.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  {t('common.confirm')}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </PageShell>
  );
}

function Info({
  label,
  value,
  mono,
  highlight,
  icon,
}: {
  label: string;
  value: string | number;
  mono?: boolean;
  highlight?: boolean;
  icon?: React.ReactNode;
}) {
  return (
    <div>
      <p className="text-xs text-gray-500 flex items-center gap-1">
        {icon}
        {label}
      </p>
      <p
        className={`mt-1 text-sm ${
          mono ? 'font-mono' : ''
        } ${highlight ? 'font-bold text-blue-700 dark:text-blue-300' : 'text-gray-900 dark:text-slate-50'}`}
      >
        {value}
      </p>
    </div>
  );
}

export default TransferDetailPage;
