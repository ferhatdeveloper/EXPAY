import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { FilePlus2, Plus, Search, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { api } from '@/lib/api';
import { currentNumberLocale } from '@/lib/format';
import { GOLD_PRODUCTS, type GoldProductKind } from '@/lib/gold-counter';

export type GoldCatalogProduct = {
  id: string;
  name: string;
  productKind: GoldProductKind;
  metalCode: 'XAU' | 'XAG';
  purity: number;
  piece: boolean;
  unitGrams: number | null;
  stockQty: number;
  stockGrams: number;
  imageUrl?: string | null;
  barcode?: string | null;
  modelCode?: string | null;
  laborAmount?: number;
  milyem?: number;
  fineGrams?: number;
  sellRatePerGram: number;
  sellPrice: number;
  quoteCurrency?: string;
};

function fmt(n: number, digits = 2) {
  return n.toLocaleString(currentNumberLocale(), {
    minimumFractionDigits: digits,
    maximumFractionDigits: 4,
  });
}

function matchesQuery(product: GoldCatalogProduct, query: string, t: (key: string) => string) {
  if (!query) return true;
  const haystack = [
    product.name,
    product.barcode ?? '',
    product.modelCode ?? '',
    product.metalCode,
    String(product.purity),
    t(GOLD_PRODUCTS[product.productKind]?.labelKey ?? 'gold.product'),
    product.piece ? String(product.stockQty) : String(product.stockGrams),
  ]
    .join(' ')
    .toLocaleLowerCase('tr');
  return haystack.includes(query);
}

export function GoldCatalogPanel({
  branchId,
  open,
  onClose,
  selectedId,
  onSelectSale,
  quoteCurrency = 'IQD',
  onStartPurchase,
  onAddProduct,
}: {
  branchId: string;
  open: boolean;
  onClose: () => void;
  selectedId: string;
  onSelectSale: (product: GoldCatalogProduct) => void;
  quoteCurrency?: string;
  onStartPurchase?: () => void;
  onAddProduct?: () => void;
}) {
  const { t } = useTranslation();
  const searchRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const digits = quoteCurrency === 'TRY' ? 2 : 0;

  const productsQ = useQuery({
    queryKey: ['gold-counter-products', branchId],
    enabled: Boolean(branchId),
    queryFn: () =>
      api.get('/gold-counter/products', { params: { branchId } }).then((r) => r.data as GoldCatalogProduct[]),
  });

  const normalizedQuery = query.trim().toLocaleLowerCase('tr');
  const visible = useMemo(
    () => (productsQ.data ?? []).filter((row) => matchesQuery(row, normalizedQuery, t)),
    [productsQ.data, normalizedQuery, t],
  );

  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => searchRef.current?.focus(), 40);
    return () => {
      window.removeEventListener('keydown', handler);
      document.body.style.overflow = prevOverflow;
      window.clearTimeout(focusTimer);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className={cn('fixed inset-0 z-[60]', !open && 'hidden')}
      hidden={!open}
      aria-hidden={!open}
    >
      <button
        type="button"
        className="absolute inset-0 bg-black/50"
        aria-label={t('common.close')}
        onClick={onClose}
      />
      <aside
        id="gold-product-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="gold-product-drawer-title"
        className="absolute inset-y-0 start-0 flex w-[min(22rem,92vw)] flex-col border-e border-gray-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
      >
        <div className="flex items-center justify-between gap-2 border-b border-gray-200 px-3 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] dark:border-slate-700">
          <div className="min-w-0">
            <h2 id="gold-product-drawer-title" className="text-base font-semibold text-gray-900 dark:text-slate-50">
              {t('gold.catalog')}
            </h2>
            <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">{t('gold.catalogHint')}</p>
          </div>
          <button
            type="button"
            className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-800 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-50"
            aria-label={t('common.close')}
            onClick={onClose}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-2 border-b border-gray-200 px-3 py-2.5 dark:border-slate-700">
          <label className="sr-only" htmlFor="gold-product-search">
            {t('gold.catalogSearch')}
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <Input
              ref={searchRef}
              id="gold-product-search"
              value={query}
              autoComplete="off"
              placeholder={t('gold.catalogSearchPlaceholder')}
              className="ps-9"
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-1 gap-1.5">
            {onAddProduct ? (
              <Button
                type="button"
                variant="outline"
                className="min-h-11 justify-start gap-2"
                onClick={() => {
                  onAddProduct();
                  onClose();
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                {t('gold.addProductFromMenu')}
              </Button>
            ) : null}
            {onStartPurchase ? (
              <Button
                type="button"
                className="min-h-11 justify-start gap-2"
                onClick={() => {
                  onStartPurchase();
                  onClose();
                }}
              >
                <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                {t('gold.openPurchaseInvoice')}
              </Button>
            ) : null}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain px-2 py-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {productsQ.isLoading ? (
            <p className="px-2 py-4 text-sm text-gray-500">{t('common.loading')}</p>
          ) : (productsQ.data ?? []).length === 0 ? (
            <p className="px-2 py-4 text-sm text-gray-500">{t('gold.noCatalog')}</p>
          ) : visible.length === 0 ? (
            <p className="px-2 py-4 text-sm text-gray-500">{t('gold.catalogNoMatch')}</p>
          ) : (
            <ul role="list" aria-label={t('gold.selectProduct')} className="space-y-1.5">
              {visible.map((product) => {
                const selected = selectedId === product.id;
                const stockLabel = product.piece
                  ? `${fmt(product.stockQty, 0)} ${t('gold.quantity')}`
                  : `${fmt(product.stockGrams, 4)} g`;
                return (
                  <li key={product.id}>
                    <button
                      type="button"
                      className={cn(
                        'flex w-full items-center gap-3 rounded-xl border px-2 py-2 text-start transition-colors',
                        selected
                          ? 'border-amber-600 bg-amber-50 ring-2 ring-amber-400/70 dark:border-amber-400 dark:bg-amber-950/40'
                          : 'border-gray-200 bg-white hover:border-amber-300 hover:bg-amber-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-amber-700 dark:hover:bg-amber-950/30',
                      )}
                      onClick={() => {
                        onSelectSale(product);
                        onClose();
                      }}
                    >
                      <span className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-800">
                        {product.imageUrl ? (
                          <img
                            src={product.imageUrl}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        ) : null}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold leading-tight">{product.name}</span>
                        <span className="mt-0.5 block text-[11px] text-gray-500 dark:text-slate-400">
                          {t('gold.ayar')} {fmt(product.purity, 3)} · {stockLabel}
                        </span>
                        <span className="mt-0.5 block font-mono text-sm font-semibold tabular-nums">
                          {fmt(product.sellPrice, digits)} {product.quoteCurrency || quoteCurrency}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>
    </div>,
    document.body,
  );
}
