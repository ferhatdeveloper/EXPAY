import { useState, useMemo, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import {
  Banknote,
  Calculator,
  Clock,
  FileText,
  Plus,
  Receipt,
  TrendingUp,
  TrendingDown,
  ArrowDownRight,
  ArrowUpRight,
  User,
  UserPlus,
  Search,
  X,
  Check,
  Phone,
  Globe,
  IdCard,
  Pencil,
  Hash,
  ChevronDown,
  RefreshCw,
  Loader2,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { api } from '@/lib/api';
import { formatFixed, formatIqd, formatRate, roundRate } from '@/lib/format';
import { useAuthStore } from '@/stores/auth-store';
import { CurrencyCode } from '@doviz/shared';
import { Receipt80mmModal } from '@/components/shared/Receipt80mmModal';
import type { PrintableReceipt } from '@/lib/receipt-80mm';
import { useBranchId } from '@/hooks/use-branch-id';

type IdTypeValue = '' | 'ID_CARD' | 'PASSPORT' | 'DRIVER_LICENSE' | 'OTHER';
const ID_TYPES: { value: Exclude<IdTypeValue, ''> }[] = [
  { value: 'ID_CARD' },
  { value: 'PASSPORT' },
  { value: 'DRIVER_LICENSE' },
  { value: 'OTHER' },
];

interface CustomerLite {
  id: string;
  code: string;
  fullName: string;
  phone?: string | null;
  country?: string | null;
  branchId?: string;
  idType?: string | null;
  idNumber?: string | null;
}

const field =
  'h-11 w-full px-3 bg-gray-50 border border-gray-200 rounded-lg text-base focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white sm:h-10 sm:text-sm';

const inputClass =
  'w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-lg text-base focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white sm:py-2 sm:text-sm';

export function VezneReceiptCreatePage() {
  const { t, i18n } = useTranslation();
  const branchId = useBranchId()!;
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [printReceipt, setPrintReceipt] = useState<PrintableReceipt | null>(null);

  // ---------- Müşteri Seçimi ----------
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerLite | null>(null);
  const [quickCustomerOpen, setQuickCustomerOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [comboboxOpen, setComboboxOpen] = useState(false);
  const comboRef = useRef<HTMLDivElement>(null);

  // Form doğrulama
  const schema = z.object({
    cashDrawerId: z.string().uuid({ message: t('common.required') ?? 'required' }),
    currencyCode: z.string(),
    receiptType: z.enum(['BUY', 'SELL']),
    foreignAmount: z.coerce.number().positive(),
    rate: z.coerce.number().positive(),
    tryAmount: z.coerce.number().positive(),
    description: z.string().optional(),
    feeIncluded: z.boolean().default(false),
    feePercent: z.coerce.number().min(0).default(0),
    feeFixed: z.coerce.number().min(0).default(0),
    feeTotal: z.coerce.number().min(0).default(0),
  }) as any;

  const { data: drawers = [] } = useQuery({
    queryKey: ['cash-drawers', branchId],
    queryFn: () =>
      api.get('/vezne/cash-drawers', { params: { branchId } }).then((r) => r.data).catch(() => []),
    enabled: !!branchId,
  });

  const { data: currencies = [] } = useQuery({
    queryKey: ['currencies'],
    queryFn: () => api.get('/currencies').then((r) => r.data),
  });

  const { data: customers = [] } = useQuery({
    queryKey: ['customers-list'],
    queryFn: () =>
      api
        .get('/customers', { params: { page: 1, pageSize: 200 } })
        .then((r) => r.data?.items ?? r.data ?? [])
        .catch(() => []),
    staleTime: 60_000,
  });

  const { data: recent = [] } = useQuery({
    queryKey: ['vezne-receipts', branchId, 'recent'],
    queryFn: () =>
      api
        .get('/vezne/receipts', { params: { branchId, page: 1, pageSize: 5 } })
        .then((r) => r.data.items ?? []),
    enabled: !!branchId,
  });

  const { register, handleSubmit, watch, setValue, formState: { errors } } = useForm<any>({
    resolver: zodResolver(schema),
    defaultValues: {
      receiptType: 'BUY',
      currencyCode: CurrencyCode.USD,
      idType: '' as IdTypeValue,
      feeIncluded: false,
      feePercent: 0,
      feeFixed: 0,
      feeTotal: 0,
    },
  });

  // Masraf: olması gereken vs alınan
  const [feeManuallyEdited, setFeeManuallyEdited] = useState(false);
  const [pullingRate, setPullingRate] = useState(false);

  const filteredCustomers = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return customers.slice(0, 20);
    return (customers as CustomerLite[])
      .filter(
        (c) =>
          c.fullName?.toLowerCase().includes(q) ||
          c.code?.toLowerCase().includes(q) ||
          c.phone?.toLowerCase().includes(q),
      )
      .slice(0, 30);
  }, [customers, search]);

  // Click outside combobox kapanır
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (comboRef.current && !comboRef.current.contains(e.target as Node)) {
        setComboboxOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // ---------- Form Submit ----------
  const mutation = useMutation({
    mutationFn: (input: any) => api.post('/vezne/receipts', input).then((r) => r.data),
    onSuccess: (receipt: PrintableReceipt) => {
      toast.success(t('common.success'));
      const cashier = useAuthStore.getState().user;
      setPrintReceipt({
        ...receipt,
        user: receipt.user ?? { username: cashier?.username },
      });
      // R-19: fiş oluşturma birçok view'i etkiler — kasa bakiyesi, müşteri
      // bakiyesi, dashboard, monitor ve banknot sayımı raporları.
      queryClient.invalidateQueries({ queryKey: ['vezne-receipts'] });
      queryClient.invalidateQueries({ queryKey: ['vezne-monitor'] });
      queryClient.invalidateQueries({ queryKey: ['cash-balances'] });
      queryClient.invalidateQueries({ queryKey: ['customer-balances'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['customers-list'] });
      setError(null);
      // Form sıfırlama
      setSelectedCustomer(null);
      setFeeManuallyEdited(false);
      setValue('idType', '' as IdTypeValue);
      setValue('idNumber', '');
      setValue('feeIncluded', false);
      setValue('feePercent', 0);
      setValue('feeFixed', 0);
      setValue('feeTotal', 0);
    },
    onError: (err: any) => setError(err.response?.data?.message ?? t('common.error')),
  });

  const amount = Number(watch('foreignAmount')) || 0;
  const rate = Number(watch('rate')) || 0;
  const computedTotal = amount > 0 && rate > 0 ? Math.round(amount * rate) : 0;
  const typedTotal = Number(watch('tryAmount')) || 0;
  const total = typedTotal || computedTotal;
  const type = watch('receiptType');
  const currencyCode = watch('currencyCode') || 'USD';

  useEffect(() => {
    if (!drawers.length) return;
    const match =
      (drawers as Array<{ id: string; currencyCode?: string; code?: string }>).find(
        (d) => d.currencyCode === currencyCode || d.code?.endsWith(`-${currencyCode}`),
      ) ?? (drawers as Array<{ id: string }>)[0];
    if (match) setValue('cashDrawerId', match.id);
  }, [drawers, currencyCode, setValue]);

  async function pullRate() {
    if (!branchId || !currencyCode) return;
    setPullingRate(true);
    try {
      const feed = (
        await api.get('/exchange-rates/feeds', {
          params: { branchId, rateType: 'FREE' },
        })
      ).data as {
        suggested?: Array<{ currency: string; buyRate: number; sellRate: number }>;
      };
      const quote = feed.suggested?.find((q) => q.currency === currencyCode);
      let next = quote
        ? Number(type === 'SELL' ? quote.sellRate : quote.buyRate)
        : 0;
      if (!next) {
        const current = (
          await api.get('/exchange-rates/current', { params: { branchId } })
        ).data as Array<{ code: string; buyRate: number; sellRate: number }>;
        const row = current.find((r) => r.code === currencyCode);
        next = row ? Number(type === 'SELL' ? row.sellRate : row.buyRate) : 0;
      }
      if (!next || !Number.isFinite(next)) {
        toast.error(t('vezne.ratePullEmpty', { currency: currencyCode }));
        return;
      }
      const rounded = roundRate(next);
      setValue('rate', rounded, { shouldValidate: true, shouldDirty: true });
      if (amount > 0) {
        setValue('tryAmount', Math.round(amount * rounded), { shouldValidate: true, shouldDirty: true });
      }
      toast.success(
        t('vezne.ratePulled', { currency: currencyCode, rate: formatRate(rounded) }),
      );
    } catch (err: unknown) {
      const message =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        t('vezne.ratePullFailed');
      toast.error(message);
    } finally {
      setPullingRate(false);
    }
  }
  const idType = (watch('idType') || '') as IdTypeValue;
  const feeIncluded = Boolean(watch('feeIncluded'));
  const feePercent = Number(watch('feePercent')) || 0;
  const feeFixed = Number(watch('feeFixed')) || 0;
  const feeTotalWatched = Number(watch('feeTotal')) || 0;

  // Olması gereken: tryAmount (IQD pivot) üzerinden
  const feeExpected = (() => {
    if (feeFixed <= 0 && feePercent <= 0) return 0;
    if (!feeIncluded) return Math.round(feeFixed + (total * feePercent) / 100);
    return Math.round(feeFixed + (total * feePercent) / (100 + feePercent));
  })();

  // Elle değiştirilmediyse alınan = olması gereken
  const feeCollected = feeManuallyEdited ? feeTotalWatched : feeExpected;
  const feeDiffers = feeManuallyEdited && Math.abs(feeExpected - feeCollected) > 0.0001;

  // Yüzde/sabit değişince alınan'ı senkronize et (manuel değilse)
  useEffect(() => {
    if (!feeManuallyEdited) {
      setValue('feeTotal', feeExpected);
    }
  }, [feeExpected, feeManuallyEdited, setValue]);

  const onSubmit = (data: any) => {
    const payload: any = {
      ...data,
      tryAmount: Number(data.tryAmount) || Math.round(Number(data.foreignAmount) * Number(data.rate)),
      branchId,
      feeIncluded: Boolean(data.feeIncluded),
      feePercent: Number(data.feePercent) || 0,
      feeFixed: Number(data.feeFixed) || 0,
      feeExpected,
      feeTotal: feeCollected,
    };

    if (selectedCustomer) {
      payload.customerId = selectedCustomer.id;
      payload.customerName = selectedCustomer.fullName;
      payload.customerPhone = selectedCustomer.phone ?? undefined;
    } else if (data.customerName) {
      // Free-text müşteri adı (eski davranış — geriye uyumlu)
      payload.customerName = data.customerName;
    }

    if (idType && data.idNumber) {
      payload.idType = idType;
      payload.idNumber = data.idNumber;
    }

    mutation.mutate(payload);
  };

  // Hızlı müşteri ekleme form verisi
  const [quickName, setQuickName] = useState('');
  const [quickPhone, setQuickPhone] = useState('');
  const [quickCountry, setQuickCountry] = useState('IQ');
  const [quickIdType, setQuickIdType] = useState<IdTypeValue>('');
  const [quickIdNumber, setQuickIdNumber] = useState('');

  const addCustomerMutation = useMutation({
    mutationFn: (input: any) => {
      // Yeni müşteri kodu (basit)
      const code =
        'C' + String(Date.now()).slice(-7);
      return api
        .post('/customers', {
          ...input,
          branchId,
          code,
        })
        .then((r) => r.data);
    },
    onSuccess: (newCust: any) => {
      const created: CustomerLite = {
        id: newCust.id,
        code: newCust.code,
        fullName: newCust.fullName,
        phone: newCust.phone,
        country: newCust.country,
        idType: newCust.idType,
        idNumber: newCust.idNumber,
      };
      setSelectedCustomer(created);
      setValue('idType', (newCust.idType ?? '') as IdTypeValue);
      setValue('idNumber', newCust.idNumber ?? '');
      queryClient.invalidateQueries({ queryKey: ['customers-list'] });
      setQuickCustomerOpen(false);
      setQuickName('');
      setQuickPhone('');
      setQuickIdType('');
      setQuickIdNumber('');
      toast.success(t('vezne.savedCustomer'));
    },
    onError: (e: any) => toast.error(e?.response?.data?.message ?? t('vezne.customerAddFailed')),
  });

  const selectCustomer = (c: CustomerLite) => {
    setSelectedCustomer(c);
    setValue('idType', (c.idType ?? '') as IdTypeValue);
    setValue('idNumber', c.idNumber ?? '');
    setComboboxOpen(false);
    setSearch('');
  };

  return (
    <div className="-mx-3 -my-3 min-h-[calc(100dvh-3.5rem)] bg-gray-50 dark:bg-slate-950 sm:-mx-4 sm:-my-4 lg:-mx-6 lg:-my-6">
      <div className="border-b bg-white shadow-sm dark:border-slate-900">
        <div className="px-3 py-3 sm:px-6 sm:py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight text-gray-900 dark:text-slate-50 sm:text-2xl">
                <Banknote className="h-6 w-6 text-blue-600" />
                {t('vezne.receiptCreate')}
              </h1>
              <p className="mt-1 text-sm text-gray-600 dark:text-slate-400">
                {t('vezne.receiptSubtitle')}
              </p>
            </div>
            <div className="flex items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-sm text-gray-700 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300">
              <Clock className="h-4 w-4 text-blue-600" />
              <span className="font-mono">{new Date().toLocaleString(i18n.language)}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-4 p-3 sm:space-y-6 sm:p-4 lg:p-6">
        <div className="grid gap-6 md:grid-cols-2">
          {/* Sol: Yeni Fiş Formu */}
          <Card className="bg-white dark:bg-slate-900 rounded-lg shadow-sm border border-gray-200 dark:border-slate-800">
            <CardHeader className="border-b border-gray-200 dark:border-slate-800 p-4">
              <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
                <Plus className="h-5 w-5 text-blue-600" />
                {t('vezne.newReceipt')}
              </CardTitle>
              <CardDescription className="text-gray-600 dark:text-slate-400">
                {t('vezne.preview')}
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4">
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                {/* BUY/SELL Toggle */}
                <div className="grid grid-cols-2 gap-2 rounded-lg bg-gray-100 p-1 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => setValue('receiptType', 'BUY')}
                    className={`rounded-md py-2 text-sm font-semibold transition-colors ${
                      type === 'BUY'
                        ? 'bg-white text-emerald-600 shadow-sm dark:bg-slate-700'
                        : 'text-gray-600 hover:bg-gray-50 dark:text-slate-400'
                    }`}
                  >
                    {t('common.buy')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setValue('receiptType', 'SELL')}
                    className={`rounded-md py-2 text-sm font-semibold transition-colors ${
                      type === 'SELL'
                        ? 'bg-white text-rose-600 shadow-sm dark:bg-slate-700'
                        : 'text-gray-600 hover:bg-gray-50 dark:text-slate-400'
                    }`}
                  >
                    {t('common.sell')}
                  </button>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label className="text-xs text-gray-600 dark:text-slate-400">{t('vezne.drawer')}</Label>
                    <select {...register('cashDrawerId')} className={`${field} px-3`}>
                      <option value="">{t('vezne.noDrawerSelected')}</option>
                      {drawers.map((d: any) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.currency')}</Label>
                    <select
                      className={`${field} px-3`}
                      value={currencyCode}
                      onChange={(e) => {
                        setValue('currencyCode', e.target.value, { shouldDirty: true, shouldValidate: true });
                        setValue('rate', '' as any, { shouldDirty: true });
                        setValue('tryAmount', '' as any, { shouldDirty: true });
                      }}
                    >
                      {currencies.length === 0 && <option value="USD">USD</option>}
                      {currencies.map((c: any) => (
                        <option key={c.code} value={c.code}>
                          {c.code}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs text-gray-600 dark:text-slate-400">{t('vezne.foreignAmount')}</Label>
                    <Input
                      type="number"
                      step="any"
                      className={inputClass}
                      {...register('foreignAmount', {
                        onChange: (e) => {
                          const nextAmount = Number(e.target.value) || 0;
                          const nextRate = Number(watch('rate')) || 0;
                          if (nextAmount > 0 && nextRate > 0) {
                            setValue('tryAmount', Math.round(nextAmount * nextRate), {
                              shouldValidate: true,
                            });
                          }
                        },
                      })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.rate')}</Label>
                    <div className="flex gap-2">
                      <Input
                        type="number"
                        step="any"
                        className={`${inputClass} font-mono`}
                        {...register('rate', {
                          onChange: (e) => {
                            const nextRate = Number(e.target.value) || 0;
                            const nextAmount = Number(watch('foreignAmount')) || 0;
                            if (nextAmount > 0 && nextRate > 0) {
                              setValue('tryAmount', Math.round(nextAmount * nextRate), {
                                shouldValidate: true,
                              });
                            }
                          },
                        })}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        className="h-11 shrink-0 px-3 sm:h-10"
                        onClick={() => void pullRate()}
                        disabled={!branchId || pullingRate}
                      >
                        {pullingRate ? (
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        ) : (
                          <RefreshCw className="mr-2 h-4 w-4" />
                        )}
                        {t('vezne.pullRate')}
                      </Button>
                    </div>
                  </div>
                  <div className="space-y-2 md:col-span-2">
                    <Label className="text-xs text-gray-600 dark:text-slate-400">{t('vezne.tryEquivalent')}</Label>
                    <Input
                      type="text"
                      inputMode="numeric"
                      className={`${inputClass} font-mono text-lg font-semibold`}
                      name="tryAmount"
                      value={total ? formatIqd(total) : ''}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/\D/g, '');
                        setValue('tryAmount', digits ? Number(digits) : ('' as any), {
                          shouldValidate: true,
                          shouldDirty: true,
                        });
                      }}
                    />
                  </div>
                </div>

                {/* ---------- MÜŞTERİ ALANI ---------- */}
                <div className="space-y-2 md:col-span-2 border-t border-gray-200 dark:border-slate-800 pt-4">
                  <div className="flex items-center justify-between">
                    <Label className="flex items-center gap-1 text-xs text-gray-600 dark:text-slate-400">
                      <User className="h-3.5 w-3.5" />
                      {t('vezne.customer')}
                      <span className="text-gray-400 dark:text-slate-500 font-normal">
                        ({t('vezne.noIdRequired')})
                      </span>
                    </Label>
                    {!selectedCustomer && (
                      <button
                        type="button"
                        onClick={() => setQuickCustomerOpen(true)}
                        className="flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        {t('vezne.quickCustomerTitle')}
                      </button>
                    )}
                  </div>

                  {selectedCustomer ? (
                    // Seçili müşteri kartı
                    <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 dark:border-blue-900/40 dark:bg-blue-950/30">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-600 text-white text-xs font-bold">
                              {selectedCustomer.fullName?.[0]?.toUpperCase() ?? 'M'}
                            </div>
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-gray-900 dark:text-slate-50">
                                {selectedCustomer.fullName}
                              </p>
                              <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-gray-600 dark:text-slate-400">
                                <span className="font-mono">{selectedCustomer.code}</span>
                                {selectedCustomer.phone && (
                                  <span className="flex items-center gap-1">
                                    <Phone className="h-3 w-3" />
                                    {selectedCustomer.phone}
                                  </span>
                                )}
                                {selectedCustomer.country && (
                                  <span className="flex items-center gap-1">
                                    <Globe className="h-3 w-3" />
                                    {selectedCustomer.country}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCustomer(null);
                            setValue('idType', '' as IdTypeValue);
                            setValue('idNumber', '');
                          }}
                          className="rounded p-1 text-gray-500 hover:bg-white dark:text-slate-400 dark:hover:bg-slate-800"
                          title={t('vezne.changeCustomer')}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    // Searchable combobox
                    <div ref={comboRef} className="relative">
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                        <input
                          type="text"
                          value={search}
                          onChange={(e) => {
                            setSearch(e.target.value);
                            setComboboxOpen(true);
                          }}
                          onFocus={() => setComboboxOpen(true)}
                          placeholder={t('vezne.searchCustomer')}
                          className={inputClass + ' pl-9 pr-9'}
                        />
                        <ChevronDown
                          className={`absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400 transition-transform ${
                            comboboxOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </div>
                      {comboboxOpen && (
                        <div className="absolute z-50 mt-1 w-full max-h-72 overflow-auto rounded-lg border border-gray-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
                          {filteredCustomers.length === 0 ? (
                            <div className="p-4 text-center">
                              <p className="text-sm text-gray-500 dark:text-slate-400">
                                {t('vezne.noCustomerFound')}
                              </p>
                              <button
                                type="button"
                                onClick={() => {
                                  setComboboxOpen(false);
                                  setQuickCustomerOpen(true);
                                }}
                                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
                              >
                                <UserPlus className="h-3.5 w-3.5" />
                                {t('vezne.quickCustomerTitle')}
                              </button>
                            </div>
                          ) : (
                            filteredCustomers.map((c) => (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => selectCustomer(c)}
                                className="flex w-full items-center gap-3 border-b border-gray-100 px-3 py-2 text-left text-sm transition-colors hover:bg-gray-50 dark:border-slate-800 dark:hover:bg-slate-800/50 last:border-0"
                              >
                                <div className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-gray-200 text-xs font-bold text-gray-700 dark:bg-slate-700 dark:text-slate-300">
                                  {c.fullName?.[0]?.toUpperCase() ?? 'M'}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="truncate font-medium text-gray-900 dark:text-slate-50">
                                    {c.fullName}
                                  </p>
                                  <div className="flex gap-2 text-xs text-gray-500 dark:text-slate-400">
                                    <span className="font-mono">{c.code}</span>
                                    {c.phone && <span>· {c.phone}</span>}
                                  </div>
                                </div>
                                <Check className="h-4 w-4 flex-none text-blue-600 opacity-0" />
                              </button>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* ---------- KİMLİK BİLGİSİ ---------- */}
                <div className="grid gap-3 md:grid-cols-2 border-t border-gray-200 dark:border-slate-800 pt-4">
                  <div className="space-y-2">
                    <Label className="flex items-center gap-1 text-xs text-gray-600 dark:text-slate-400">
                      <IdCard className="h-3.5 w-3.5" />
                      {t('vezne.idType')}
                      <span className="text-gray-400 dark:text-slate-500 font-normal">
                        ({t('vezne.noIdRequired')})
                      </span>
                    </Label>
                    <select
                      {...register('idType')}
                      value={idType}
                      onChange={(e) => setValue('idType', e.target.value)}
                      className={`${field} px-3`}
                    >
                      <option value="">—</option>
                      {ID_TYPES.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {t(`vezne.idType${opt.value === 'ID_CARD' ? 'IdCard' : opt.value === 'PASSPORT' ? 'Passport' : opt.value === 'DRIVER_LICENSE' ? 'DriverLicense' : 'Other'}`)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label className="flex items-center gap-1 text-xs text-gray-600 dark:text-slate-400">
                      <Hash className="h-3.5 w-3.5" />
                      {t('vezne.idNumber')}
                    </Label>
                    <Input
                      className={inputClass + ' font-mono'}
                      placeholder={selectedCustomer?.idNumber ?? t('vezne.noIdRequired')}
                      disabled={!idType}
                      {...register('idNumber')}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.description')}</Label>
                  <Input className={inputClass} {...register('description')} />
                </div>

                {/* ---------- GÖNDERİM MASRAFI ---------- */}
                <div className="space-y-3 border-t border-gray-200 dark:border-slate-800 pt-4">
                  <Label className="flex items-center gap-1 text-sm font-semibold text-gray-900 dark:text-slate-50">
                    <Banknote className="h-4 w-4 text-blue-600" />
                    {t('vezne.feeTitle')}
                  </Label>

                  <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => {
                        setValue('feeIncluded', true);
                        setFeeManuallyEdited(false);
                      }}
                      className={`rounded-lg border p-3 text-left text-sm transition-all ${
                        feeIncluded
                          ? 'border-blue-500 bg-blue-50 ring-2 ring-blue-200 dark:border-blue-400 dark:bg-blue-950/40'
                          : 'border-gray-200 bg-gray-50 hover:border-gray-300 dark:border-slate-700 dark:bg-slate-800/40'
                      }`}
                    >
                      <p className="font-semibold text-gray-900 dark:text-slate-50">
                        {t('vezne.feeIncluded')}
                      </p>
                      <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
                        {t('vezne.feeIncludedDesc')}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setValue('feeIncluded', false);
                        setFeeManuallyEdited(false);
                      }}
                      className={`rounded-lg border p-3 text-left text-sm transition-all ${
                        !feeIncluded
                          ? 'border-blue-500 bg-blue-50 ring-2 ring-blue-200 dark:border-blue-400 dark:bg-blue-950/40'
                          : 'border-gray-200 bg-gray-50 hover:border-gray-300 dark:border-slate-700 dark:bg-slate-800/40'
                      }`}
                    >
                      <p className="font-semibold text-gray-900 dark:text-slate-50">
                        {t('vezne.feeExcluded')}
                      </p>
                      <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">
                        {t('vezne.feeExcludedDesc')}
                      </p>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                    <div className="space-y-1">
                      <Label className="text-xs text-gray-600 dark:text-slate-400">
                        {t('vezne.feeFixed')}
                      </Label>
                      <Input
                        type="number"
                        step="0.01"
                        className={inputClass}
                        {...register('feeFixed')}
                        onChange={(e) => {
                          setValue('feeFixed', e.target.value);
                          setFeeManuallyEdited(false);
                        }}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs text-gray-600 dark:text-slate-400">
                        {t('vezne.feePercent')} (%)
                      </Label>
                      <Input
                        type="number"
                        step="0.01"
                        className={inputClass}
                        {...register('feePercent')}
                        onChange={(e) => {
                          setValue('feePercent', e.target.value);
                          setFeeManuallyEdited(false);
                        }}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs text-gray-600 dark:text-slate-400">
                        {t('vezne.feeCollected')}
                        {!feeIncluded && (
                          <span className="ml-1 text-blue-600">({t('vezne.editable')})</span>
                        )}
                      </Label>
                      <Input
                        type="number"
                        step="0.01"
                        className={inputClass}
                        value={feeCollected}
                        disabled={feeIncluded}
                        onChange={(e) => {
                          setValue('feeTotal', e.target.value);
                          setFeeManuallyEdited(true);
                        }}
                      />
                    </div>
                  </div>

                  {(feeExpected > 0 || feeCollected > 0) && (
                    <div
                      className={`rounded-lg border p-3 ${
                        feeDiffers
                          ? 'border-amber-300 bg-amber-50 dark:border-amber-700 dark:bg-amber-950/30'
                          : 'border-gray-200 bg-gray-50 dark:border-slate-700 dark:bg-slate-800/40'
                      }`}
                    >
                      <div className="grid grid-cols-2 gap-3 text-sm">
                        <div>
                          <p className="text-xs text-gray-500 dark:text-slate-400">
                            {t('vezne.feeExpected')}
                          </p>
                          <p className="font-bold text-gray-900 dark:text-slate-50">
                            IQD {formatIqd(feeExpected)}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-500 dark:text-slate-400">
                            {t('vezne.feeCollected')}
                          </p>
                          <p
                            className={`font-bold ${
                              feeDiffers
                                ? 'text-amber-700 dark:text-amber-300'
                                : 'text-gray-900 dark:text-slate-50'
                            }`}
                          >
                            IQD {formatIqd(feeCollected)}
                          </p>
                        </div>
                      </div>
                      {feeDiffers && (
                        <p className="mt-2 text-xs font-medium text-amber-800 dark:text-amber-200">
                          {t('vezne.feeMismatch', {
                            expected: formatIqd(feeExpected),
                            collected: formatIqd(feeCollected),
                          })}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {(errors.foreignAmount || errors.rate || errors.cashDrawerId || error) && (
                  <p className="text-sm text-rose-600">
                    {error ?? t('common.required')}
                  </p>
                )}

                <Button
                  className="w-full bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                  type="submit"
                  disabled={mutation.isPending}
                >
                  <Receipt className="mr-2 h-4 w-4" />
                  {t('vezne.saveReceipt')}
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Sağ: Önizleme + Son 5 Fiş */}
          <div className="space-y-6">
            <Card className="bg-white dark:bg-slate-900 rounded-lg shadow-sm border border-gray-200 dark:border-slate-800">
              <CardHeader className="border-b border-gray-200 dark:border-slate-800 p-4">
                <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
                  <Calculator className="h-5 w-5 text-blue-600" />
                  {t('vezne.preview')}
                </CardTitle>
                <CardDescription className="text-gray-600 dark:text-slate-400">
                  {t('vezne.liveCalculate')}
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 space-y-4">
                <div className="rounded-lg border border-blue-200 bg-blue-50 p-5 dark:border-blue-900/40 dark:bg-blue-950/30">
                  <p className="text-xs uppercase tracking-wider text-gray-600 dark:text-slate-400">
                    {t('vezne.iqdEquivalent')}
                  </p>
                  <p className="mt-1 text-3xl font-bold text-blue-700 dark:text-blue-300">
                    IQD {formatIqd(total)}
                  </p>
                  <p className="mt-2 text-sm text-gray-700 dark:text-slate-300">
                    {formatFixed(amount, 2)} {watch('currencyCode') || 'USD'} × {formatRate(rate)}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                    <span className="text-xs text-gray-600 dark:text-slate-400">{t('vezne.operation')}</span>
                    <p
                      className={`mt-1 flex items-center gap-1 font-semibold ${
                        type === 'BUY' ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {type === 'BUY' ? (
                        <ArrowDownRight className="h-4 w-4" />
                      ) : (
                        <ArrowUpRight className="h-4 w-4" />
                      )}
                      {type === 'BUY' ? t('common.buy') : t('common.sell')}
                    </p>
                  </div>
                  <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                    <span className="text-xs text-gray-600 dark:text-slate-400">{t('vezne.customer')}</span>
                    <p className="mt-1 truncate font-semibold text-gray-900 dark:text-slate-100">
                      {selectedCustomer ? selectedCustomer.fullName : t('vezne.guestCustomer')}
                    </p>
                  </div>
                </div>
                {selectedCustomer && (selectedCustomer.idType || selectedCustomer.idNumber) && (
                  <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                    <span className="text-xs text-gray-600 dark:text-slate-400">{t('vezne.idSnapshot')}</span>
                    <p className="mt-1 font-mono text-sm font-semibold text-gray-900 dark:text-slate-100">
                      {selectedCustomer.idType ?? '—'} / {selectedCustomer.idNumber ?? '—'}
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="bg-white dark:bg-slate-900 rounded-lg shadow-sm border border-gray-200 dark:border-slate-800">
              <CardHeader className="border-b border-gray-200 dark:border-slate-800 p-4">
                <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
                  <FileText className="h-5 w-5 text-gray-500" />
                  {t('vezne.last5Receipts')}
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 space-y-2">
                {recent.length ? (
                  recent.map((r: any) => (
                    <button
                      type="button"
                      key={r.id}
                      onClick={() => setPrintReceipt(r)}
                      className="flex w-full items-center justify-between border-b border-gray-100 pb-2 text-sm transition-colors hover:bg-gray-50 dark:border-slate-800 last:border-0"
                    >
                      <span className="font-mono font-medium text-gray-900 dark:text-slate-100">
                        {r.receiptNo}
                      </span>
                      <span className="text-gray-600 dark:text-slate-400">
                        {formatIqd(Number(r.tryAmount))} IQD
                      </span>
                      <Badge
                        className={
                          r.receiptType === 'BUY'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                            : 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
                        }
                      >
                        {r.receiptType === 'BUY' ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                      </Badge>
                    </button>
                  ))
                ) : (
                  <p className="text-gray-400 text-sm py-8 text-center">{t('vezne.noReceipts')}</p>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      {/* ---------- HIZLI MÜŞTERİ EKLEME MODAL ---------- */}
      {quickCustomerOpen && (
        <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/40 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="max-h-[92dvh] w-full max-w-md overflow-auto rounded-t-2xl bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl dark:bg-slate-900 sm:rounded-xl sm:pb-0">
            <div className="flex items-center justify-between border-b border-gray-200 p-4 dark:border-slate-800">
              <div>
                <h2 className="flex items-center gap-2 text-base font-semibold text-gray-900 dark:text-slate-50">
                  <UserPlus className="h-5 w-5 text-blue-600" />
                  {t('vezne.quickCustomerTitle')}
                </h2>
                <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
                  {t('vezne.quickCustomerHint')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuickCustomerOpen(false)}
                className="rounded p-1 text-gray-500 hover:bg-gray-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!quickName.trim()) {
                  toast.error(t('vezne.fullNameRequired'));
                  return;
                }
                addCustomerMutation.mutate({
                  fullName: quickName,
                  phone: quickPhone || undefined,
                  country: quickCountry || 'IQ',
                  idType: quickIdType || undefined,
                  idNumber: quickIdType && quickIdNumber ? quickIdNumber : undefined,
                });
              }}
              className="space-y-3 p-4"
            >
              <div className="space-y-2">
                <Label className="flex items-center gap-1 text-xs text-gray-600 dark:text-slate-400">
                  <User className="h-3.5 w-3.5" />
                  {t('vezne.customerFullName')} *
                </Label>
                <Input
                  value={quickName}
                  onChange={(e) => setQuickName(e.target.value)}
                  required
                  className={inputClass}
                  placeholder={t('vezne.exampleFullName')}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-2">
                  <Label className="flex items-center gap-1 text-xs text-gray-600 dark:text-slate-400">
                    <Phone className="h-3.5 w-3.5" />
                    {t('vezne.customerPhone')}
                  </Label>
                  <Input
                    value={quickPhone}
                    onChange={(e) => setQuickPhone(e.target.value)}
                    className={inputClass}
                    placeholder="+964 ..."
                  />
                </div>
                <div className="space-y-2">
                  <Label className="flex items-center gap-1 text-xs text-gray-600 dark:text-slate-400">
                    <Globe className="h-3.5 w-3.5" />
                    {t('vezne.customerCountry')}
                  </Label>
                  <select
                    value={quickCountry}
                    onChange={(e) => setQuickCountry(e.target.value)}
                    className={`${field} px-3`}
                  >
                    <option value="IQ">IQ</option>
                    <option value="TR">TR</option>
                    <option value="KW">KW</option>
                    <option value="SA">SA</option>
                    <option value="AE">AE</option>
                    <option value="JO">JO</option>
                    <option value="LB">LB</option>
                    <option value="SY">SY</option>
                    <option value="OTHER">—</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 rounded-lg border border-dashed border-gray-300 bg-gray-50 p-3 dark:border-slate-700 dark:bg-slate-800/30">
                <div className="space-y-2 col-span-2">
                  <p className="text-[10px] uppercase tracking-wider text-gray-500 dark:text-slate-400">
                    {t('vezne.noIdRequired')}
                  </p>
                </div>
                <div className="space-y-2">
                  <Label className="flex items-center gap-1 text-xs text-gray-600 dark:text-slate-400">
                    <IdCard className="h-3.5 w-3.5" />
                    {t('vezne.idType')}
                  </Label>
                  <select
                    value={quickIdType}
                    onChange={(e) => setQuickIdType(e.target.value as IdTypeValue)}
                    className={`${field} px-3`}
                  >
                    <option value="">—</option>
                    {ID_TYPES.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {t(`vezne.idType${opt.value === 'ID_CARD' ? 'IdCard' : opt.value === 'PASSPORT' ? 'Passport' : opt.value === 'DRIVER_LICENSE' ? 'DriverLicense' : 'Other'}`)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label className="flex items-center gap-1 text-xs text-gray-600 dark:text-slate-400">
                    <Hash className="h-3.5 w-3.5" />
                    {t('vezne.idNumber')}
                  </Label>
                  <Input
                    value={quickIdNumber}
                    onChange={(e) => setQuickIdNumber(e.target.value)}
                    disabled={!quickIdType}
                    className={inputClass + ' font-mono'}
                    placeholder="A12345678"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                  onClick={() => setQuickCustomerOpen(false)}
                >
                  {t('common.cancel')}
                </Button>
                <Button
                  type="submit"
                  className="flex-1 bg-blue-600 text-white hover:bg-blue-700"
                  disabled={addCustomerMutation.isPending || !quickName.trim()}
                >
                  <UserPlus className="mr-2 h-4 w-4" />
                  {t('vezne.addCustomer')}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
      <Receipt80mmModal receipt={printReceipt} open={!!printReceipt} onClose={() => setPrintReceipt(null)} />
    </div>
  );
}
