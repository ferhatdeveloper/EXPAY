import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Coins, FilePlus2, Package, Scale } from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { GoldJewelerNav } from '@/components/shared/GoldJewelerNav';
import { PageShell } from '@/components/ui/page-shell';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import { useBranchId } from '@/hooks/use-branch-id';
import { useQuoteCurrency } from '@/hooks/use-quote-currency';
import { currentNumberLocale, formatCash } from '@/lib/format';
import {
  GOLD_PRODUCTS,
  GOLD_PURITIES,
  SILVER_PURITIES,
  parseDecimal,
  productsForMetal,
  roundCashAmount,
  type GoldProductKind,
} from '@/lib/gold-counter';
import type { GoldCatalogProduct } from '@/pages/vezne/GoldCatalogPanel';

type Wholesaler = {
  id: string;
  code?: string | null;
  fullName: string;
  partyType?: string;
};

type InvoiceRow = {
  id: string;
  invoiceNo: string;
  currencyCode: string;
  totalAmount: number | string;
  paidAmount: number | string;
  unpaidAmount: number | string;
  invoiceDate: string;
  customer?: { fullName?: string | null } | null;
  lines?: Array<{ product?: { name?: string | null } | null; quantity: number | string; grams: number | string }>;
};

type LineDraft = {
  key: string;
  mode: 'existing' | 'new';
  productId: string;
  name: string;
  productKind: GoldProductKind;
  metalCode: 'XAU' | 'XAG';
  purity: string;
  unitGrams: string;
  imageFile: File | null;
  barcode: string;
  modelCode: string;
  laborAmount: string;
  quantity: string;
  grams: string;
  unitCost: string;
};

function fmt(n: number, digits = 2) {
  return n.toLocaleString(currentNumberLocale(), {
    minimumFractionDigits: digits,
    maximumFractionDigits: 4,
  });
}

function readFileAsBase64(file: File): Promise<{ mimeType: string; dataBase64: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve({ mimeType: file.type, dataBase64: String(reader.result || '') });
    };
    reader.onerror = () => reject(reader.error ?? new Error('read failed'));
    reader.readAsDataURL(file);
  });
}

function emptyLine(asNew: boolean): LineDraft {
  return {
    key: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    mode: asNew ? 'new' : 'existing',
    productId: '',
    name: '',
    productKind: 'CEYREK',
    metalCode: 'XAU',
    purity: '0.916',
    unitGrams: String(GOLD_PRODUCTS.CEYREK.unitGrams ?? ''),
    imageFile: null,
    barcode: '',
    modelCode: '',
    laborAmount: '0',
    quantity: '1',
    grams: '1',
    unitCost: '',
  };
}

export function GoldPurchasePage() {
  const { t } = useTranslation();
  const branchId = useBranchId() ?? '';
  const quoteCurrency = useQuoteCurrency();
  const qc = useQueryClient();
  const [params] = useSearchParams();
  const startNew = params.get('new') === '1';
  const presetProductId = params.get('productId') ?? '';

  const [customerId, setCustomerId] = useState('');
  const [newWholesalerName, setNewWholesalerName] = useState('');
  const [currencyCode, setCurrencyCode] = useState<'IQD' | 'TRY'>(quoteCurrency);
  const [paidAmount, setPaidAmount] = useState('0');
  const [note, setNote] = useState('');
  const [lines, setLines] = useState<LineDraft[]>([emptyLine(startNew)]);
  const [payDraft, setPayDraft] = useState<Record<string, string>>({});

  useEffect(() => {
    setCurrencyCode(quoteCurrency);
  }, [quoteCurrency]);

  const productsQ = useQuery({
    queryKey: ['gold-counter-products', branchId],
    enabled: Boolean(branchId),
    queryFn: () =>
      api.get('/gold-counter/products', { params: { branchId } }).then((r) => r.data as GoldCatalogProduct[]),
  });

  const wholesalersQ = useQuery({
    queryKey: ['gold-wholesalers', branchId],
    enabled: Boolean(branchId),
    queryFn: () =>
      api
        .get('/customers', { params: { branchId, partyType: 'WHOLESALER' } })
        .then((r) => (Array.isArray(r.data) ? r.data : []) as Wholesaler[]),
  });

  const invoicesQ = useQuery({
    queryKey: ['gold-purchases', branchId],
    enabled: Boolean(branchId),
    queryFn: () => api.get('/gold-counter/purchases', { params: { branchId } }).then((r) => r.data as InvoiceRow[]),
  });

  const balancesQ = useQuery({
    queryKey: ['customer-balances', branchId],
    enabled: Boolean(branchId),
    queryFn: () =>
      api.get('/customers/balances/all', { params: { branchId } }).then(
        (r) =>
          (Array.isArray(r.data) ? r.data : []) as Array<{
            customerId: string;
            partyType?: string;
            balances: Array<{ currencyCode: string; balance: number }>;
          }>,
      ),
  });

  useEffect(() => {
    if (!presetProductId) return;
    setLines((prev) => {
      if (prev.some((line) => line.productId === presetProductId)) return prev;
      const next = emptyLine(false);
      next.productId = presetProductId;
      return [next];
    });
  }, [presetProductId]);

  const products = productsQ.data ?? [];
  const digits = currencyCode === 'TRY' ? 2 : 0;

  const previewTotal = useMemo(() => {
    return lines.reduce((sum, line) => {
      const product = products.find((row) => row.id === line.productId);
      const piece = line.mode === 'new' ? GOLD_PRODUCTS[line.productKind].piece : Boolean(product?.piece);
      const qty = piece ? parseDecimal(line.quantity) : parseDecimal(line.grams);
      return sum + qty * parseDecimal(line.unitCost);
    }, 0);
  }, [lines, products]);

  const unpaidPreview = Math.max(0, roundCashAmount(previewTotal, currencyCode) - roundCashAmount(parseDecimal(paidAmount), currencyCode));

  const selectedBalance = useMemo(() => {
    const row = (balancesQ.data ?? []).find((item) => item.customerId === customerId);
    return row?.balances.find((b) => b.currencyCode === currencyCode)?.balance ?? 0;
  }, [balancesQ.data, customerId, currencyCode]);

  const createWholesaler = useMutation({
    mutationFn: () =>
      api
        .post('/customers', {
          branchId,
          fullName: newWholesalerName.trim(),
          partyType: 'WHOLESALER',
          code: `TOP-${Date.now().toString().slice(-6)}`,
        })
        .then((r) => r.data as Wholesaler),
    onSuccess: (row) => {
      toast.success(t('gold.wholesalerSaved'));
      setCustomerId(row.id);
      setNewWholesalerName('');
      qc.invalidateQueries({ queryKey: ['gold-wholesalers', branchId] });
      qc.invalidateQueries({ queryKey: ['customers', branchId] });
    },
    onError: (e: { response?: { data?: { message?: string } } }) =>
      toast.error(e.response?.data?.message ?? t('common.error')),
  });

  const save = useMutation({
    mutationFn: async () => {
      if (!customerId) throw new Error(t('gold.wholesalerRequired'));
      const payloadLines = [];
      for (const line of lines) {
        if (line.mode === 'new') {
          if (!line.imageFile) throw new Error(t('gold.imageRequired'));
          const encoded = await readFileAsBase64(line.imageFile);
          const uploaded = await api
            .post('/gold-counter/products/image', encoded)
            .then((r) => r.data as { url: string });
          payloadLines.push({
            newProduct: {
              name: line.name,
              productKind: line.productKind,
              metalCode: line.metalCode,
              purity: Number(line.purity),
              piece: GOLD_PRODUCTS[line.productKind].piece,
              unitGrams: GOLD_PRODUCTS[line.productKind].piece
                ? Number(line.unitGrams) || GOLD_PRODUCTS[line.productKind].unitGrams
                : undefined,
              imageUrl: uploaded.url,
              barcode: line.barcode || undefined,
              modelCode: line.modelCode || undefined,
              laborAmount: parseDecimal(line.laborAmount) || 0,
            },
            quantity: parseDecimal(line.quantity) || undefined,
            grams: parseDecimal(line.grams) || undefined,
            unitCost: parseDecimal(line.unitCost),
          });
        } else {
          payloadLines.push({
            productId: line.productId,
            quantity: parseDecimal(line.quantity) || undefined,
            grams: parseDecimal(line.grams) || undefined,
            unitCost: parseDecimal(line.unitCost),
          });
        }
      }
      return api
        .post('/gold-counter/purchases', {
          branchId,
          customerId,
          currencyCode,
          paidAmount: parseDecimal(paidAmount) || 0,
          note: note || undefined,
          lines: payloadLines,
        })
        .then((r) => r.data);
    },
    onSuccess: () => {
      toast.success(t('gold.purchaseSaved'));
      setLines([emptyLine(false)]);
      setPaidAmount('0');
      setNote('');
      qc.invalidateQueries({ queryKey: ['gold-purchases', branchId] });
      qc.invalidateQueries({ queryKey: ['gold-counter-products', branchId] });
      qc.invalidateQueries({ queryKey: ['gold-counter-stock', branchId] });
      qc.invalidateQueries({ queryKey: ['customer-balances', branchId] });
      qc.invalidateQueries({ queryKey: ['customer-movements', branchId] });
      qc.invalidateQueries({ queryKey: ['cash-balances', branchId] });
    },
    onError: (e: { message?: string; response?: { data?: { message?: string } } }) =>
      toast.error(e.response?.data?.message ?? e.message ?? t('common.error')),
  });

  const pay = useMutation({
    mutationFn: (invoice: InvoiceRow) =>
      api
        .post(`/gold-counter/purchases/${invoice.id}/pay`, {
          branchId,
          amount: parseDecimal(payDraft[invoice.id] ?? ''),
        })
        .then((r) => r.data),
    onSuccess: (_data, invoice) => {
      toast.success(t('gold.purchasePaid'));
      setPayDraft((prev) => ({ ...prev, [invoice.id]: '' }));
      qc.invalidateQueries({ queryKey: ['gold-purchases', branchId] });
      qc.invalidateQueries({ queryKey: ['customer-balances', branchId] });
      qc.invalidateQueries({ queryKey: ['customer-movements', branchId] });
      qc.invalidateQueries({ queryKey: ['cash-balances', branchId] });
    },
    onError: (e: { response?: { data?: { message?: string } } }) =>
      toast.error(e.response?.data?.message ?? t('common.error')),
  });

  const updateLine = (key: string, patch: Partial<LineDraft>) => {
    setLines((prev) => prev.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  };

  return (
    <PageShell>
      <PageHeader icon={FilePlus2} title={t('gold.purchaseTitle')} description={t('gold.purchaseSubtitle')} />
      <GoldJewelerNav current="/vezne/gold-purchase" />
      <nav
        aria-label={t('gold.purchaseNav')}
        className="grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap sm:gap-2"
      >
        <Link
          to="/vezne/gold"
          title={t('gold.openCounterPage')}
          className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2 text-xs font-semibold text-slate-800 hover:bg-amber-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-amber-950/40 sm:min-w-[7.5rem] sm:px-3 sm:text-sm"
        >
          <Coins className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">{t('gold.jumpCounter')}</span>
        </Link>
        <Link
          to="/vezne/gold-stock"
          title={t('gold.openStockPage')}
          className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2 text-xs font-semibold text-slate-800 hover:bg-amber-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-amber-950/40 sm:min-w-[7.5rem] sm:px-3 sm:text-sm"
        >
          <Package className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">{t('gold.jumpStock')}</span>
        </Link>
        <Link
          to="/vezne/gold-debts"
          title={t('gold.debtsTitle')}
          className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2 text-xs font-semibold text-slate-800 hover:bg-amber-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-amber-950/40 sm:min-w-[7.5rem] sm:px-3 sm:text-sm"
        >
          <Scale className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">{t('gold.jumpCari')}</span>
        </Link>
      </nav>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle>{t('gold.purchaseForm')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="purchase-wholesaler">{t('gold.wholesaler')}</Label>
              <select
                id="purchase-wholesaler"
                className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
              >
                <option value="">{t('gold.wholesalerSelect')}</option>
                {(wholesalersQ.data ?? []).map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="purchase-currency">{t('gold.invoiceCurrency')}</Label>
              <select
                id="purchase-currency"
                className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
                value={currencyCode}
                onChange={(e) => setCurrencyCode(e.target.value as 'IQD' | 'TRY')}
              >
                <option value="TRY">TRY / TL</option>
                <option value="IQD">IQD</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto]">
            <Input
              value={newWholesalerName}
              onChange={(e) => setNewWholesalerName(e.target.value)}
              placeholder={t('gold.wholesalerNamePlaceholder')}
            />
            <Button
              type="button"
              variant="outline"
              disabled={createWholesaler.isPending || newWholesalerName.trim().length < 2}
              onClick={() => createWholesaler.mutate()}
            >
              {t('gold.addWholesaler')}
            </Button>
          </div>

          {customerId ? (
            <p className="text-sm text-amber-800 dark:text-amber-200">
              {t('gold.wholesalerBalance')}: {formatCash(selectedBalance, currencyCode)}
            </p>
          ) : null}

          {lines.map((line, index) => {
            const product = products.find((row) => row.id === line.productId);
            const piece = line.mode === 'new' ? GOLD_PRODUCTS[line.productKind].piece : Boolean(product?.piece);
            const kindOptions = productsForMetal(line.metalCode, 'SELL').filter((kind) => kind !== 'HURDA');
            const purityOptions = line.metalCode === 'XAG' ? SILVER_PURITIES : GOLD_PURITIES;
            return (
              <div key={line.key} className="space-y-2 rounded-xl border border-gray-200 p-3 dark:border-slate-700">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium">
                    {t('gold.invoiceLine')} {index + 1}
                  </p>
                  {lines.length > 1 ? (
                    <button
                      type="button"
                      className="text-xs underline underline-offset-2"
                      onClick={() => setLines((prev) => prev.filter((row) => row.key !== line.key))}
                    >
                      {t('gold.removeLine')}
                    </button>
                  ) : null}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant={line.mode === 'existing' ? 'default' : 'outline'}
                    onClick={() => updateLine(line.key, { mode: 'existing' })}
                  >
                    {t('gold.existingProduct')}
                  </Button>
                  <Button
                    type="button"
                    variant={line.mode === 'new' ? 'default' : 'outline'}
                    onClick={() => updateLine(line.key, { mode: 'new' })}
                  >
                    {t('gold.newProductOnInvoice')}
                  </Button>
                </div>
                {line.mode === 'existing' ? (
                  <select
                    className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
                    value={line.productId}
                    onChange={(e) => updateLine(line.key, { productId: e.target.value })}
                  >
                    <option value="">{t('gold.selectProduct')}</option>
                    {products.map((row) => (
                      <option key={row.id} value={row.id}>
                        {row.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <Input
                      value={line.name}
                      onChange={(e) => updateLine(line.key, { name: e.target.value })}
                      placeholder={t('gold.productName')}
                    />
                    <select
                      className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
                      value={line.metalCode}
                      onChange={(e) => updateLine(line.key, { metalCode: e.target.value as 'XAU' | 'XAG' })}
                    >
                      <option value="XAU">{t('gold.goldItem')}</option>
                      <option value="XAG">{t('gold.silverItem')}</option>
                    </select>
                    <select
                      className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
                      value={line.productKind}
                      onChange={(e) => {
                        const next = e.target.value as GoldProductKind;
                        updateLine(line.key, {
                          productKind: next,
                          purity: String(line.metalCode === 'XAG' ? 0.925 : GOLD_PRODUCTS[next].defaultPurity),
                          unitGrams: String(GOLD_PRODUCTS[next].unitGrams ?? ''),
                        });
                      }}
                    >
                      {kindOptions.map((kind) => (
                        <option key={kind} value={kind}>
                          {t(GOLD_PRODUCTS[kind].labelKey)}
                        </option>
                      ))}
                    </select>
                    <select
                      className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
                      value={line.purity}
                      onChange={(e) => updateLine(line.key, { purity: e.target.value })}
                    >
                      {purityOptions.map((opt) => (
                        <option key={opt.id} value={String(opt.purity)}>
                          {t(opt.labelKey)}
                        </option>
                      ))}
                    </select>
                    {piece ? (
                      <Input
                        inputMode="decimal"
                        value={line.unitGrams}
                        onChange={(e) => updateLine(line.key, { unitGrams: e.target.value })}
                        placeholder={t('gold.standardWeight')}
                      />
                    ) : null}
                    <Input
                      value={line.barcode}
                      onChange={(e) => updateLine(line.key, { barcode: e.target.value })}
                      placeholder={t('gold.barcode')}
                    />
                    <Input
                      value={line.modelCode}
                      onChange={(e) => updateLine(line.key, { modelCode: e.target.value })}
                      placeholder={t('gold.modelCode')}
                    />
                    <Input
                      inputMode="decimal"
                      value={line.laborAmount}
                      onChange={(e) => updateLine(line.key, { laborAmount: e.target.value })}
                      placeholder={t('gold.labor', { currency: currencyCode })}
                    />
                    <Input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => updateLine(line.key, { imageFile: e.target.files?.[0] ?? null })}
                    />
                  </div>
                )}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {piece ? (
                    <div>
                      <Label>{t('gold.quantity')}</Label>
                      <Input
                        inputMode="decimal"
                        value={line.quantity}
                        onChange={(e) => updateLine(line.key, { quantity: e.target.value })}
                      />
                    </div>
                  ) : (
                    <div>
                      <Label>{t('gold.grams')}</Label>
                      <Input
                        inputMode="decimal"
                        value={line.grams}
                        onChange={(e) => updateLine(line.key, { grams: e.target.value })}
                      />
                    </div>
                  )}
                  <div>
                    <Label>
                      {t('gold.unitCost')} ({currencyCode})
                    </Label>
                    <Input
                      inputMode="decimal"
                      value={line.unitCost}
                      onChange={(e) => updateLine(line.key, { unitCost: e.target.value })}
                    />
                  </div>
                </div>
              </div>
            );
          })}

          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => setLines((prev) => [...prev, emptyLine(false)])}>
              {t('gold.addInvoiceLine')}
            </Button>
            <Button type="button" variant="outline" onClick={() => setLines((prev) => [...prev, emptyLine(true)])}>
              {t('gold.addNewProductLine')}
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="purchase-paid">{t('gold.paidAmount')}</Label>
              <Input
                id="purchase-paid"
                inputMode="decimal"
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="purchase-note">{t('gold.invoiceNote')}</Label>
              <Input id="purchase-note" value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
          </div>

          <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-3 dark:border-amber-700 dark:bg-amber-950/40">
            <p className="text-sm">
              {t('gold.invoiceTotal')}: <bdi>{formatCash(roundCashAmount(previewTotal, currencyCode), currencyCode)}</bdi>
            </p>
            <p className="text-sm">
              {t('gold.unpaidAmount')}: <bdi>{formatCash(unpaidPreview, currencyCode)}</bdi>
            </p>
          </div>

          <Button type="button" disabled={save.isPending} onClick={() => save.mutate()}>
            {t('gold.savePurchase')}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle>{t('gold.recentPurchases')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {(invoicesQ.data ?? []).length === 0 ? (
            <p className="text-gray-500">{t('gold.noPurchases')}</p>
          ) : (
            (invoicesQ.data ?? []).map((invoice) => {
              const unpaid = Number(invoice.unpaidAmount);
              return (
                <div key={invoice.id} className="space-y-2 rounded-lg border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono">{invoice.invoiceNo}</span>
                    <span>{invoice.customer?.fullName}</span>
                  </div>
                  <p>
                    {fmt(Number(invoice.totalAmount), invoice.currencyCode === 'TRY' ? 2 : 0)} {invoice.currencyCode} ·{' '}
                    {t('gold.unpaidAmount')}: {fmt(unpaid, invoice.currencyCode === 'TRY' ? 2 : 0)}
                  </p>
                  {unpaid > 0 ? (
                    <div className="flex items-end gap-2">
                      <div className="min-w-0 flex-1">
                        <Label htmlFor={`pay-${invoice.id}`}>{t('gold.payInvoice')}</Label>
                        <Input
                          id={`pay-${invoice.id}`}
                          inputMode="decimal"
                          value={payDraft[invoice.id] ?? ''}
                          onChange={(e) => setPayDraft((prev) => ({ ...prev, [invoice.id]: e.target.value }))}
                        />
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        disabled={pay.isPending || !(parseDecimal(payDraft[invoice.id] ?? '') > 0)}
                        onClick={() => pay.mutate(invoice)}
                      >
                        {t('gold.payInvoiceSave')}
                      </Button>
                    </div>
                  ) : (
                    <p className="text-xs text-emerald-700 dark:text-emerald-300">{t('gold.invoiceSettled')}</p>
                  )}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </PageShell>
  );
}
