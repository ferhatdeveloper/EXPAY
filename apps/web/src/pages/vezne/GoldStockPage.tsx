import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Link } from 'react-router-dom';
import { Package } from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { GoldJewelerNav } from '@/components/shared/GoldJewelerNav';
import { PageShell } from '@/components/ui/page-shell';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import { useBranchId } from '@/hooks/use-branch-id';
import { currentNumberLocale } from '@/lib/format';
import { useQuoteCurrency } from '@/hooks/use-quote-currency';
import {
  GOLD_PRODUCTS,
  GOLD_PURITIES,
  SILVER_PURITIES,
  productsForMetal,
  type GoldProductKind,
} from '@/lib/gold-counter';
import type { GoldCatalogProduct } from '@/pages/vezne/GoldCatalogPanel';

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
      const result = String(reader.result || '');
      resolve({ mimeType: file.type, dataBase64: result });
    };
    reader.onerror = () => reject(reader.error ?? new Error('read failed'));
    reader.readAsDataURL(file);
  });
}

function parseAmount(raw: string) {
  return Number(String(raw).replace(',', '.'));
}

export function GoldStockPage() {
  const { t } = useTranslation();
  const quoteCurrency = useQuoteCurrency();
  const branchId = useBranchId() ?? '';
  const qc = useQueryClient();
  const [metalCode, setMetalCode] = useState<'XAU' | 'XAG'>('XAU');
  const [name, setName] = useState('');
  const [productKind, setProductKind] = useState<GoldProductKind>('CEYREK');
  const [purity, setPurity] = useState('0.916');
  const [unitGrams, setUnitGrams] = useState(String(GOLD_PRODUCTS.CEYREK.unitGrams ?? ''));
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [barcode, setBarcode] = useState('');
  const [modelCode, setModelCode] = useState('');
  const [laborAmount, setLaborAmount] = useState('0');
  const [adjustDraft, setAdjustDraft] = useState<Record<string, string>>({});
  const [cardDraft, setCardDraft] = useState<Record<string, { barcode: string; modelCode: string; laborAmount: string }>>({});

  const stockQ = useQuery({
    queryKey: ['gold-counter-stock', branchId],
    enabled: Boolean(branchId),
    queryFn: () => api.get('/gold-counter/stock', { params: { branchId } }).then((r) => r.data),
  });

  const productsQ = useQuery({
    queryKey: ['gold-counter-products', branchId],
    enabled: Boolean(branchId),
    queryFn: () =>
      api.get('/gold-counter/products', { params: { branchId } }).then((r) => r.data as GoldCatalogProduct[]),
  });

  const kindOptions = productsForMetal(metalCode, 'SELL').filter((kind) => kind !== 'HURDA');
  const purityOptions = metalCode === 'XAG' ? SILVER_PURITIES : GOLD_PURITIES;
  const piece = GOLD_PRODUCTS[productKind]?.piece ?? false;

  useEffect(() => {
    if (!kindOptions.some((kind) => kind === productKind)) {
      const next = kindOptions[0] ?? 'GRAM';
      setProductKind(next);
      setPurity(String(metalCode === 'XAG' ? 0.925 : GOLD_PRODUCTS[next].defaultPurity));
      setUnitGrams(String(GOLD_PRODUCTS[next].unitGrams ?? ''));
    }
  }, [kindOptions, productKind, metalCode]);

  const visible = useMemo(
    () => (productsQ.data ?? []).filter((row) => row.metalCode === metalCode),
    [productsQ.data, metalCode],
  );

  const invalidateStock = () => {
    qc.invalidateQueries({ queryKey: ['gold-counter-products', branchId] });
    qc.invalidateQueries({ queryKey: ['gold-counter-stock', branchId] });
    qc.invalidateQueries({ queryKey: ['vezne-monitor', branchId] });
    qc.invalidateQueries({ queryKey: ['cash-balances', branchId] });
  };

  const createProduct = useMutation({
    mutationFn: async () => {
      if (!imageFile) throw new Error(t('gold.imageRequired'));
      const encoded = await readFileAsBase64(imageFile);
      const uploaded = await api
        .post('/gold-counter/products/image', encoded)
        .then((r) => r.data as { url: string });
      return api
        .post('/gold-counter/products', {
          branchId,
          name,
          productKind,
          metalCode,
          purity: Number(purity),
          piece,
          unitGrams: piece ? Number(unitGrams) || GOLD_PRODUCTS[productKind].unitGrams : undefined,
          imageUrl: uploaded.url,
          barcode: barcode || undefined,
          modelCode: modelCode || undefined,
          laborAmount: parseAmount(laborAmount) || 0,
        })
        .then((r) => r.data as GoldCatalogProduct);
    },
    onSuccess: () => {
      toast.success(t('gold.productSaved'));
      setName('');
      setImageFile(null);
      setBarcode('');
      setModelCode('');
      setLaborAmount('0');
      qc.invalidateQueries({ queryKey: ['gold-counter-products', branchId] });
    },
    onError: (e: { message?: string; response?: { data?: { message?: string } } }) =>
      toast.error(e.response?.data?.message ?? e.message ?? t('common.error')),
  });

  const stockAdjust = useMutation({
    mutationFn: (product: GoldCatalogProduct) => {
      const amount = parseAmount(adjustDraft[product.id] ?? '');
      return api
        .post(`/gold-counter/products/${product.id}/stock-adjust`, {
          branchId,
          quantity: product.piece ? amount : undefined,
          grams: product.piece ? undefined : amount,
        })
        .then((r) => r.data);
    },
    onSuccess: (_data, product) => {
      toast.success(t('gold.stockAdjustSaved'));
      setAdjustDraft((prev) => ({ ...prev, [product.id]: '' }));
      invalidateStock();
    },
    onError: (e: { response?: { data?: { message?: string } } }) =>
      toast.error(e.response?.data?.message ?? t('common.error')),
  });

  const saveCard = useMutation({
    mutationFn: (product: GoldCatalogProduct) => {
      const draft = cardDraft[product.id];
      return api
        .post(`/jeweler/products/${product.id}/card`, {
          branchId,
          barcode: draft?.barcode ?? product.barcode ?? '',
          modelCode: draft?.modelCode ?? product.modelCode ?? '',
          laborAmount: parseAmount(draft?.laborAmount ?? String(product.laborAmount ?? 0)) || 0,
        })
        .then((r) => r.data);
    },
    onSuccess: () => {
      toast.success(t('gold.cardSaved'));
      qc.invalidateQueries({ queryKey: ['gold-counter-products', branchId] });
    },
    onError: (e: { response?: { data?: { message?: string } } }) =>
      toast.error(e.response?.data?.message ?? t('common.error')),
  });

  const metalRow = (stockQ.data?.metals ?? []).find(
    (row: { metalCode: string }) => row.metalCode === metalCode,
  );

  return (
    <PageShell>
      <PageHeader icon={Package} title={t('gold.stockTitle')} description={t('gold.stockSubtitle')} />
      <GoldJewelerNav current="/vezne/gold-stock" />

      <div className="grid grid-cols-2 gap-2">
        <Button
          type="button"
          variant={metalCode === 'XAU' ? 'default' : 'outline'}
          onClick={() => setMetalCode('XAU')}
        >
          {t('gold.goldItem')}
        </Button>
        <Button
          type="button"
          variant={metalCode === 'XAG' ? 'default' : 'outline'}
          onClick={() => setMetalCode('XAG')}
        >
          {t('gold.silverItem')}
        </Button>
      </div>

      <Card>
        <CardContent className="p-3 sm:p-4">
          <p className="text-xs text-gray-500">
            {metalCode === 'XAU' ? t('gold.goldItem') : t('gold.silverItem')} · {t('gold.stock')}
          </p>
          <p className="font-mono text-base font-semibold sm:text-lg">
            {fmt(Number(metalRow?.cashGrams ?? 0), 4)} g
          </p>
          <p className="text-xs text-gray-500">
            {t('gold.drawerStock')}: {fmt(Number(metalRow?.drawerGrams ?? 0), 4)} g ·{' '}
            {metalRow?.drawerStatus === 'OPEN' ? t('status.open') : t('status.closed')}
          </p>
        </CardContent>
      </Card>
      <p className="text-sm text-amber-800 dark:text-amber-200">{t('gold.stockDrawerHint')}</p>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle>{t('gold.addProductTitle')}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Label htmlFor="gold-stock-name">{t('gold.productName')}</Label>
            <Input id="gold-stock-name" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="gold-stock-barcode">{t('gold.barcode')}</Label>
            <Input id="gold-stock-barcode" value={barcode} onChange={(e) => setBarcode(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="gold-stock-model">{t('gold.modelCode')}</Label>
            <Input id="gold-stock-model" value={modelCode} onChange={(e) => setModelCode(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="gold-stock-labor">{t('gold.labor', { currency: quoteCurrency })}</Label>
            <Input
              id="gold-stock-labor"
              inputMode="decimal"
              value={laborAmount}
              onChange={(e) => setLaborAmount(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="gold-stock-kind">{t('gold.product')}</Label>
            <select
              id="gold-stock-kind"
              className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
              value={productKind}
              onChange={(e) => {
                const next = e.target.value as GoldProductKind;
                setProductKind(next);
                setPurity(String(metalCode === 'XAG' ? 0.925 : GOLD_PRODUCTS[next].defaultPurity));
                setUnitGrams(String(GOLD_PRODUCTS[next].unitGrams ?? ''));
              }}
            >
              {kindOptions.map((kind) => (
                <option key={kind} value={kind}>
                  {t(GOLD_PRODUCTS[kind].labelKey)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor="gold-stock-purity">{t('gold.ayar')}</Label>
            <select
              id="gold-stock-purity"
              className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
              value={purity}
              onChange={(e) => setPurity(e.target.value)}
            >
              {purityOptions.map((opt) => (
                <option key={opt.id} value={String(opt.purity)}>
                  {t(opt.labelKey)}
                </option>
              ))}
            </select>
          </div>
          {piece ? (
            <div>
              <Label htmlFor="gold-stock-unit">{t('gold.standardWeight')}</Label>
              <Input
                id="gold-stock-unit"
                inputMode="decimal"
                value={unitGrams}
                onChange={(e) => setUnitGrams(e.target.value)}
              />
            </div>
          ) : null}
          <div className={piece ? '' : 'sm:col-span-2'}>
            <Label htmlFor="gold-stock-image">{t('gold.productImage')}</Label>
            <Input
              id="gold-stock-image"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
            />
          </div>
          <div className="sm:col-span-2">
            <Button
              type="button"
              disabled={createProduct.isPending || !name.trim() || !imageFile}
              onClick={() => createProduct.mutate()}
            >
              {t('gold.addProduct')}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle>{t('gold.stockListTitle')}</CardTitle>
        </CardHeader>
        <CardContent>
          {visible.length === 0 ? (
            <p className="text-sm text-gray-500">{t('gold.noCatalog')}</p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {visible.map((product) => {
                const stockLabel = product.piece
                  ? `${fmt(product.stockQty, 0)} ${t('gold.quantity')}`
                  : `${fmt(product.stockGrams, 4)} g`;
                const adjustRaw = adjustDraft[product.id] ?? '';
                const adjustAmount = parseAmount(adjustRaw);
                return (
                  <div
                    key={product.id}
                    className="overflow-hidden rounded-xl border border-gray-200 bg-white text-start dark:border-slate-700 dark:bg-slate-900"
                  >
                    <div className="aspect-[4/3] bg-slate-100 dark:bg-slate-800">
                      {product.imageUrl ? (
                        <img
                          src={product.imageUrl}
                          alt={product.name}
                          className="h-full w-full object-cover"
                        />
                      ) : null}
                    </div>
                    <div className="space-y-1 p-2.5">
                      <p className="text-sm font-semibold leading-tight">{product.name}</p>
                      <p className="text-[11px] text-gray-500">
                        {t(GOLD_PRODUCTS[product.productKind]?.labelKey ?? 'gold.product')} · {t('gold.ayar')}{' '}
                        {fmt(product.purity, 3)} · {t('gold.milyem')} {product.milyem ?? Math.round(product.purity * 1000)} ·{' '}
                        {stockLabel}
                      </p>
                      <p className="text-[11px] text-gray-500">
                        {product.barcode || t('gold.noBarcode')}
                        {product.modelCode ? ` · ${product.modelCode}` : ''}
                        {product.fineGrams != null ? ` · ${t('gold.fineGrams')} ${fmt(product.fineGrams, 4)}` : ''}
                      </p>
                      <p className="font-mono text-sm font-semibold">
                        {fmt(product.sellPrice, quoteCurrency === 'TRY' ? 2 : 0)} {product.quoteCurrency || quoteCurrency}
                      </p>
                    </div>
                    <div className="space-y-3 border-t p-2.5">
                      <Link
                        className="inline-flex h-8 items-center rounded-md border border-input bg-background px-3 text-sm hover:bg-accent"
                        to={`/vezne/gold-purchase?productId=${product.id}`}
                      >
                        {t('gold.stockInViaInvoice')}
                      </Link>
                      <div className="grid grid-cols-3 gap-1.5">
                        <Input
                          value={cardDraft[product.id]?.barcode ?? product.barcode ?? ''}
                          onChange={(e) =>
                            setCardDraft((prev) => ({
                              ...prev,
                              [product.id]: {
                                barcode: e.target.value,
                                modelCode: prev[product.id]?.modelCode ?? product.modelCode ?? '',
                                laborAmount: prev[product.id]?.laborAmount ?? String(product.laborAmount ?? 0),
                              },
                            }))
                          }
                          placeholder={t('gold.barcode')}
                        />
                        <Input
                          value={cardDraft[product.id]?.modelCode ?? product.modelCode ?? ''}
                          onChange={(e) =>
                            setCardDraft((prev) => ({
                              ...prev,
                              [product.id]: {
                                barcode: prev[product.id]?.barcode ?? product.barcode ?? '',
                                modelCode: e.target.value,
                                laborAmount: prev[product.id]?.laborAmount ?? String(product.laborAmount ?? 0),
                              },
                            }))
                          }
                          placeholder={t('gold.modelCode')}
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={saveCard.isPending}
                          onClick={() => saveCard.mutate(product)}
                        >
                          {t('gold.saveCard')}
                        </Button>
                      </div>
                      <div className="flex items-end gap-2">
                        <div className="min-w-0 flex-1">
                          <Label htmlFor={`gold-stock-adjust-${product.id}`}>{t('gold.stockAdjust')}</Label>
                          <Input
                            id={`gold-stock-adjust-${product.id}`}
                            inputMode="decimal"
                            value={adjustRaw}
                            onChange={(e) =>
                              setAdjustDraft((prev) => ({ ...prev, [product.id]: e.target.value }))
                            }
                            placeholder={product.piece ? t('gold.quantity') : t('gold.grams')}
                          />
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={stockAdjust.isPending || adjustRaw.trim() === '' || !(adjustAmount >= 0)}
                          onClick={() => stockAdjust.mutate(product)}
                        >
                          {t('gold.stockAdjustSave')}
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </PageShell>
  );
}
