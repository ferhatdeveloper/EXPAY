import { roundCashAmount } from './gold-quote';

/** Troy ons → gram. Şube XAU/XAG kuru ons IQD/TRY ise gram fiyatına çevrilir. */
export const TROY_OZ_GRAMS = 31.1034768;

export const METAL_CODES = new Set(['XAU', 'XAG']);

export const GOLD_PRODUCT_KINDS = ['GRAM', 'BILEZIK', 'CEYREK', 'YARIM', 'TAM', 'ATA', 'HURDA'] as const;
export type GoldProductKind = (typeof GOLD_PRODUCT_KINDS)[number];

export const GOLD_DEAL_KINDS = ['TRADE', 'SCRAP'] as const;
export type GoldDealKind = (typeof GOLD_DEAL_KINDS)[number];

export const GOLD_LABOR_MODES = ['NONE', 'ADD', 'DEDUCT'] as const;
export type GoldLaborMode = (typeof GOLD_LABOR_MODES)[number];

/** Piyasa ekranındaki ziynet gramajları ile aynıdır. */
export const GOLD_PRODUCTS: Record<
  GoldProductKind,
  {
    piece: boolean;
    unitGrams: number | null;
    defaultPurity: number;
    metals: Array<'XAU' | 'XAG'>;
    scrapOnly?: boolean;
  }
> = {
  GRAM: { piece: false, unitGrams: null, defaultPurity: 0.995, metals: ['XAU', 'XAG'] },
  BILEZIK: { piece: false, unitGrams: null, defaultPurity: 0.916, metals: ['XAU'] },
  CEYREK: { piece: true, unitGrams: 1.754, defaultPurity: 0.916, metals: ['XAU'] },
  YARIM: { piece: true, unitGrams: 3.508, defaultPurity: 0.916, metals: ['XAU'] },
  TAM: { piece: true, unitGrams: 7.016, defaultPurity: 0.916, metals: ['XAU'] },
  ATA: { piece: true, unitGrams: 7.216, defaultPurity: 0.916, metals: ['XAU'] },
  HURDA: { piece: false, unitGrams: null, defaultPurity: 0.916, metals: ['XAU', 'XAG'], scrapOnly: true },
};

export function isMetalCode(code: string | null | undefined): boolean {
  return Boolean(code && METAL_CODES.has(code));
}

export function isGoldProductKind(value: string | null | undefined): value is GoldProductKind {
  return Boolean(value && (GOLD_PRODUCT_KINDS as readonly string[]).includes(value));
}

/**
 * Kuyumcu girişi: 0–1 milyem, 1–24 ayar veya 24–1000 milyem (916).
 */
export function normalizePurity(raw: number): number {
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error('Milyem / ayar geçersiz');
  }
  let purity = value;
  if (value > 24 && value <= 1000) purity = value / 1000;
  else if (value > 1 && value <= 24) purity = value / 24;
  if (!(purity > 0) || purity > 1) {
    throw new Error('Milyem / ayar geçersiz');
  }
  return +purity.toFixed(4);
}

export function fineGramsOf(grams: number, purity: number): number {
  return +(Number(grams) * Number(purity)).toFixed(4);
}

export function iqdAmountOf(fineGrams: number, ratePerGram: number, quoteCurrency = 'IQD'): number {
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

export function settleIqdAmount(
  metalIqd: number,
  laborIqd: number,
  laborMode: GoldLaborMode,
  quoteCurrency = 'IQD',
): number {
  const metal = roundCashAmount(Number(metalIqd) || 0, quoteCurrency);
  const labor = Math.max(0, roundCashAmount(Number(laborIqd) || 0, quoteCurrency));
  if (laborMode === 'ADD') return metal + labor;
  if (laborMode === 'DEDUCT') return metal - labor;
  return metal;
}

export function defaultLaborMode(dealType: 'BUY' | 'SELL', dealKind: GoldDealKind): GoldLaborMode {
  if (dealType === 'SELL') return 'ADD';
  if (dealKind === 'SCRAP') return 'DEDUCT';
  return 'NONE';
}

export type GoldDealCalcInput = {
  dealType: 'BUY' | 'SELL';
  dealKind?: string | null;
  metalCode: string;
  productKind?: string | null;
  quantity?: number | null;
  grams?: number | null;
  purity?: number | null;
  ratePerGram: number;
  fireGrams?: number | null;
  firePercent?: number | null;
  laborIqd?: number | null;
  laborMode?: string | null;
  quoteCurrency?: string | null;
};

export type GoldDealCalc = {
  dealType: 'BUY' | 'SELL';
  dealKind: GoldDealKind;
  metalCode: 'XAU' | 'XAG';
  productKind: GoldProductKind;
  quantity: number;
  grams: number;
  purity: number;
  fireGrams: number;
  firePercent: number;
  netGrams: number;
  fineGrams: number;
  ratePerGram: number;
  metalIqd: number;
  laborIqd: number;
  laborMode: GoldLaborMode;
  iqdAmount: number;
};

function asDealKind(value: string | null | undefined, productKind: GoldProductKind): GoldDealKind {
  if (value === 'SCRAP' || productKind === 'HURDA') return 'SCRAP';
  return 'TRADE';
}

function asLaborMode(value: string | null | undefined, fallback: GoldLaborMode): GoldLaborMode {
  if (value === 'ADD' || value === 'DEDUCT' || value === 'NONE') return value;
  return fallback;
}

/** Tezgâh fişinin has gram, fire, işçilik ve IQD tutarını üretir. */
export function computeGoldDeal(input: GoldDealCalcInput): GoldDealCalc {
  const dealType = input.dealType;
  if (dealType !== 'BUY' && dealType !== 'SELL') {
    throw new Error('İşlem tipi BUY veya SELL olmalıdır');
  }
  const metalCode = input.metalCode;
  if (!isMetalCode(metalCode)) {
    throw new Error('Tezgâh işlemi yalnızca XAU veya XAG içindir');
  }
  const productKind: GoldProductKind = isGoldProductKind(input.productKind) ? input.productKind : 'GRAM';
  const product = GOLD_PRODUCTS[productKind];
  if (!product.metals.includes(metalCode as 'XAU' | 'XAG')) {
    throw new Error('Bu ürün seçilen maden için geçerli değil');
  }
  const dealKind = asDealKind(input.dealKind, productKind);
  if (dealKind === 'SCRAP' && dealType !== 'BUY') {
    throw new Error('Hurda işlemi yalnızca alış olabilir');
  }
  if (product.scrapOnly && dealKind !== 'SCRAP') {
    throw new Error('Hurda ürünü yalnızca hurda alışında kullanılır');
  }

  const quantityRaw = Number(input.quantity ?? 1);
  const quantity = product.piece ? quantityRaw : 1;
  if (product.piece && !(quantity > 0)) {
    throw new Error('Adet sıfırdan büyük olmalıdır');
  }

  let grams = Number(input.grams);
  if (!(grams > 0) && product.unitGrams) {
    grams = +(product.unitGrams * quantity).toFixed(4);
  }
  if (!(grams > 0)) {
    throw new Error('Gram, kur ve milyem geçerli olmalıdır');
  }

  const purity = normalizePurity(
    Number(input.purity ?? (metalCode === 'XAG' ? 0.925 : product.defaultPurity)),
  );
  const firePercent = Number(input.firePercent) > 0 ? Number(input.firePercent) : 0;
  const fireGrams = fireGramsOf(grams, Number(input.fireGrams) || 0, firePercent);
  const netGrams = +(grams - fireGrams).toFixed(4);
  if (!(netGrams > 0)) {
    throw new Error('Fire, tartılan gramdan büyük olamaz');
  }
  const fineGrams = fineGramsOf(netGrams, purity);
  const ratePerGram = Number(input.ratePerGram);
  if (!(ratePerGram > 0) || !(fineGrams > 0)) {
    throw new Error('Gram, kur ve milyem geçerli olmalıdır');
  }
  const quoteCurrency = input.quoteCurrency || 'IQD';
  const metalIqd = iqdAmountOf(fineGrams, ratePerGram, quoteCurrency);
  const laborIqd = Math.max(0, roundCashAmount(Number(input.laborIqd) || 0, quoteCurrency));
  const laborMode = asLaborMode(input.laborMode, defaultLaborMode(dealType, dealKind));
  const iqdAmount = settleIqdAmount(metalIqd, laborIqd, laborMode, quoteCurrency);
  if (!(iqdAmount > 0)) {
    throw new Error('İşçilik kesintisi maden tutarını aşamaz');
  }

  return {
    dealType,
    dealKind,
    metalCode: metalCode as 'XAU' | 'XAG',
    productKind,
    quantity: +quantity.toFixed(4),
    grams: +grams.toFixed(4),
    purity,
    fireGrams,
    firePercent: firePercent || (grams > 0 && fireGrams > 0 ? +((fireGrams / grams) * 100).toFixed(4) : 0),
    netGrams,
    fineGrams,
    ratePerGram,
    metalIqd,
    laborIqd,
    laborMode,
    iqdAmount,
  };
}

export function stockFineGramsOf(deal: {
  fineGrams?: unknown;
  grams: unknown;
  purity: unknown;
  fireGrams?: unknown;
}): number {
  const stored = Number(deal.fineGrams);
  if (Number.isFinite(stored) && stored > 0) return stored;
  const net = Number(deal.grams) - Number(deal.fireGrams ?? 0);
  return fineGramsOf(net > 0 ? net : Number(deal.grams), Number(deal.purity));
}

export function productBoardPrice(input: {
  productKind: GoldProductKind;
  ratePerGram: number;
  quantity?: number;
  quoteCurrency?: string;
}): number {
  const product = GOLD_PRODUCTS[input.productKind];
  const qty = Number(input.quantity ?? 1) || 1;
  const grams = product.unitGrams ? product.unitGrams * qty : qty;
  return iqdAmountOf(fineGramsOf(grams, product.defaultPurity), input.ratePerGram, input.quoteCurrency);
}

function positive(n: unknown): number {
  const v = Number(n);
  return Number.isFinite(v) && v > 0 ? v : 0;
}

/** Ons veya ters kotasyonu gram IQD/TRY fiyatına çevirir. */
export function boardRateToGramIqd(
  metalCode: string,
  boardRate: number,
  usdIqd: number,
  quoteCurrency = 'IQD',
): number {
  const rate = positive(boardRate);
  const usd = positive(usdIqd);
  if (!(rate > 0)) return 0;
  const tryQuote = String(quoteCurrency).toUpperCase() === 'TRY';

  if (metalCode === 'XAG' && rate < 1 && usd > 0) {
    return +((1 / rate) * usd / TROY_OZ_GRAMS).toFixed(4);
  }
  if (tryQuote) {
    if (metalCode === 'XAU' && rate >= 20_000) {
      return +(rate / TROY_OZ_GRAMS).toFixed(4);
    }
    if (metalCode === 'XAG' && rate >= 400) {
      return +(rate / TROY_OZ_GRAMS).toFixed(4);
    }
    if (metalCode === 'XAU' && rate >= 200) {
      return +rate.toFixed(4);
    }
    if (metalCode === 'XAG' && rate >= 5) {
      return +rate.toFixed(4);
    }
    if (usd > 0 && rate < 20_000) {
      return +((rate * usd) / TROY_OZ_GRAMS).toFixed(4);
    }
    return +rate.toFixed(4);
  }
  if (metalCode === 'XAU' && rate >= 1_000_000) {
    return +(rate / TROY_OZ_GRAMS).toFixed(4);
  }
  if (metalCode === 'XAG' && rate >= 5_000) {
    return +(rate / TROY_OZ_GRAMS).toFixed(4);
  }
  if (metalCode === 'XAU' && rate >= 1_000) {
    return +rate.toFixed(4);
  }
  if (metalCode === 'XAG' && rate >= 50) {
    return +rate.toFixed(4);
  }
  if (usd > 0 && rate < 10_000) {
    return +((rate * usd) / TROY_OZ_GRAMS).toFixed(4);
  }
  return +rate.toFixed(4);
}

export function gramQuoteFromBoard(input: {
  metalCode: string;
  buyRate: number;
  sellRate: number;
  usdBuyRate: number;
  usdSellRate: number;
  quoteCurrency?: string;
}): { buyRatePerGram: number; sellRatePerGram: number } {
  const buyRate = positive(input.buyRate);
  const sellRate = positive(input.sellRate);

  // Pano XAG'ı 1'in altında ters kotasyon olarak tutar (ons başına USD'nin tersi).
  // 1/rate çevirince pano alış/satış sırası tersine döner; kur ekranlarıyla aynı
  // piyasa anlamı için gram alış düşük, gram satış yüksek kalmalıdır.
  if (input.metalCode === 'XAG' && buyRate > 0 && buyRate < 1) {
    const usdBuy = positive(input.usdBuyRate);
    const usdSell = positive(input.usdSellRate) || usdBuy;
    const usdForBuy = usdBuy || usdSell;
    if (usdForBuy > 0 && usdSell > 0) {
      const invFromBuy = 1 / buyRate;
      const invFromSell = sellRate > 0 ? 1 / sellRate : invFromBuy;
      const ounceUsdBuy = Math.min(invFromBuy, invFromSell);
      const ounceUsdSell = Math.max(invFromBuy, invFromSell);
      return {
        buyRatePerGram: +((ounceUsdBuy * usdForBuy) / TROY_OZ_GRAMS).toFixed(4),
        sellRatePerGram: +((ounceUsdSell * usdSell) / TROY_OZ_GRAMS).toFixed(4),
      };
    }
  }

  return {
    buyRatePerGram: boardRateToGramIqd(input.metalCode, input.buyRate, input.usdBuyRate, input.quoteCurrency),
    sellRatePerGram: boardRateToGramIqd(input.metalCode, input.sellRate, input.usdSellRate, input.quoteCurrency),
  };
}
