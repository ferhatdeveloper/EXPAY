import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  SendHorizontal,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Calculator,
  User,
  UserPlus,
  Building2,
  MapPin,
  Phone,
  Hash,
  Coins,
  Wallet,
  Banknote,
  Upload,
  X,
  Loader2,
  Eye,
  ChevronDown,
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
import { formatNumber } from '@/lib/format';
import { useBranchId } from '@/hooks/use-branch-id';
import { IdCameraScanner } from '@/components/shared/IdCameraScanner';

type Channel = 'CASH_PICKUP' | 'BANK_ACCOUNT' | 'WALLET';
type KycType = 'PASSPORT' | 'ID_CARD' | 'DRIVER_LICENSE' | '';

interface CustomerLite {
  id: string;
  code: string;
  fullName: string;
  phone?: string | null;
  email?: string | null;
  branchId?: string;
}

interface Branch {
  id: string;
  code: string;
  name: string;
}

interface KycData {
  type: KycType;
  number: string;
  imageBase64?: string | null;
  imageName?: string | null;
}

interface WizardState {
  // Step 1 - Sender
  senderId: string | null;
  senderName: string;
  senderPhone: string;
  senderCountry: string;
  branchId: string | null;
  payoutBranchId: string | null;
  // Quick customer create modal
  quickCustomer: { open: boolean; fullName: string; phone: string; country: string };
  // Step 2 - Receiver
  receiverName: string;
  receiverPhone: string;
  receiverCountry: string;
  receiverCity: string;
  receiverAddress: string;
  channel: Channel;
  bankName: string;
  iban: string;
  walletId: string;
  pickupCode: string; // CASH_PICKUP için (otomatik)
  notes: string;
  // Step 3 - Amount
  currency: string;
  amount: string; // string input
  feeFixed: string;
  feePercent: string;
  feeExpected: string; // olması gereken (kural hesabı)
  feeTotal: string; // alınan (elle değiştirilebilir)
  payoutAmount: string;
  payoutCurrency: string;
  appliedRate: string;
  // Step 4 - Fee config
  feeIncluded: boolean; // true=içinden, false=haricen
  feeManuallyEdited: boolean; // kullanıcı alınan tutarı değiştirdi mi
  // Step 5 - KYC
  kyc: KycData;
}

const COUNTRIES = [
  { code: 'IQ', nameKey: 'admin.countryIQ' },
  { code: 'TR', nameKey: 'admin.countryTR' },
  { code: 'DE', nameKey: 'transfer.countryDE' },
  { code: 'GB', nameKey: 'transfer.countryGB' },
  { code: 'US', nameKey: 'transfer.countryUS' },
  { code: 'SE', nameKey: 'transfer.countrySE' },
  { code: 'SY', nameKey: 'transfer.countrySY' },
  { code: 'IR', nameKey: 'transfer.countryIR' },
];

const CURRENCIES = ['USD', 'EUR', 'IQD', 'GBP', 'SAR', 'AED'];

function pickRandomPickupCode(): string {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 8; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

export function TransferNewPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const branchId = useBranchId() ?? null;

  const [step, setStep] = useState(1);
  const [senderSearch, setSenderSearch] = useState('');
  const [senderOpen, setSenderOpen] = useState(false);
  const [state, setState] = useState<WizardState>({
    senderId: null,
    senderName: '',
    senderPhone: '',
    senderCountry: '',
    branchId,
    payoutBranchId: branchId,
    quickCustomer: { open: false, fullName: '', phone: '', country: 'IQ' },
    receiverName: '',
    receiverPhone: '',
    receiverCountry: 'IQ',
    receiverCity: '',
    receiverAddress: '',
    channel: 'CASH_PICKUP',
    bankName: '',
    iban: '',
    walletId: '',
    pickupCode: pickRandomPickupCode(),
    notes: '',
    currency: 'USD',
    amount: '',
    feeFixed: '0',
    feePercent: '0',
    feeExpected: '0',
    feeTotal: '0',
    payoutAmount: '0',
    payoutCurrency: 'IQD',
    appliedRate: '1',
    feeIncluded: false,
    feeManuallyEdited: false,
    kyc: { type: '', number: '', imageBase64: null, imageName: null },
  });

  useEffect(() => {
    if (!branchId) return;
    setState((s) => ({ ...s, branchId, payoutBranchId: branchId }));
  }, [branchId]);

  // Customers list for sender select
  const customersQ = useQuery({
    queryKey: ['customers', branchId],
    queryFn: () =>
      api
        .get('/customers')
        .then((r) => (Array.isArray(r.data) ? r.data : r.data?.items ?? []) as CustomerLite[]),
    enabled: !!branchId,
  });

  const branchesQ = useQuery({
    queryKey: ['branches-all'],
    queryFn: () =>
      api
        .get('/branches')
        .then((r) => (Array.isArray(r.data) ? r.data : r.data?.items ?? []) as Branch[]),
  });

  // Quick customer create
  const quickCreate = useMutation({
    mutationFn: (payload: { fullName: string; phone: string; country: string }) =>
      api.post('/customers', { ...payload, branchId }).then((r) => r.data as CustomerLite),
    onSuccess: (created) => {
      toast.success(t('transfer.customerCreated'));
      queryClient.invalidateQueries({ queryKey: ['customers', branchId] });
      setState((s) => ({
        ...s,
        senderId: created.id,
        senderName: created.fullName,
        senderPhone: created.phone ?? '',
        quickCustomer: { open: false, fullName: '', phone: '', country: 'IQ' },
      }));
    },
    onError: (e: any) => toast.error(e?.response?.data?.message ?? t('transfer.customerCreateFailed')),
  });

  // Fee calculate
  const calcFee = useMutation({
    mutationFn: (payload: {
      amount: number;
      currencyCode: string;
      channel: Channel;
      feeIncluded: boolean;
    }) =>
      api
        .post('/money-transfer/calculate', payload, { params: { branchId } })
        .then((r) => r.data),
    onSuccess: (data: any) => {
      const expected = String(data.feeExpected ?? data.feeTotal ?? 0);
      setState((s) => ({
        ...s,
        feeFixed: String(data.feeFixed ?? 0),
        feePercent: String(data.feePercent ?? 0),
        feeExpected: expected,
        // Elle değiştirilmediyse alınan = olması gereken
        feeTotal: s.feeManuallyEdited ? s.feeTotal : expected,
        payoutAmount: String(data.payoutAmount ?? s.payoutAmount ?? 0),
        payoutCurrency: data.payoutCurrency ?? s.payoutCurrency,
        appliedRate: String(data.appliedRate ?? s.appliedRate ?? 1),
      }));
      toast.success(t('transfer.calculateFee') + ' ✓');
    },
    onError: (e: any) => toast.error(e?.response?.data?.message ?? t('transfer.calcFailed')),
  });

  // Create draft
  const create = useMutation({
    mutationFn: (payload: any) => api.post('/money-transfer', payload).then((r) => r.data),
    onError: (e: any) => toast.error(e?.response?.data?.message ?? t('transfer.createFailed')),
  });

  // Post (after draft created)
  const postTransfer = useMutation({
    mutationFn: (id: string) => api.post(`/money-transfer/${id}/post`).then((r) => r.data),
    onSuccess: (data: any) => {
      toast.success(t('transfer.postedSuccess'));
      queryClient.invalidateQueries({ queryKey: ['money-transfer'] });
      navigate(`/transfer/${data.id ?? data.transfer?.id}`);
    },
    onError: (e: any) => toast.error(e?.response?.data?.message ?? t('transfer.postFailed')),
  });

  const customers = customersQ.data ?? [];

  const filteredCustomers = useMemo(() => {
    const q = senderSearch.toLowerCase().trim();
    if (!q) return customers.slice(0, 20);
    return customers
      .filter(
        (c) =>
          c.fullName?.toLowerCase().includes(q) ||
          c.code?.toLowerCase().includes(q) ||
          c.phone?.toLowerCase().includes(q),
      )
      .slice(0, 30);
  }, [customers, senderSearch]);

  const update = (patch: Partial<WizardState>) => setState((s) => ({ ...s, ...patch }));

  const canNextFrom1 = !!state.senderId && state.senderName.length > 0;
  const canNextFrom2 =
    state.receiverName.length > 0 &&
    state.receiverCountry.length > 0 &&
    (state.channel !== 'BANK_ACCOUNT' || (state.bankName && state.iban)) &&
    (state.channel !== 'WALLET' || state.walletId);
  const canNextFrom3 = Number(state.amount) > 0 && Number(state.feeTotal) >= 0;

  const handleCalculateFee = () => {
    const amt = Number(state.amount);
    if (!amt || amt <= 0) {
      toast.error(t('transfer.amountMustBePositive'));
      return;
    }
    calcFee.mutate({
      amount: amt,
      currencyCode: state.currency,
      channel: state.channel,
      feeIncluded: state.feeIncluded,
    });
  };

  /** Alınan masrafı elle değiştir — haricen modda. */
  const handleFeeCollectedChange = (value: string) => {
    update({ feeTotal: value, feeManuallyEdited: true });
  };

  /** İçinden/haricen değişince yeniden hesapla ve manuel flag'i sıfırla. */
  const handleFeeModeChange = (feeIncluded: boolean) => {
    update({ feeIncluded, feeManuallyEdited: false });
    const amt = Number(state.amount);
    if (amt > 0) {
      calcFee.mutate({
        amount: amt,
        currencyCode: state.currency,
        channel: state.channel,
        feeIncluded,
      });
    }
  };

  const feeExpectedNum = Number(state.feeExpected) || 0;
  const feeCollectedNum = Number(state.feeTotal) || 0;
  const feeDiffers =
    state.feeManuallyEdited && Math.abs(feeExpectedNum - feeCollectedNum) > 0.0001;

  const handleConfirm = async () => {
    const payload: any = {
      branchId: state.branchId ?? branchId,
      payoutBranchId: state.payoutBranchId ?? branchId,
      senderId: state.senderId,
      currencyCode: state.currency,
      amount: Number(state.amount),
      feeFixed: Number(state.feeFixed) || 0,
      feePercent: Number(state.feePercent) || 0,
      feeTotal: feeCollectedNum,
      feeIncluded: state.feeIncluded,
      payoutCurrency: state.payoutCurrency || 'IQD',
      channel: state.channel,
      receiverFullName: state.receiverName,
      receiverPhone: state.receiverPhone || undefined,
      receiverCountry: state.receiverCountry,
      receiverCity: state.receiverCity || undefined,
      receiverAddress: state.receiverAddress || undefined,
      receiverBankName: state.bankName || undefined,
      receiverIBAN: state.iban || undefined,
      receiverWalletId: state.walletId || undefined,
      pickupCode: state.channel === 'CASH_PICKUP' ? state.pickupCode : undefined,
      idDocumentType: state.kyc.type || undefined,
      idDocumentNumber: state.kyc.number || undefined,
      idDocumentImage: state.kyc.imageBase64 || undefined,
      notes: state.notes || undefined,
    };

    try {
      const created = await create.mutateAsync(payload);
      const id = created?.id ?? created?.transfer?.id;
      if (id) {
        await postTransfer.mutateAsync(id);
      } else {
        toast.success(t('transfer.created'));
        navigate('/transfer');
      }
    } catch {
      // hata mutation onError'da toast edildi
    }
  };

  return (
    <PageShell>
      <PageHeader
        title={t('transfer.new')}
        description={t('transfer.wizardSubtitle')}
        icon={SendHorizontal}
        actions={
          <Link to="/transfer">
            <Button variant="outline" size="sm" className="bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200">
              <ArrowLeft className="mr-2 h-4 w-4" />
              {t('common.back')}
            </Button>
          </Link>
        }
      />

      {/* Stepper */}
      <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm">
        <CardContent className="p-4">
          <div className="flex items-center justify-between gap-2 overflow-x-auto">
            {[1, 2, 3, 4, 5, 6].map((n) => {
              const labels = [
                t('transfer.sender'),
                t('transfer.receiver'),
                t('transfer.amount'),
                t('transfer.fee'),
                t('transfer.kyc'),
                t('transfer.preview'),
              ];
              const isActive = n === step;
              const isDone = n < step;
              return (
                <div key={n} className="flex items-center gap-2 flex-shrink-0">
                  <div
                    className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold transition-colors ${
                      isActive
                        ? 'bg-blue-600 text-white shadow-sm'
                        : isDone
                        ? 'bg-green-600 text-white'
                        : 'bg-gray-200 text-gray-600 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {isDone ? <CheckCircle2 className="h-4 w-4" /> : n}
                  </div>
                  <span
                    className={`text-xs whitespace-nowrap ${
                      isActive ? 'font-semibold text-blue-700 dark:text-blue-300' : 'text-gray-500 dark:text-slate-400'
                    }`}
                  >
                    {labels[n - 1]}
                  </span>
                  {n < 6 && <div className="hidden md:block w-8 h-px bg-gray-300 dark:bg-slate-700" />}
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Step Content */}
      {step === 1 && (
        <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm">
          <CardHeader className="p-4 border-b border-gray-200 dark:border-slate-800">
            <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
              <User className="h-5 w-5 text-blue-600" />
              {t('transfer.sender')}
            </CardTitle>
            <p className="text-xs text-gray-500 mt-1">
              {t('common.branch')}: {branchesQ.data?.find((b) => b.id === branchId)?.name ?? '-'}
            </p>
          </CardHeader>
          <CardContent className="p-4 space-y-4">
            <div className="space-y-1">
              <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.customer')} *</Label>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setSenderOpen(!senderOpen)}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-left text-sm hover:bg-white focus:ring-2 focus:ring-blue-500 dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                >
                  {state.senderId
                    ? (() => {
                        const selected = customers.find((c) => c.id === state.senderId);
                        return selected
                          ? `${selected.fullName} (${selected.code})`
                          : t('common.select');
                      })()
                    : t('transfer.selectSender')}
                  <ChevronDown className="inline float-right" size={16} />
                </button>
                {senderOpen && (
                  <div className="absolute z-50 w-full mt-1 bg-white dark:bg-slate-900 border border-gray-200 rounded-lg shadow-lg max-h-80 overflow-hidden flex flex-col">
                    <input
                      type="text"
                      value={senderSearch}
                      onChange={(e) => setSenderSearch(e.target.value)}
                      placeholder={t('transfer.searchCustomer')}
                      className="m-2 px-3 py-2 border border-gray-200 rounded text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-slate-800 dark:border-slate-700"
                      autoFocus
                    />
                    <div className="overflow-y-auto max-h-60">
                      {filteredCustomers.length === 0 ? (
                        <div className="p-3 text-sm text-gray-500">{t('transfer.noCustomerFound')}</div>
                      ) : (
                        filteredCustomers.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => {
                              update({
                                senderId: c.id,
                                senderName: c.fullName,
                                senderPhone: c.phone || '',
                              });
                              setSenderOpen(false);
                              setSenderSearch('');
                            }}
                            className="w-full text-left px-3 py-2 hover:bg-blue-50 dark:hover:bg-slate-800 border-b border-gray-100 last:border-0"
                          >
                            <div className="font-medium text-sm">{c.fullName}</div>
                            <div className="text-xs text-gray-500">
                              {c.code} {c.phone && `• ${c.phone}`}
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
            <div className="flex justify-end">
              <Button
                size="sm"
                variant="outline"
                onClick={() => update({ quickCustomer: { ...state.quickCustomer, open: true } })}
                className="bg-blue-50 text-blue-700 hover:bg-blue-100 border-blue-200 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-200 dark:hover:bg-blue-900/50"
              >
                <UserPlus className="mr-2 h-4 w-4" />
                {t('transfer.quickCustomer')}
              </Button>
            </div>
            {state.senderName && (
              <div className="rounded-lg bg-blue-50 dark:bg-blue-950/40 p-3 text-sm">
                <p className="text-blue-900 dark:text-blue-300">
                  <strong>{state.senderName}</strong>
                  {state.senderPhone && ` · ${state.senderPhone}`}
                </p>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Link to="/transfer">
                <Button variant="outline" className="bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200">
                  {t('common.cancel')}
                </Button>
              </Link>
              <Button
                onClick={() => setStep(2)}
                disabled={!canNextFrom1}
                className="bg-blue-600 text-white hover:bg-blue-700 transition-colors"
              >
                {t('transfer.next')}
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 2 && (
        <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm">
          <CardHeader className="p-4 border-b border-gray-200 dark:border-slate-800">
            <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
              <MapPin className="h-5 w-5 text-blue-600" />
              {t('transfer.receiver')}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 space-y-3">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.fullName')} *</Label>
                <Input
                  value={state.receiverName}
                  onChange={(e) => update({ receiverName: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-gray-600 dark:text-slate-400">{t('transfer.phone')}</Label>
                <Input
                  value={state.receiverPhone}
                  onChange={(e) => update({ receiverPhone: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-gray-600 dark:text-slate-400">{t('transfer.country')} *</Label>
                <select
                  value={state.receiverCountry}
                  onChange={(e) => update({ receiverCountry: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                >
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} - {t(c.nameKey)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-gray-600 dark:text-slate-400">{t('transfer.city')}</Label>
                <Input
                  value={state.receiverCity}
                  onChange={(e) => update({ receiverCity: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                />
              </div>
              <div className="space-y-1 md:col-span-2">
                <Label className="text-xs text-gray-600 dark:text-slate-400">{t('transfer.address')}</Label>
                <textarea
                  rows={2}
                  value={state.receiverAddress}
                  onChange={(e) => update({ receiverAddress: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                />
              </div>
            </div>

            <div className="space-y-1 border-t border-gray-200 dark:border-slate-800 pt-3">
              <Label className="text-xs text-gray-600 dark:text-slate-400">{t('transfer.payoutBranch')} *</Label>
              <select
                value={state.payoutBranchId ?? ''}
                onChange={(e) => update({ payoutBranchId: e.target.value })}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-slate-800 dark:border-slate-700"
              >
                {(branchesQ.data ?? []).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2 border-t border-gray-200 dark:border-slate-800 pt-3">
              <Label className="text-xs text-gray-600 dark:text-slate-400">{t('transfer.channel')} *</Label>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
                {(['CASH_PICKUP', 'BANK_ACCOUNT', 'WALLET'] as Channel[]).map((c) => {
                  const isActive = state.channel === c;
                  const Icon = c === 'CASH_PICKUP' ? Banknote : c === 'BANK_ACCOUNT' ? Building2 : Wallet;
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => update({ channel: c })}
                      className={`flex items-center gap-3 rounded-lg border p-3 text-sm transition-colors ${
                        isActive
                          ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                          : 'border-gray-200 dark:border-slate-700 hover:bg-gray-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span className="font-medium">{t(`transfer.channel.${c}` as any)}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {state.channel === 'BANK_ACCOUNT' && (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 border-t border-gray-200 dark:border-slate-800 pt-3">
                <div className="space-y-1">
                  <Label className="text-xs text-gray-600 dark:text-slate-400">{t('transfer.receiverBankName')} *</Label>
                  <Input
                    value={state.bankName}
                    onChange={(e) => update({ bankName: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-gray-600 dark:text-slate-400">{t('transfer.receiverIBAN')} *</Label>
                  <Input
                    value={state.iban}
                    onChange={(e) => update({ iban: e.target.value })}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                  />
                </div>
              </div>
            )}

            {state.channel === 'WALLET' && (
              <div className="space-y-1 border-t border-gray-200 dark:border-slate-800 pt-3">
                <Label className="text-xs text-gray-600 dark:text-slate-400">{t('transfer.receiverWalletId')} *</Label>
                <Input
                  value={state.walletId}
                  onChange={(e) => update({ walletId: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                  placeholder={t('transfer.receiverWalletId')}
                />
              </div>
            )}

            {state.channel === 'CASH_PICKUP' && (
              <div className="space-y-1 border-t border-gray-200 dark:border-slate-800 pt-3">
                <Label className="text-xs text-gray-600 dark:text-slate-400">{t('transfer.pickupCode')}</Label>
                <Input
                  value={state.pickupCode}
                  onChange={(e) => update({ pickupCode: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                  placeholder={t('transfer.pickupCodeAuto')}
                />
              </div>
            )}

            <div className="space-y-1 border-t border-gray-200 dark:border-slate-800 pt-3">
              <Label className="text-xs text-gray-600 dark:text-slate-400">{t('transfer.notes')}</Label>
              <textarea
                rows={2}
                value={state.notes}
                onChange={(e) => update({ notes: e.target.value })}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
              />
            </div>

            <div className="flex justify-between gap-2 pt-2">
              <Button
                variant="outline"
                onClick={() => setStep(1)}
                className="bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200"
              >
                <ArrowLeft className="mr-2 h-4 w-4" />
                {t('transfer.back')}
              </Button>
              <Button
                onClick={() => setStep(3)}
                disabled={!canNextFrom2}
                className="bg-blue-600 text-white hover:bg-blue-700 transition-colors"
              >
                {t('transfer.next')}
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 3 && (
        <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm">
          <CardHeader className="p-4 border-b border-gray-200 dark:border-slate-800">
            <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
              <Coins className="h-5 w-5 text-blue-600" />
              {t('transfer.amount')}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 space-y-3">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="space-y-1">
                <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.currency')} *</Label>
                <select
                  value={state.currency}
                  onChange={(e) => update({ currency: e.target.value, payoutCurrency: 'IQD' })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1 md:col-span-2">
                <Label className="text-xs text-gray-600 dark:text-slate-400">{t('transfer.amount')} *</Label>
                <Input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  value={state.amount}
                  onChange={(e) => update({ amount: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                />
              </div>
            </div>
            <div className="flex justify-stretch sm:justify-end">
              <Button
                onClick={handleCalculateFee}
                disabled={calcFee.isPending || Number(state.amount) <= 0}
                className="h-10 w-auto bg-blue-600 text-white hover:bg-blue-700 transition-colors sm:w-auto"
              >
                {calcFee.isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Calculator className="mr-2 h-4 w-4" />
                )}
                {t('transfer.calculateFee')}
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-3 md:grid-cols-5 border-t border-gray-200 dark:border-slate-800 pt-4">
              <Summary label={t('transfer.feeFixed')} value={`${formatNumber(Number(state.feeFixed), undefined, 2)} ${state.currency}`} />
              <Summary label={t('transfer.feePercent')} value={`%${formatNumber(Number(state.feePercent), undefined, 2)}`} />
              <Summary label={t('transfer.feeTotal')} value={`${formatNumber(Number(state.feeTotal), undefined, 2)} ${state.currency}`} highlight />
              <Summary label={t('transfer.appliedRate')} value={formatNumber(Number(state.appliedRate), undefined, 4)} mono />
              <Summary
                label={t('transfer.payout')}
                value={`${formatNumber(Number(state.payoutAmount), undefined, 2)} ${state.payoutCurrency}`}
                highlight
                green
              />
            </div>

            <div className="flex justify-between gap-2 pt-2">
              <Button
                variant="outline"
                onClick={() => setStep(2)}
                className="bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200"
              >
                <ArrowLeft className="mr-2 h-4 w-4" />
                {t('transfer.back')}
              </Button>
              <Button
                onClick={() => setStep(4)}
                disabled={!canNextFrom3}
                className="bg-blue-600 text-white hover:bg-blue-700 transition-colors"
              >
                {t('transfer.next')}
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 4 && (
        <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm">
          <CardHeader className="p-4 border-b border-gray-200 dark:border-slate-800">
            <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
              <Calculator className="h-5 w-5 text-blue-600" />
              {t('transfer.fee')}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 space-y-4">
            {/* İçinden / Haricen seçimi */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <button
                type="button"
                onClick={() => handleFeeModeChange(true)}
                className={`rounded-lg border p-4 text-left transition-all ${
                  state.feeIncluded
                    ? 'border-blue-500 bg-blue-50 ring-2 ring-blue-200 dark:border-blue-400 dark:bg-blue-950/40'
                    : 'border-gray-200 bg-gray-50 hover:border-gray-300 dark:border-slate-700 dark:bg-slate-800/40'
                }`}
              >
                <p className="text-sm font-semibold text-gray-900 dark:text-slate-50">
                  {t('transfer.feeIncluded')}
                </p>
                <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
                  {t('transfer.feeIncludedDesc')}
                </p>
              </button>
              <button
                type="button"
                onClick={() => handleFeeModeChange(false)}
                className={`rounded-lg border p-4 text-left transition-all ${
                  !state.feeIncluded
                    ? 'border-blue-500 bg-blue-50 ring-2 ring-blue-200 dark:border-blue-400 dark:bg-blue-950/40'
                    : 'border-gray-200 bg-gray-50 hover:border-gray-300 dark:border-slate-700 dark:bg-slate-800/40'
                }`}
              >
                <p className="text-sm font-semibold text-gray-900 dark:text-slate-50">
                  {t('transfer.feeExcluded')}
                </p>
                <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
                  {t('transfer.feeExcludedDesc')}
                </p>
              </button>
            </div>

            {/* Kural özeti + alınan tutar */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="space-y-1">
                <Label className="text-xs text-gray-600 dark:text-slate-400">
                  {t('transfer.feeFixed')}
                </Label>
                <Input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  value={state.feeFixed}
                  onChange={(e) => {
                    const feeFixed = e.target.value;
                    const pct = Number(state.feePercent) || 0;
                    const amt = Number(state.amount) || 0;
                    const expected = state.feeIncluded
                      ? +(Number(feeFixed) + (amt * pct) / (100 + pct)).toFixed(4)
                      : +(Number(feeFixed) + (amt * pct) / 100).toFixed(4);
                    update({
                      feeFixed,
                      feeExpected: String(expected),
                      feeTotal: state.feeManuallyEdited ? state.feeTotal : String(expected),
                    });
                  }}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-gray-600 dark:text-slate-400">
                  {t('transfer.feePercent')} (%)
                </Label>
                <Input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  value={state.feePercent}
                  onChange={(e) => {
                    const feePercent = e.target.value;
                    const fixed = Number(state.feeFixed) || 0;
                    const pct = Number(feePercent) || 0;
                    const amt = Number(state.amount) || 0;
                    const expected = state.feeIncluded
                      ? +(fixed + (amt * pct) / (100 + pct)).toFixed(4)
                      : +(fixed + (amt * pct) / 100).toFixed(4);
                    update({
                      feePercent,
                      feeExpected: String(expected),
                      feeTotal: state.feeManuallyEdited ? state.feeTotal : String(expected),
                    });
                  }}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-gray-600 dark:text-slate-400">
                  {t('transfer.feeCollected')}
                  {!state.feeIncluded && (
                    <span className="ml-1 text-blue-600">({t('transfer.editable')})</span>
                  )}
                </Label>
                <Input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  value={state.feeTotal}
                  onChange={(e) => handleFeeCollectedChange(e.target.value)}
                  disabled={state.feeIncluded}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>

            {/* Olması gereken vs Alınan */}
            <div
              className={`rounded-lg border p-4 ${
                feeDiffers
                  ? 'border-amber-300 bg-amber-50 dark:border-amber-700 dark:bg-amber-950/30'
                  : 'border-gray-200 bg-gray-50 dark:border-slate-700 dark:bg-slate-800/40'
              }`}
            >
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-gray-500 dark:text-slate-400">
                    {t('transfer.feeExpected')}
                  </p>
                  <p className="mt-1 text-lg font-bold text-gray-900 dark:text-slate-50">
                    {formatNumber(feeExpectedNum, undefined, 2)} {state.currency}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-gray-500 dark:text-slate-400">
                    {t('transfer.feeCollected')}
                  </p>
                  <p
                    className={`mt-1 text-lg font-bold ${
                      feeDiffers ? 'text-amber-700 dark:text-amber-300' : 'text-gray-900 dark:text-slate-50'
                    }`}
                  >
                    {formatNumber(feeCollectedNum, undefined, 2)} {state.currency}
                  </p>
                </div>
              </div>
              {feeDiffers && (
                <p className="mt-3 text-sm font-medium text-amber-800 dark:text-amber-200">
                  {t('transfer.feeMismatch', {
                    expected: formatNumber(feeExpectedNum, undefined, 2),
                    collected: formatNumber(feeCollectedNum, undefined, 2),
                    currency: state.currency,
                  })}
                </p>
              )}
              {state.feeManuallyEdited && !feeDiffers && (
                <button
                  type="button"
                  className="mt-2 text-xs text-blue-600 hover:underline"
                  onClick={() =>
                    update({ feeTotal: state.feeExpected, feeManuallyEdited: false })
                  }
                >
                  {t('transfer.resetFeeToExpected')}
                </button>
              )}
            </div>

            {/* Özet */}
            <div className="rounded-lg bg-gradient-to-br from-blue-50 to-blue-100 dark:from-blue-950/40 dark:to-blue-900/40 p-5 border border-blue-200 dark:border-blue-800">
              <p className="text-xs font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-300 mb-3">
                {t('transfer.summary')}
              </p>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <SummaryDark
                  label={t('transfer.amount')}
                  value={`${formatNumber(Number(state.amount), undefined, 2)} ${state.currency}`}
                />
                <SummaryDark
                  label={t('transfer.feeTotal')}
                  value={`${formatNumber(feeCollectedNum, undefined, 2)} ${state.currency}`}
                />
                <SummaryDark
                  label={t('common.total')}
                  value={`${formatNumber(
                    state.feeIncluded
                      ? Number(state.amount)
                      : Number(state.amount) + feeCollectedNum,
                    'tr',
                    2,
                  )} ${state.currency}`}
                />
                <SummaryDark
                  label={t('transfer.payout')}
                  value={`${formatNumber(Number(state.payoutAmount), undefined, 2)} ${state.payoutCurrency}`}
                  highlight
                />
              </div>
            </div>

            <div className="flex justify-between gap-2 pt-2">
              <Button
                variant="outline"
                onClick={() => setStep(3)}
                className="bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200"
              >
                <ArrowLeft className="mr-2 h-4 w-4" />
                {t('transfer.back')}
              </Button>
              <Button
                onClick={() => setStep(5)}
                className="bg-blue-600 text-white hover:bg-blue-700 transition-colors"
              >
                {t('transfer.next')}
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 5 && (
        <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm">
          <CardHeader className="p-4 border-b border-gray-200 dark:border-slate-800">
            <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
              <Eye className="h-5 w-5 text-blue-600" />
              {t('transfer.kyc')}
            </CardTitle>
            <p className="text-xs text-gray-500 mt-1">
              {t('common.optional')}
            </p>
          </CardHeader>
          <CardContent className="p-4 space-y-3">
            <IdCameraScanner
              onResult={(result) => {
                update({
                  senderName: result.fullName || state.senderName,
                  kyc: {
                    ...state.kyc,
                    type: (result.idType === 'PASSPORT' || result.idType === 'DRIVER_LICENSE' ? result.idType : 'ID_CARD') as KycType,
                    number: result.idNumber ?? state.kyc.number,
                  },
                });
              }}
            />
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs text-gray-600 dark:text-slate-400">{t('transfer.kycType')}</Label>
                <select
                  value={state.kyc.type}
                  onChange={(e) =>
                    update({ kyc: { ...state.kyc, type: e.target.value as KycType } })
                  }
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                >
                  <option value="">—</option>
                  <option value="PASSPORT">{t('transfer.kyc.PASSPORT')}</option>
                  <option value="ID_CARD">{t('transfer.kyc.ID_CARD')}</option>
                  <option value="DRIVER_LICENSE">{t('transfer.kyc.DRIVER_LICENSE')}</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-gray-600 dark:text-slate-400">{t('transfer.kycNumber')}</Label>
                <Input
                  value={state.kyc.number}
                  onChange={(e) => update({ kyc: { ...state.kyc, number: e.target.value } })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-xs text-gray-600 dark:text-slate-400">{t('transfer.kycImage')}</Label>
              {state.kyc.imageBase64 ? (
                <div className="flex items-center gap-3 rounded-lg border border-gray-200 dark:border-slate-700 p-3">
                  <img
                    src={state.kyc.imageBase64}
                    alt="KYC"
                    className="h-20 w-20 rounded object-cover border border-gray-200 dark:border-slate-700"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-900 dark:text-slate-50 truncate">
                      {state.kyc.imageName ?? 'image'}
                    </p>
                    <p className="text-xs text-gray-500">{t('transfer.imageSelected')}</p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      update({
                        kyc: { ...state.kyc, imageBase64: null, imageName: null },
                      })
                    }
                    className="bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200"
                  >
                    <X className="mr-1.5 h-3.5 w-3.5" />
                    {t('transfer.removeIdImage')}
                  </Button>
                </div>
              ) : (
                <label className="flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-gray-300 dark:border-slate-700 p-6 cursor-pointer hover:bg-gray-50 dark:hover:bg-slate-800/40 transition-colors">
                  <Upload className="h-6 w-6 text-gray-400" />
                  <p className="text-sm font-medium text-gray-700 dark:text-slate-300">
                    {t('transfer.addIdImage')}
                  </p>
                  <p className="text-xs text-gray-500">{t('transfer.maxImageSize')}</p>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      if (f.size > 2 * 1024 * 1024) {
                        toast.error(t('transfer.imageTooBig'));
                        e.target.value = '';
                        return;
                      }
                      const reader = new FileReader();
                      reader.onload = () => {
                        update({
                          kyc: {
                            ...state.kyc,
                            imageBase64: reader.result as string,
                            imageName: f.name,
                          },
                        });
                      };
                      reader.readAsDataURL(f);
                    }}
                  />
                </label>
              )}
            </div>

            <div className="flex justify-between gap-2 pt-2">
              <Button
                variant="outline"
                onClick={() => setStep(4)}
                className="bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200"
              >
                <ArrowLeft className="mr-2 h-4 w-4" />
                {t('transfer.back')}
              </Button>
              <Button
                onClick={() => setStep(6)}
                className="bg-blue-600 text-white hover:bg-blue-700 transition-colors"
              >
                {t('transfer.next')}
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 6 && (
        <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm">
          <CardHeader className="p-4 border-b border-gray-200 dark:border-slate-800">
            <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
              <Eye className="h-5 w-5 text-blue-600" />
              {t('transfer.preview')}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 space-y-3">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <PreviewBlock title={t('transfer.sender')}>
                <PreviewLine label={t('common.fullName')} value={state.senderName} />
                <PreviewLine label={t('transfer.phone')} value={state.senderPhone || '-'} />
              </PreviewBlock>
              <PreviewBlock title={t('transfer.receiver')}>
                <PreviewLine label={t('common.fullName')} value={state.receiverName} />
                <PreviewLine label={t('transfer.phone')} value={state.receiverPhone || '-'} />
                <PreviewLine label={t('transfer.country')} value={state.receiverCountry} />
                <PreviewLine label={t('transfer.city')} value={state.receiverCity || '-'} />
                <PreviewLine label={t('transfer.channel')} value={t(`transfer.channel.${state.channel}` as any)} />
                {state.channel === 'BANK_ACCOUNT' && (
                  <PreviewLine label={t('transfer.receiverIBAN')} value={`${state.bankName} / ${state.iban}`} mono />
                )}
                {state.channel === 'WALLET' && (
                  <PreviewLine label={t('transfer.receiverWalletId')} value={state.walletId} mono />
                )}
                {state.channel === 'CASH_PICKUP' && (
                  <PreviewLine label={t('transfer.pickupCode')} value={state.pickupCode} mono />
                )}
              </PreviewBlock>
            </div>

            <PreviewBlock title={t('transfer.amount')}>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <PreviewLine label={t('common.amount')} value={`${formatNumber(Number(state.amount), undefined, 2)} ${state.currency}`} mono />
                <PreviewLine label={t('transfer.feeCollected')} value={`${formatNumber(Number(state.feeTotal), undefined, 2)} ${state.currency}`} mono />
                <PreviewLine
                  label={t('transfer.payout')}
                  value={`${formatNumber(Number(state.payoutAmount), undefined, 2)} ${state.payoutCurrency}`}
                  mono
                  highlight
                />
                <PreviewLine
                  label={t('transfer.fee')}
                  value={state.feeIncluded ? t('transfer.feeIncluded') : t('transfer.feeExcluded')}
                />
              </div>
              {feeDiffers && (
                <p className="mt-3 text-sm font-medium text-amber-700 dark:text-amber-300">
                  {t('transfer.feeMismatch', {
                    expected: formatNumber(feeExpectedNum, undefined, 2),
                    collected: formatNumber(feeCollectedNum, undefined, 2),
                    currency: state.currency,
                  })}
                </p>
              )}
            </PreviewBlock>

            {state.kyc.type && (
              <PreviewBlock title={t('transfer.kyc')}>
                <PreviewLine label={t('transfer.kycType')} value={state.kyc.type} />
                <PreviewLine label={t('transfer.kycNumber')} value={state.kyc.number} mono />
                {state.kyc.imageBase64 && (
                  <img
                    src={state.kyc.imageBase64}
                    alt="KYC"
                    className="mt-2 h-32 rounded border border-gray-200 dark:border-slate-700"
                  />
                )}
              </PreviewBlock>
            )}

            <div className="flex justify-between gap-2 pt-2">
              <Button
                variant="outline"
                onClick={() => setStep(5)}
                className="bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200"
              >
                <ArrowLeft className="mr-2 h-4 w-4" />
                {t('transfer.back')}
              </Button>
              <Button
                onClick={handleConfirm}
                disabled={create.isPending || postTransfer.isPending}
                className="bg-green-600 text-white hover:bg-green-700 transition-colors"
              >
                {create.isPending || postTransfer.isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="mr-2 h-4 w-4" />
                )}
                {t('transfer.confirm')}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Quick Customer Modal */}
      {state.quickCustomer.open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-3 sm:items-center">
          <Card className="max-h-[92dvh] w-full max-w-md overflow-y-auto bg-white shadow-xl dark:bg-slate-900">
            <CardHeader className="p-4 border-b border-gray-200 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base text-gray-900 dark:text-slate-50">
                  {t('transfer.quickCustomerTitle')}
                </CardTitle>
                <button
                  type="button"
                  onClick={() => update({ quickCustomer: { ...state.quickCustomer, open: false } })}
                  className="text-gray-500 hover:text-gray-700"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </CardHeader>
            <CardContent className="p-4 space-y-3">
              <div className="space-y-1">
                <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.fullName')} *</Label>
                <Input
                  value={state.quickCustomer.fullName}
                  onChange={(e) => update({ quickCustomer: { ...state.quickCustomer, fullName: e.target.value } })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-gray-600 dark:text-slate-400">{t('transfer.phone')}</Label>
                <Input
                  value={state.quickCustomer.phone}
                  onChange={(e) => update({ quickCustomer: { ...state.quickCustomer, phone: e.target.value } })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-gray-600 dark:text-slate-400">{t('transfer.country')} *</Label>
                <select
                  value={state.quickCustomer.country}
                  onChange={(e) => update({ quickCustomer: { ...state.quickCustomer, country: e.target.value } })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                >
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} - {t(c.nameKey)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  variant="outline"
                  onClick={() => update({ quickCustomer: { ...state.quickCustomer, open: false } })}
                  className="bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200"
                >
                  {t('common.cancel')}
                </Button>
                <Button
                  onClick={() => {
                    const q = state.quickCustomer;
                    if (!q.fullName || !q.country) {
                      toast.error(t('transfer.nameAndCountryRequired'));
                      return;
                    }
                    quickCreate.mutate(q);
                  }}
                  disabled={quickCreate.isPending}
                  className="bg-blue-600 text-white hover:bg-blue-700 transition-colors"
                >
                  {quickCreate.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  {t('common.save')}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </PageShell>
  );
}

function Summary({
  label,
  value,
  highlight,
  green,
  mono,
}: {
  label: string;
  value: string;
  highlight?: boolean;
  green?: boolean;
  mono?: boolean;
}) {
  return (
    <div className="rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3">
      <p className="text-xs text-gray-500 dark:text-slate-400">{label}</p>
      <p
        className={`mt-1 text-sm ${
          mono ? 'font-mono' : ''
        } font-semibold ${
          green
            ? 'text-green-700 dark:text-green-400'
            : highlight
            ? 'text-blue-700 dark:text-blue-300'
            : 'text-gray-900 dark:text-slate-50'
        }`}
      >
        {value}
      </p>
    </div>
  );
}

function SummaryDark({
  label,
  value,
  highlight,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div>
      <p className="text-xs text-blue-900 dark:text-blue-300 opacity-80">{label}</p>
      <p
        className={`mt-1 text-base font-mono font-bold ${
          highlight ? 'text-green-700 dark:text-green-400' : 'text-blue-900 dark:text-blue-200'
        }`}
      >
        {value}
      </p>
    </div>
  );
}

function PreviewBlock({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-gray-200 dark:border-slate-700 p-3">
      <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">{title}</p>
      <div className="space-y-1.5">{children}</div>
    </div>
  );
}

function PreviewLine({
  label,
  value,
  mono,
  highlight,
}: {
  label: string;
  value: string;
  mono?: boolean;
  highlight?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-3 text-sm">
      <span className="text-gray-500 dark:text-slate-400">{label}</span>
      <span
        className={`${mono ? 'font-mono' : ''} ${
          highlight ? 'font-bold text-blue-700 dark:text-blue-300' : 'text-gray-900 dark:text-slate-50'
        } text-right break-all max-w-[60%]`}
      >
        {value}
      </span>
    </div>
  );
}

export default TransferNewPage;
