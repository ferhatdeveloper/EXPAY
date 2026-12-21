/** Kuyumcu tezgâh hesapları. API `gold-pricing.ts` ile aynı ürün gramajlarını kullanır. */

export const GOLD_PRODUCT_KINDS = ['GRAM', 'BILEZIK', 'CEYREK', 'YARIM', 'TAM', 'ATA', 'HURDA'] as const;
export type GoldProductKind = (typeof GOLD_PRODUCT_KINDS)[number];
export type GoldDealKind = 'TRADE' | 'SCRAP';
export type GoldLaborMode = 'NONE' | 'ADD' | 'DEDUCT';
export type GoldWorkMode = 'BUY' | 'SELL' | 'SCRAP';

export const GOLD_PRODUCTS: Record<
  GoldProductKind,
  {
    piece: boolean;
    unitGrams: number | null;
    defaultPurity: number;
    metals: Array<'XAU' | 'XAG'>;
    scrapOnly?: boolean;
    labelKey: string;
  }
> = {
  GRAM: { piece: false, unitGrams: null, defaultPurity: 0.995, metals: ['XAU', 'XAG'], labelKey: 'gold.productGram' },
  BILEZIK: { piece: false, unitGrams: null, defaultPurity: 0.916, metals: ['XAU'], labelKey: 'gold.productBracelet' },
  CEYREK: { piece: true, unitGrams: 1.754, defaultPurity: 0.916, metals: ['XAU'], labelKey: 'gold.productQuarter' },
  YARIM: { piece: true, unitGrams: 3.508, defaultPurity: 0.916, metals: ['XAU'], labelKey: 'gold.productHalf' },
  TAM: { piece: true, unitGrams: 7.016, defaultPurity: 0.916, metals: ['XAU'], labelKey: 'gold.productFull' },
  ATA: { piece: true, unitGrams: 7.216, defaultPurity: 0.916, metals: ['XAU'], labelKey: 'gold.productAta' },
  HURDA: { piece: false, unitGrams: null, defaultPurity: 0.916, metals: ['XAU', 'XAG'], scrapOnly: true, labelKey: 'gold.productScrap' },
};

export const GOLD_PURITIES = [
  { id: '24', purity: 0.995, labelKey: 'gold.ayar24' },
  { id: '22', purity: 0.916, labelKey: 'gold.ayar22' },
  { id: '21', purity: 0.875, labelKey: 'gold.ayar21' },
  { id: '18', purity: 0.75, labelKey: 'gold.ayar18' },
  { id: '14', purity: 0.585, labelKey: 'gold.ayar14' },
  { id: '8', purity: 0.333, labelKey: 'gold.ayar8' },
] as const;

export const SILVER_PURITIES = [
  { id: '999', purity: 0.999, labelKey: 'gold.silver999' },
  { id: '925', purity: 0.925, labelKey: 'gold.silver925' },
] as const;

export function parseDecimal(value: string): number {
  const n = Number(String(value).replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

export function normalizePurity(raw: number): number {
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) return 0;
  let purity = value;
  if (value > 24 && value <= 1000) purity = value / 1000;
  else if (value > 1 && value <= 24) purity = value / 24;
  if (!(purity > 0) || purity > 1) return 0;
  return +purity.toFixed(4);
}

export function fineGramsOf(grams: number, purity: number): number {
  return +(Number(grams) * Number(purity)).toFixed(4);
}

export function cashDigits(currency?: string | null): number {
  return String(currency || '').toUpperCase() === 'TRY' ? 2 : 0;
}

export function roundCashAmount(amount: number, currency?: string | null): number {
  const digits = cashDigits(currency);
  const factor = 10 ** digits;
  return Math.round((Number(amount) || 0) * factor) / factor;
}

export function iqdAmountOf(fineGrams: number, ratePerGram: number, quoteCurrency?: string | null): number {
  return roundCashAmount(Number(fineGrams) * Number(ratePerGram), quoteCurrency);
}

export function fireGramsOf(grossGrams: number, fireGrams?: number, firePercent?: number): number {
  const gross = Number(grossGrams) || 0;
  const explicit = Number(fireGrams);
  if (Number.isFinite(explicit) && explicit > 0) {
    return +Math.min(explicit, Math.max(gross - 0.0001, 0)).toFixed(4);
  }
  const pct = Number(firePercent);
  if (Number.isFinite(pct) && pct > 0) {
    return +((gross * pct) / 100).toFixed(4);
  }
  return 0;
}

export function defaultLaborMode(workMode: GoldWorkMode): GoldLaborMode {
  if (workMode === 'SELL') return 'ADD';
  if (workMode === 'SCRAP') return 'DEDUCT';
  return 'NONE';
}

export function settleIqdAmount(
  metalIqd: number,
  laborIqd: number,
  laborMode: GoldLaborMode,
  quoteCurrency?: string | null,
): number {
  const metal = roundCashAmount(Number(metalIqd) || 0, quoteCurrency);
  const labor = Math.max(0, roundCashAmount(Number(laborIqd) || 0, quoteCurrency));
  if (laborMode === 'ADD') return metal + labor;
  if (laborMode === 'DEDUCT') return metal - labor;
  return metal;
}

/** Piyasa / döviz tarafındaki altın kodları ile tezgâh ürün türleri. */
export const MARKET_GOLD_ITEMS: Array<{
  code: string;
  kind: GoldProductKind;
  metalCode: 'XAU' | 'XAG';
  nameKey: string;
}> = [
  { code: 'GA', kind: 'GRAM', metalCode: 'XAU', nameKey: 'mobile.gramGold' },
  { code: 'BILEZIK22', kind: 'BILEZIK', metalCode: 'XAU', nameKey: 'mobile.bracelet22' },
  { code: 'CEYREK', kind: 'CEYREK', metalCode: 'XAU', nameKey: 'mobile.quarterGold' },
  { code: 'YARIM', kind: 'YARIM', metalCode: 'XAU', nameKey: 'mobile.halfGold' },
  { code: 'TAM', kind: 'TAM', metalCode: 'XAU', nameKey: 'mobile.fullGold' },
  { code: 'ATA', kind: 'ATA', metalCode: 'XAU', nameKey: 'mobile.ataGold' },
  { code: 'GUMUS', kind: 'GRAM', metalCode: 'XAG', nameKey: 'mobile.silverGram' },
];

export function productsForMetal(metalCode: 'XAU' | 'XAG', workMode: GoldWorkMode): GoldProductKind[] {
  return GOLD_PRODUCT_KINDS.filter((kind) => {
    const product = GOLD_PRODUCTS[kind];
    if (!product.metals.includes(metalCode)) return false;
    if (product.scrapOnly && workMode !== 'SCRAP') return false;
    if (workMode === 'SCRAP' && (kind === 'CEYREK' || kind === 'YARIM' || kind === 'TAM' || kind === 'ATA')) {
      return true;
    }
    return true;
  });
}

export type GoldPreviewInput = {
  workMode: GoldWorkMode;
  metalCode: 'XAU' | 'XAG';
  productKind: GoldProductKind;
  quantity: number;
  grams: number;
  purity: number;
  ratePerGram: number;
  fireGrams: number;
  firePercent: number;
  laborIqd: number;
  laborMode: GoldLaborMode;
  quoteCurrency?: string | null;
};

export type GoldPreview = {
  dealType: 'BUY' | 'SELL';
  dealKind: GoldDealKind;
  grams: number;
  purity: number;
  fireGrams: number;
  netGrams: number;
  fineGrams: number;
  metalIqd: number;
  laborIqd: number;
  laborMode: GoldLaborMode;
  iqdAmount: number;
  unitPrice: number;
};

export function previewGoldDeal(input: GoldPreviewInput): GoldPreview {
  const product = GOLD_PRODUCTS[input.productKind];
  const dealType = input.workMode === 'SELL' ? 'SELL' : 'BUY';
  const dealKind: GoldDealKind = input.workMode === 'SCRAP' || input.productKind === 'HURDA' ? 'SCRAP' : 'TRADE';
  let grams = Number(input.grams) || 0;
  if (!(grams > 0) && product.unitGrams) {
    grams = +(product.unitGrams * (input.quantity || 1)).toFixed(4);
  }
  const purity = normalizePurity(input.purity) || input.purity;
  const fireGrams = fireGramsOf(grams, input.fireGrams, input.firePercent);
  const netGrams = +Math.max(grams - fireGrams, 0).toFixed(4);
  const fineGrams = fineGramsOf(netGrams, purity);
  const quoteCurrency = input.quoteCurrency;
  const metalIqd = iqdAmountOf(fineGrams, input.ratePerGram, quoteCurrency);
  const laborIqd = Math.max(0, roundCashAmount(input.laborIqd || 0, quoteCurrency));
  const laborMode = input.laborMode || defaultLaborMode(input.workMode);
  return {
    dealType,
    dealKind,
    grams,
    purity,
    fireGrams,
    netGrams,
    fineGrams,
    metalIqd,
    laborIqd,
    laborMode,
    iqdAmount: settleIqdAmount(metalIqd, laborIqd, laborMode, quoteCurrency),
    unitPrice: +(input.ratePerGram * purity).toFixed(4),
  };
}
