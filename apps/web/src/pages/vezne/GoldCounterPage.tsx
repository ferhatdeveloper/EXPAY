import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Link, useNavigate } from 'react-router-dom';
import { Check, Coins, FilePlus2, Package, Search } from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { GoldJewelerNav } from '@/components/shared/GoldJewelerNav';
import { PageShell } from '@/components/ui/page-shell';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/cn';
import { Receipt80mmModal } from '@/components/shared/Receipt80mmModal';
import type { PrintableReceipt } from '@/lib/receipt-80mm';
import { api } from '@/lib/api';
import { useBranchId } from '@/hooks/use-branch-id';
import { IdCameraScanner } from '@/components/shared/IdCameraScanner';
import { currentNumberLocale, formatCash } from '@/lib/format';
import { useQuoteCurrency } from '@/hooks/use-quote-currency';
import {
  GOLD_PRODUCTS,
  GOLD_PURITIES,
  MARKET_GOLD_ITEMS,
  SILVER_PURITIES,
  defaultLaborMode,
  parseDecimal,
  previewGoldDeal,
  productsForMetal,
  type GoldLaborMode,
  type GoldProductKind,
  type GoldWorkMode,
} from '@/lib/gold-counter';
import { buildMarketAssets, type PublicRateRow } from '@/lib/market-rates';
import { useSettingsStore } from '@/stores/settings-store';
import { GoldCatalogPanel, type GoldCatalogProduct } from '@/pages/vezne/GoldCatalogPanel';

type DealRow = {
  id: string;
  dealNo: string;
  dealType: 'BUY' | 'SELL';
  dealKind?: string | null;
  productKind?: string | null;
  metalCode: string;
  quantity?: number | string | null;
  grams: number;
  purity: number;
  fireGrams?: number | string | null;
  fineGrams?: number | string | null;
  ratePerGram: number;
  laborIqd?: number | string | null;
  laborMode?: string | null;
  iqdAmount: number;
  currencyCode?: string | null;
  customerName?: string | null;
  idType?: string | null;
  idNumber?: string | null;
  description?: string | null;
  status: string;
  dealDate: string;
  user?: { fullName?: string | null; username?: string | null } | null;
};

type CustomerLite = {
  id: string;
  code?: string | null;
  fullName: string;
  phone?: string | null;
  idType?: string | null;
  idNumber?: string | null;
};

const ID_TYPES = ['ID_CARD', 'PASSPORT', 'DRIVER_LICENSE', 'OTHER'] as const;

function fmt(n: number, digits = 2) {
  return n.toLocaleString(currentNumberLocale(), {
    minimumFractionDigits: digits,
    maximumFractionDigits: 4,
  });
}

function productLabel(kind: string | null | undefined, t: (key: string) => string) {
  const product = kind && kind in GOLD_PRODUCTS ? GOLD_PRODUCTS[kind as GoldProductKind] : GOLD_PRODUCTS.GRAM;
  return t(product.labelKey);
}

function defaultPurityFor(kind: GoldProductKind, metalCode: 'XAU' | 'XAG') {
  return metalCode === 'XAG' ? 0.925 : GOLD_PRODUCTS[kind].defaultPurity;
}

function ayarCaption(
  purity: number,
  metalCode: 'XAU' | 'XAG',
  t: (key: string) => string,
) {
  const options = metalCode === 'XAG' ? SILVER_PURITIES : GOLD_PURITIES;
  const match = options.find((opt) => opt.purity === purity);
  return match ? t(match.labelKey) : String(purity);
}

function productHint(
  kind: GoldProductKind,
  metalCode: 'XAU' | 'XAG',
  t: (key: string) => string,
) {
  const product = GOLD_PRODUCTS[kind];
  const ayar = ayarCaption(defaultPurityFor(kind, metalCode), metalCode, t);
  if (product.unitGrams) {
    return `${fmt(product.unitGrams, 3)} g · ${ayar}`;
  }
  return ayar;
}

function toReceipt(deal: DealRow, t: (key: string) => string, quoteCurrency: string): PrintableReceipt {
  const grams = Number(deal.grams);
  const purity = Number(deal.purity);
  const fireGrams = Number(deal.fireGrams ?? 0);
  const fineGrams = Number(deal.fineGrams) > 0 ? Number(deal.fineGrams) : (grams - fireGrams) * purity;
  const scrap = deal.dealKind === 'SCRAP';
  return {
    id: deal.id,
    receiptNo: deal.dealNo,
    receiptType: deal.dealType,
    currencyCode: deal.metalCode,
    foreignAmount: grams,
    rate: Number(deal.ratePerGram),
    tryAmount: Number(deal.iqdAmount),
    purity,
    fireGrams,
    fineGrams,
    laborIqd: Number(deal.laborIqd ?? 0),
    productLabel: `${scrap ? t('gold.scrapBuy') : deal.dealType === 'BUY' ? t('vezne.buy') : t('vezne.sell')} · ${productLabel(deal.productKind, t)}`,
    customerName: deal.customerName,
    idType: deal.idType,
    idNumber: deal.idNumber,
    description: deal.description,
    quoteCurrency: deal.currencyCode || quoteCurrency,
    status: deal.status,
    receiptDate: deal.dealDate,
    user: deal.user,
  };
}

export function GoldCounterPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const branchId = useBranchId() ?? '';
  const qc = useQueryClient();
  const baseCurrency = useSettingsStore((s) => s.baseCurrency);
  const quoteCurrency = useQuoteCurrency();
  const cashDigits = quoteCurrency === 'TRY' ? 2 : 0;
  const [workMode, setWorkMode] = useState<GoldWorkMode>('BUY');
  const [metalCode, setMetalCode] = useState<'XAU' | 'XAG'>('XAU');
  const [productKind, setProductKind] = useState<GoldProductKind>('GRAM');
  const [quantity, setQuantity] = useState('1');
  const [grams, setGrams] = useState('1');
  const [purity, setPurity] = useState('0.916');
  const [ratePerGram, setRatePerGram] = useState('');
  const [fireGrams, setFireGrams] = useState('');
  const [firePercent, setFirePercent] = useState('');
  const [laborIqd, setLaborIqd] = useState('');
  const [laborMode, setLaborMode] = useState<GoldLaborMode>('NONE');
  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerOpen, setCustomerOpen] = useState(false);
  const [idType, setIdType] = useState('');
  const [idNumber, setIdNumber] = useState('');
  const [printReceipt, setPrintReceipt] = useState<PrintableReceipt | null>(null);
  const [catalogProductId, setCatalogProductId] = useState('');
  const [catalogOpen, setCatalogOpen] = useState(false);

  const purityOptions = metalCode === 'XAG' ? SILVER_PURITIES : GOLD_PURITIES;
  const productOptions = productsForMetal(metalCode, workMode);
  const pieceProduct = GOLD_PRODUCTS[productKind].piece;

  const listQ = useQuery({
    queryKey: ['gold-counter', branchId],
    enabled: Boolean(branchId),
    queryFn: () => api.get('/gold-counter', { params: { branchId } }).then((r) => r.data as DealRow[]),
  });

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

  const quoteQ = useQuery({
    queryKey: ['gold-counter-quote', branchId, metalCode],
    enabled: Boolean(branchId),
    queryFn: () =>
      api.get('/gold-counter/quote', { params: { branchId, metalCode } }).then((r) => r.data as {
        buyRatePerGram: number;
        sellRatePerGram: number;
        products?: Array<{ productKind: GoldProductKind; buyPrice: number; sellPrice: number }>;
      }),
  });

  const ratesQ = useQuery({
    queryKey: ['gold-counter-market-rates', branchId, baseCurrency],
    enabled: Boolean(branchId),
    queryFn: async () => {
      try {
        const current = (await api.get('/exchange-rates/current', { params: { branchId } })).data as Array<{
          code: string;
          buyRate: number;
          sellRate: number;
        }>;
        if (Array.isArray(current) && current.length) {
          return current.map((r) => ({
            currency: r.code,
            buyRate: Number(r.buyRate),
            sellRate: Number(r.sellRate),
          })) as PublicRateRow[];
        }
      } catch {
        /* kamu kuruna düş */
      }
      const res = await fetch(`/api/public/exchange-rates?rateType=FREE&baseCurrency=${encodeURIComponent(baseCurrency)}`);
      if (!res.ok) return [] as PublicRateRow[];
      return (await res.json()) as PublicRateRow[];
    },
    refetchInterval: 15000,
  });

  const marketNames = useMemo(
    () => ({
      GA: t('mobile.gramGold'),
      CEYREK: t('mobile.quarterGold'),
      YARIM: t('mobile.halfGold'),
      TAM: t('mobile.fullGold'),
      ATA: t('mobile.ataGold'),
      BILEZIK22: t('mobile.bracelet22'),
      GUMUS: t('mobile.silverGram'),
    }),
    [t],
  );
  const marketAssets = useMemo(
    () => buildMarketAssets(ratesQ.data ?? [], marketNames, {}),
    [ratesQ.data, marketNames],
  );
  const marketItems = useMemo(
    () =>
      MARKET_GOLD_ITEMS.filter((item) => item.metalCode === metalCode).filter((item) =>
        productOptions.includes(item.kind),
      ),
    [metalCode, productOptions],
  );

  const customersQ = useQuery({
    queryKey: ['gold-counter-customers', branchId],
    enabled: Boolean(branchId),
    queryFn: () =>
      api
        .get('/customers', { params: { branchId, page: 1, pageSize: 200 } })
        .then((r) => (r.data?.items ?? r.data ?? []) as CustomerLite[])
        .catch(() => [] as CustomerLite[]),
  });

  const kycQ = useQuery({
    queryKey: ['kyc-threshold'],
    queryFn: () => api.get('/compliance/kyc-threshold').then((r) => r.data as { amount: number }),
    staleTime: 60_000,
  });

  const ensure = useMutation({
    mutationFn: async () => {
      await api.post('/gold-counter/ensure-till', { branchId, metalCode: 'XAU' });
      await api.post('/gold-counter/ensure-till', { branchId, metalCode: 'XAG' });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['gold-counter-stock', branchId] });
      qc.invalidateQueries({ queryKey: ['vezne-monitor', branchId] });
      qc.invalidateQueries({ queryKey: ['cash-balances', branchId] });
    },
    onError: (e: { response?: { data?: { message?: string } } }) =>
      toast.error(e.response?.data?.message ?? t('common.error')),
  });

  useEffect(() => {
    if (!branchId) return;
    ensure.mutate();
    // İlk açılışta sıfır bakiyeli maden kasası hazırlanır; nakit yazılmaz.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branchId]);

  useEffect(() => {
    setLaborMode(defaultLaborMode(workMode));
    if (workMode === 'SCRAP') {
      setProductKind((prev) => (prev === 'BILEZIK' || prev === 'GRAM' || prev === 'HURDA' ? prev : 'HURDA'));
    } else if (productKind === 'HURDA') {
      setProductKind('GRAM');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workMode]);

  useEffect(() => {
    if (!productOptions.includes(productKind)) {
      setProductKind(workMode === 'SCRAP' ? 'HURDA' : 'GRAM');
    }
  }, [metalCode, workMode, productKind, productOptions]);

  useEffect(() => {
    if (catalogProductId) return;
    const product = GOLD_PRODUCTS[productKind];
    setPurity(String(metalCode === 'XAG' ? 0.925 : product.defaultPurity));
    if (product.piece && product.unitGrams) {
      const qty = parseDecimal(quantity) || 1;
      setGrams(String(+(product.unitGrams * qty).toFixed(4)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productKind, metalCode, catalogProductId]);

  useEffect(() => {
    const catalog = (productsQ.data ?? []).find((row) => row.id === catalogProductId);
    const unitGrams = catalog?.piece ? catalog.unitGrams : GOLD_PRODUCTS[productKind].unitGrams;
    const piece = catalog ? catalog.piece : GOLD_PRODUCTS[productKind].piece;
    if (!piece || !unitGrams) return;
    const qty = parseDecimal(quantity) || 0;
    if (qty > 0) setGrams(String(+(unitGrams * qty).toFixed(4)));
  }, [quantity, productKind, catalogProductId, productsQ.data]);

  useEffect(() => {
    const quote = quoteQ.data;
    if (!quote) return;
    const next = workMode === 'SELL' ? quote.sellRatePerGram : quote.buyRatePerGram;
    if (next > 0) setRatePerGram(String(next));
  }, [quoteQ.data, workMode, metalCode]);

  const preview = useMemo(
    () =>
      previewGoldDeal({
        workMode,
        metalCode,
        productKind,
        quantity: parseDecimal(quantity) || 1,
        grams: parseDecimal(grams),
        purity: parseDecimal(purity),
        ratePerGram: parseDecimal(ratePerGram),
        fireGrams: parseDecimal(fireGrams),
        firePercent: parseDecimal(firePercent),
        laborIqd: parseDecimal(laborIqd),
        laborMode,
        quoteCurrency,
      }),
    [workMode, metalCode, productKind, quantity, grams, purity, ratePerGram, fireGrams, firePercent, laborIqd, laborMode, quoteCurrency],
  );

  const kycRequired =
    Boolean(kycQ.data?.amount) &&
    preview.iqdAmount + 0.00005 >= Number(kycQ.data?.amount) &&
    (!idType.trim() || !idNumber.trim());

  const filteredCustomers = useMemo(() => {
    const q = customerName.trim().toLocaleLowerCase('tr');
    const rows = customersQ.data ?? [];
    if (!q) return rows.slice(0, 8);
    return rows
      .filter((row) =>
        [row.fullName, row.code, row.phone, row.idNumber]
          .filter(Boolean)
          .some((value) => String(value).toLocaleLowerCase('tr').includes(q)),
      )
      .slice(0, 8);
  }, [customersQ.data, customerName]);

  const save = useMutation({
    mutationFn: () =>
      api
        .post('/gold-counter', {
          branchId,
          dealType: preview.dealType,
          dealKind: preview.dealKind,
          productKind,
          metalCode,
          quantity: parseDecimal(quantity) || 1,
          grams: parseDecimal(grams),
          purity: parseDecimal(purity),
          ratePerGram: parseDecimal(ratePerGram),
          fireGrams: parseDecimal(fireGrams) || undefined,
          firePercent: parseDecimal(firePercent) || undefined,
          laborIqd: parseDecimal(laborIqd) || 0,
          laborMode,
          customerId: customerId || undefined,
          customerName: customerName || undefined,
          idType: idType || undefined,
          idNumber: idNumber || undefined,
          catalogProductId: workMode === 'SELL' && catalogProductId ? catalogProductId : undefined,
        })
        .then((r) => r.data as DealRow),
    onSuccess: (deal) => {
      toast.success(t('gold.saved'));
      setPrintReceipt(toReceipt(deal, t, quoteCurrency));
      qc.invalidateQueries({ queryKey: ['gold-counter', branchId] });
      qc.invalidateQueries({ queryKey: ['gold-counter-stock', branchId] });
      qc.invalidateQueries({ queryKey: ['gold-counter-products', branchId] });
      qc.invalidateQueries({ queryKey: ['vezne-monitor', branchId] });
      qc.invalidateQueries({ queryKey: ['cash-balances', branchId] });
    },
    onError: (e: { response?: { data?: { message?: string } } }) =>
      toast.error(e.response?.data?.message ?? t('common.error')),
  });

  const voidDeal = useMutation({
    mutationFn: (id: string) => api.post(`/gold-counter/${id}/void`, { branchId }).then((r) => r.data as DealRow),
    onSuccess: () => {
      toast.success(t('gold.voided'));
      qc.invalidateQueries({ queryKey: ['gold-counter', branchId] });
      qc.invalidateQueries({ queryKey: ['gold-counter-stock', branchId] });
      qc.invalidateQueries({ queryKey: ['gold-counter-products', branchId] });
      qc.invalidateQueries({ queryKey: ['vezne-monitor', branchId] });
      qc.invalidateQueries({ queryKey: ['cash-balances', branchId] });
    },
    onError: (e: { response?: { data?: { message?: string } } }) =>
      toast.error(e.response?.data?.message ?? t('common.error')),
  });

  const stock = stockQ.data as
    | {
        iqdCash: number;
        quoteCash?: number;
        quoteCurrency?: string;
        iqdDrawerStatus: string | null;
        quoteDrawerStatus?: string | null;
        metals: Array<{
          metalCode: string;
          cashGrams: number;
          drawerGrams: number;
          drawerStatus: string | null;
          tillReady?: boolean;
        }>;
      }
    | undefined;

  const metalStock = useMemo(
    () => stock?.metals?.find((row) => row.metalCode === metalCode),
    [stock, metalCode],
  );

  const metalTillMissing = useMemo(() => {
    if (!stockQ.isSuccess || stockQ.isFetching) return false;
    const metals = stock?.metals ?? [];
    return !(['XAU', 'XAG'] as const).every((code) =>
      metals.some((row) => row.metalCode === code && row.tillReady),
    );
  }, [stock, stockQ.isFetching, stockQ.isSuccess]);

  const showTillRetry = Boolean(branchId) && !ensure.isPending && (ensure.isError || metalTillMissing);

  const selectCustomer = (customer: CustomerLite) => {
    setCustomerId(customer.id);
    setCustomerName(customer.fullName);
    setIdType(customer.idType ?? '');
    setIdNumber(customer.idNumber ?? '');
    setCustomerOpen(false);
  };

  const onCustomerNameChange = (value: string) => {
    setCustomerName(value);
    if (customerId) setCustomerId('');
    setCustomerOpen(true);
  };

  const selectedCatalog = (productsQ.data ?? []).find((row) => row.id === catalogProductId);
  const catalogStockShort =
    workMode === 'SELL' &&
    Boolean(selectedCatalog) &&
    (selectedCatalog!.piece
      ? (parseDecimal(quantity) || 0) - selectedCatalog!.stockQty > 0.00005
      : (parseDecimal(grams) || 0) - selectedCatalog!.stockGrams > 0.00005);

  const selectCatalogSale = (product: GoldCatalogProduct) => {
    setWorkMode('SELL');
    setMetalCode(product.metalCode);
    setCatalogProductId(product.id);
    setProductKind(product.productKind);
    setPurity(String(product.purity));
    setQuantity('1');
    setGrams(String(product.piece ? product.unitGrams ?? 1 : Math.min(product.stockGrams || 1, 1) || 1));
    setLaborMode('ADD');
    if (product.sellRatePerGram > 0) setRatePerGram(String(product.sellRatePerGram));
    setCatalogOpen(false);
  };

  const selectMarketGold = (kind: GoldProductKind, nextMetal: 'XAU' | 'XAG' = metalCode) => {
    setCatalogProductId('');
    setMetalCode(nextMetal);
    setProductKind(kind);
    setQuantity('1');
  };

  return (
    <PageShell>
      <PageHeader icon={Coins} title={t('gold.title')} description={t('gold.subtitle')} />
      <GoldJewelerNav current="/vezne/gold" />
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-3">
        <Card>
          <CardContent className="p-3 sm:p-4">
            <p className="text-xs text-gray-500">{t('gold.quoteCash', { currency: quoteCurrency })}</p>
            <p className="font-mono text-base font-semibold sm:text-lg">
              {formatCash(Number(stock?.quoteCash ?? stock?.iqdCash ?? 0), quoteCurrency)}
            </p>
            <p className="text-xs text-gray-500">
              {(stock?.quoteDrawerStatus ?? stock?.iqdDrawerStatus) === 'OPEN' ? t('status.open') : t('status.closed')}
            </p>
          </CardContent>
        </Card>
        {(stock?.metals ?? [
          { metalCode: 'XAU', cashGrams: 0, drawerGrams: 0, drawerStatus: null },
          { metalCode: 'XAG', cashGrams: 0, drawerGrams: 0, drawerStatus: null },
        ]).map((row) => (
          <Card key={row.metalCode}>
            <CardContent className="p-3 sm:p-4">
              <p className="text-xs text-gray-500">
                {row.metalCode === 'XAU' ? t('gold.goldItem') : t('gold.silverItem')} · {t('gold.stock')}
              </p>
              <p className="font-mono text-base font-semibold sm:text-lg">{fmt(Number(row.cashGrams ?? 0), 4)} g</p>
              <p className="text-xs text-gray-500">
                {t('gold.drawerStock')}: {fmt(Number(row.drawerGrams ?? 0), 4)} g ·{' '}
                {row.drawerStatus === 'OPEN' ? t('status.open') : t('status.closed')}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>
      <p className="text-sm text-amber-800 dark:text-amber-200">
        {t('gold.openDrawersHint', { currency: quoteCurrency })}
      </p>

      <GoldCatalogPanel
        branchId={branchId}
        open={catalogOpen}
        onClose={() => setCatalogOpen(false)}
        selectedId={catalogProductId}
        onSelectSale={selectCatalogSale}
        quoteCurrency={quoteCurrency}
        onStartPurchase={() => navigate('/vezne/gold-purchase')}
        onAddProduct={() => navigate('/vezne/gold-purchase?new=1')}
      />

      <div className="space-y-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle>{t('gold.form')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
              <Button
                type="button"
                className="min-h-11 w-full justify-start gap-2 sm:w-auto"
                variant="outline"
                aria-expanded={catalogOpen}
                aria-controls="gold-product-drawer"
                onClick={() => setCatalogOpen(true)}
              >
                <Search className="h-4 w-4" aria-hidden="true" />
                {t('gold.openCatalog')}
              </Button>
              <nav
                aria-label={t('gold.counterNav')}
                className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:flex-wrap sm:gap-2"
              >
                <Link
                  to="/vezne/gold-purchase"
                  title={t('gold.openPurchaseInvoice')}
                  className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2 text-xs font-semibold text-slate-800 hover:bg-amber-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-amber-950/40 sm:min-w-[7.5rem] sm:px-3 sm:text-sm"
                >
                  <FilePlus2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{t('gold.jumpPurchase')}</span>
                </Link>
                <Link
                  to="/vezne/gold-stock"
                  title={t('gold.openStockPage')}
                  className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2 text-xs font-semibold text-slate-800 hover:bg-amber-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-amber-950/40 sm:min-w-[7.5rem] sm:px-3 sm:text-sm"
                >
                  <Package className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{t('gold.jumpStock')}</span>
                </Link>
              </nav>
            </div>
            {selectedCatalog && workMode === 'SELL' ? (
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm text-amber-800 dark:text-amber-200">
                  {t('gold.selectedProduct')}: {selectedCatalog.name}
                </p>
                <button
                  type="button"
                  className="text-xs text-slate-600 underline-offset-2 hover:underline dark:text-slate-300"
                  onClick={() => setCatalogProductId('')}
                >
                  {t('gold.clearCatalog')}
                </button>
              </div>
            ) : null}
            {catalogStockShort ? (
              <p className="text-sm text-red-700 dark:text-red-300">{t('gold.catalogStockShort')}</p>
            ) : null}
            <div className="grid grid-cols-3 gap-2">
              {([
                ['BUY', 'gold.buyGold'],
                ['SELL', 'gold.sellGold'],
                ['SCRAP', 'gold.scrapBuy'],
              ] as const).map(([mode, labelKey]) => (
                <Button
                  key={mode}
                  type="button"
                  className="min-h-11 px-2 text-xs sm:text-sm"
                  variant={workMode === mode ? 'default' : 'outline'}
                  onClick={() => {
                    setWorkMode(mode);
                    if (mode !== 'SELL') setCatalogProductId('');
                  }}
                >
                  {t(labelKey)}
                </Button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant={metalCode === 'XAU' ? 'default' : 'outline'}
                onClick={() => {
                  setMetalCode('XAU');
                  setCatalogProductId('');
                }}
              >
                {t('gold.goldItem')}
              </Button>
              <Button
                type="button"
                variant={metalCode === 'XAG' ? 'default' : 'outline'}
                onClick={() => {
                  setMetalCode('XAG');
                  setCatalogProductId('');
                }}
              >
                {t('gold.silverItem')}
              </Button>
            </div>

            <div>
              <Label>{t('gold.marketProduct')}</Label>
              <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">{t('gold.marketProductHint')}</p>
              <div
                role="radiogroup"
                aria-label={t('gold.marketProduct')}
                className="mt-1 grid grid-cols-2 gap-1.5 min-[360px]:grid-cols-3 lg:grid-cols-4"
              >
                {marketItems.map((item) => {
                  const selected = !catalogProductId && productKind === item.kind && metalCode === item.metalCode;
                  const name = t(item.nameKey);
                  const hint = productHint(item.kind, item.metalCode, t);
                  const asset = marketAssets.find((row) => row.code === item.code);
                  const board = (quoteQ.data?.products ?? []).find((row) => row.productKind === item.kind);
                  const marketPrice = asset ? (workMode === 'SELL' ? asset.sell : asset.buy) : 0;
                  const quotePrice = board ? (workMode === 'SELL' ? Number(board.sellPrice) : Number(board.buyPrice)) : 0;
                  // TR şube kuru gram TRY ise piyasa kartı ons IQD varsayımıyla bölünmesin.
                  const price = quoteCurrency === 'TRY' && quotePrice > 0 ? quotePrice : marketPrice;
                  return (
                    <button
                      key={item.code}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      aria-label={`${name}, ${hint}`}
                      onClick={() => selectMarketGold(item.kind, item.metalCode)}
                      className={cn(
                        'relative flex min-h-14 flex-col items-start rounded-xl border px-2.5 py-2 text-start transition-colors',
                        selected
                          ? 'border-amber-600 bg-amber-500 text-white shadow-sm ring-2 ring-amber-400/70 dark:border-amber-400 dark:bg-amber-500'
                          : 'border-gray-200 bg-white hover:border-amber-300 hover:bg-amber-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-amber-700 dark:hover:bg-amber-950/40',
                      )}
                    >
                      {selected ? (
                        <Check className="absolute end-1.5 top-1.5 h-3.5 w-3.5" aria-hidden="true" />
                      ) : null}
                      <span className="pe-4 text-sm font-semibold leading-tight">{name}</span>
                      <span
                        className={cn(
                          'mt-1 text-[11px] leading-tight',
                          selected ? 'text-white/90' : 'text-gray-500 dark:text-slate-400',
                        )}
                      >
                        {price > 0 ? `${fmt(price, cashDigits)} ${quoteCurrency}` : hint}
                      </span>
                    </button>
                  );
                })}
                {workMode === 'SCRAP' ? (
                  <button
                    type="button"
                    role="radio"
                    aria-checked={!catalogProductId && productKind === 'HURDA'}
                    aria-label={t('gold.productScrap')}
                    onClick={() => selectMarketGold('HURDA', metalCode)}
                    className={cn(
                      'relative flex min-h-14 flex-col items-start rounded-xl border px-2.5 py-2 text-start transition-colors',
                      !catalogProductId && productKind === 'HURDA'
                        ? 'border-amber-600 bg-amber-500 text-white shadow-sm ring-2 ring-amber-400/70 dark:border-amber-400 dark:bg-amber-500'
                        : 'border-gray-200 bg-white hover:border-amber-300 hover:bg-amber-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-amber-700 dark:hover:bg-amber-950/40',
                    )}
                  >
                    <span className="pe-4 text-sm font-semibold leading-tight">{t('gold.productScrap')}</span>
                    <span
                      className={cn(
                        'mt-1 text-[11px] leading-tight',
                        !catalogProductId && productKind === 'HURDA'
                          ? 'text-white/90'
                          : 'text-gray-500 dark:text-slate-400',
                      )}
                    >
                      {productHint('HURDA', metalCode, t)}
                    </span>
                  </button>
                ) : null}
              </div>
              {GOLD_PRODUCTS[productKind].unitGrams ? (
                <p className="mt-1.5 text-xs text-gray-500 dark:text-slate-400">
                  {t('gold.standardWeight')}: {fmt(GOLD_PRODUCTS[productKind].unitGrams ?? 0, 3)} g ·{' '}
                  {ayarCaption(defaultPurityFor(productKind, metalCode), metalCode, t)}
                </p>
              ) : null}
            </div>

            <div>
              <Label>{t('gold.ayar')}</Label>
              <div
                role="radiogroup"
                aria-label={t('gold.ayar')}
                className={cn(
                  'mt-1 grid gap-1.5',
                  purityOptions.length > 2 ? 'grid-cols-3 sm:grid-cols-6' : 'grid-cols-2',
                )}
              >
                {purityOptions.map((opt) => {
                  const selected = Number(purity) === opt.purity;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      aria-label={t(opt.labelKey)}
                      onClick={() => setPurity(String(opt.purity))}
                      className={cn(
                        'flex min-h-12 flex-col items-center justify-center rounded-xl border px-1 py-1.5 transition-colors',
                        selected
                          ? 'border-amber-600 bg-amber-500 text-white shadow-sm ring-2 ring-amber-400/70 dark:border-amber-400 dark:bg-amber-500'
                          : 'border-gray-200 bg-white hover:border-amber-300 hover:bg-amber-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-amber-700 dark:hover:bg-amber-950/40',
                      )}
                    >
                      <span className="text-base font-bold leading-none">{opt.id}</span>
                      <span
                        className={cn(
                          'mt-0.5 text-[10px] leading-none',
                          selected ? 'text-white/90' : 'text-gray-500 dark:text-slate-400',
                        )}
                      >
                        {fmt(opt.purity, 3)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {pieceProduct ? (
                <div>
                  <Label>{t('gold.quantity')}</Label>
                  <Input inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
                </div>
              ) : null}
              <div>
                <Label htmlFor="gold-grams">{t('gold.grams')}</Label>
                <Input
                  id="gold-grams"
                  inputMode="decimal"
                  value={grams}
                  onChange={(e) => setGrams(e.target.value)}
                />
              </div>
              <div>
                <Label>{t('gold.purity')}</Label>
                <Input inputMode="decimal" value={purity} onChange={(e) => setPurity(e.target.value)} />
              </div>
              <div>
                <Label>{t('gold.rate', { currency: quoteCurrency })}</Label>
                <Input inputMode="decimal" value={ratePerGram} onChange={(e) => setRatePerGram(e.target.value)} />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label>{t('gold.fireGrams')}</Label>
                <Input inputMode="decimal" value={fireGrams} onChange={(e) => setFireGrams(e.target.value)} />
              </div>
              <div>
                <Label>{t('gold.firePercent')}</Label>
                <Input inputMode="decimal" value={firePercent} onChange={(e) => setFirePercent(e.target.value)} />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label>{t('gold.labor', { currency: quoteCurrency })}</Label>
                <Input inputMode="decimal" value={laborIqd} onChange={(e) => setLaborIqd(e.target.value)} />
              </div>
              <div>
                <Label>{t('gold.laborMode')}</Label>
                <select
                  className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
                  value={laborMode}
                  onChange={(e) => setLaborMode(e.target.value as GoldLaborMode)}
                >
                  <option value="NONE">{t('gold.laborNone')}</option>
                  <option value="ADD">{t('gold.laborAdd')}</option>
                  <option value="DEDUCT">{t('gold.laborDeduct')}</option>
                </select>
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-amber-300 bg-white shadow-sm dark:border-amber-600/70 dark:bg-slate-950">
              <div className="border-b border-amber-200 bg-amber-50 px-3 py-3 dark:border-amber-800/80 dark:bg-amber-950">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-200">
                  {t('gold.quoteAmount', { currency: quoteCurrency })}
                </p>
                <p className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5 font-mono text-[1.75rem] font-bold leading-none tabular-nums tracking-tight text-amber-950 dark:text-amber-50 sm:text-[2rem]">
                  <bdi>{fmt(preview.iqdAmount, cashDigits)}</bdi>
                  <span className="text-base font-semibold leading-none text-amber-800 dark:text-amber-200">{quoteCurrency}</span>
                </p>
              </div>
              <dl className="grid grid-cols-2 gap-px bg-amber-200 dark:bg-slate-700">
                {(
                  [
                    { label: t('gold.netGrams'), value: `${fmt(preview.netGrams, 4)} g` },
                    { label: t('gold.fineGrams'), value: `${fmt(preview.fineGrams, 4)} g` },
                    { label: t('gold.unitPrice'), value: `${fmt(preview.unitPrice)} ${quoteCurrency}/g` },
                    { label: t('gold.metalAmount'), value: `${fmt(preview.metalIqd, cashDigits)} ${quoteCurrency}` },
                    ...(metalStock
                      ? [{ label: t('gold.stock'), value: `${fmt(Number(metalStock.cashGrams), 4)} g` }]
                      : []),
                  ]).map((item, index, rows) => {
                  const spanFull = rows.length % 2 === 1 && index === rows.length - 1;
                  return (
                    <div
                      key={item.label}
                      className={cn(
                        'min-w-0 bg-white px-2.5 py-2 dark:bg-slate-900',
                        spanFull && 'col-span-2',
                      )}
                    >
                      <dt className="text-[11px] font-medium leading-tight text-slate-700 dark:text-slate-200">
                        {item.label}
                      </dt>
                      <dd className="mt-0.5 break-words text-start font-mono text-sm font-semibold tabular-nums leading-snug text-slate-900 dark:text-slate-50">
                        <bdi>{item.value}</bdi>
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </div>

            <div>
              <Label htmlFor="gold-customer">{t('gold.customer')}</Label>
              <Input
                id="gold-customer"
                value={customerName}
                autoComplete="off"
                placeholder={t('gold.customerSearchHint')}
                onFocus={() => setCustomerOpen(true)}
                onBlur={() => {
                  window.setTimeout(() => setCustomerOpen(false), 120);
                }}
                onChange={(e) => onCustomerNameChange(e.target.value)}
              />
              {customerOpen && !customerId ? (
                <div className="mt-2 space-y-1">
                  {filteredCustomers.map((customer) => (
                    <button
                      key={customer.id}
                      type="button"
                      className="flex w-full items-center justify-between rounded-lg border px-3 py-2 text-start text-sm hover:bg-gray-50 dark:hover:bg-slate-800"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => selectCustomer(customer)}
                    >
                      <span>{customer.fullName}</span>
                      <span className="text-xs text-gray-500">{customer.code || customer.phone || ''}</span>
                    </button>
                  ))}
                </div>
              ) : null}
              {customerId ? (
                <button
                  type="button"
                  className="mt-1.5 text-xs text-slate-600 underline-offset-2 hover:underline dark:text-slate-300"
                  onClick={() => setCustomerId('')}
                >
                  {t('gold.clearCustomer')}
                </button>
              ) : null}
            </div>
            <IdCameraScanner
              onResult={(result) => {
                if (result.idType) setIdType(result.idType);
                if (result.idNumber) setIdNumber(result.idNumber);
                if (result.fullName) {
                  setCustomerName(result.fullName);
                  if (customerId) setCustomerId('');
                }
              }}
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label>{t('vezne.idType')}</Label>
                <select
                  className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
                  value={idType}
                  onChange={(e) => setIdType(e.target.value)}
                >
                  <option value="">{t('vezne.noIdRequired')}</option>
                  {ID_TYPES.map((value) => (
                    <option key={value} value={value}>
                      {t(
                        value === 'ID_CARD'
                          ? 'vezne.idTypeIdCard'
                          : value === 'PASSPORT'
                            ? 'vezne.idTypePassport'
                            : value === 'DRIVER_LICENSE'
                              ? 'vezne.idTypeDriverLicense'
                              : 'vezne.idTypeOther',
                      )}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label>{t('vezne.idNumber')}</Label>
                <Input value={idNumber} onChange={(e) => setIdNumber(e.target.value)} />
              </div>
            </div>
            {kycRequired ? (
              <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                {t('watchlist.kycRequired', { amount: kycQ.data?.amount })}
              </p>
            ) : null}

            <div className="space-y-2">
              <Button
                onClick={() => save.mutate()}
                disabled={save.isPending || preview.iqdAmount <= 0 || preview.fineGrams <= 0 || catalogStockShort}
              >
                {t('gold.save')}
              </Button>
              {showTillRetry ? (
                <p className="text-xs text-amber-800 dark:text-amber-200">
                  {t('gold.tillMissing')}{' '}
                  <button
                    type="button"
                    className="underline underline-offset-2 disabled:opacity-50"
                    onClick={() => ensure.mutate()}
                    disabled={ensure.isPending}
                  >
                    {t('gold.retryTill')}
                  </button>
                </p>
              ) : null}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle>{t('gold.recent')}</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            {(listQ.data ?? []).length === 0 ? (
              <p className="text-gray-500">{t('gold.noRecent')}</p>
            ) : (
              <div className="grid gap-2 lg:grid-cols-2">
                {(listQ.data ?? []).map((row) => (
                  <div key={row.id} className="space-y-2 rounded-lg border p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono">{row.dealNo}</span>
                      <span className="text-xs text-gray-500">
                        {row.status === 'VOIDED' ? t('status.voided') : t('status.posted')}
                      </span>
                    </div>
                    <p>
                      {row.dealKind === 'SCRAP'
                        ? t('gold.scrapBuy')
                        : row.dealType === 'BUY'
                          ? t('vezne.buy')
                          : t('vezne.sell')}{' '}
                      · {productLabel(row.productKind, t)} · {fmt(Number(row.grams), 4)} g {row.metalCode} ·{' '}
                      {fmt(Number(row.purity), 3)}
                    </p>
                    <p className="font-medium">
                      {fmt(Number(row.iqdAmount), (row.currencyCode || quoteCurrency) === 'TRY' ? 2 : 0)}{' '}
                      {row.currencyCode || quoteCurrency}
                    </p>
                    {row.customerName ? <p className="text-xs text-gray-500">{row.customerName}</p> : null}
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" onClick={() => setPrintReceipt(toReceipt(row, t, quoteCurrency))}>
                        {t('gold.print')}
                      </Button>
                      {row.status === 'POSTED' ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            if (window.confirm(t('gold.voidConfirm'))) voidDeal.mutate(row.id);
                          }}
                          disabled={voidDeal.isPending}
                        >
                          {t('gold.void')}
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
      <Receipt80mmModal receipt={printReceipt} open={!!printReceipt} onClose={() => setPrintReceipt(null)} />
    </PageShell>
  );
}
