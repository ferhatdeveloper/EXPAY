export type MarketCat = 'all' | 'doviz' | 'altin' | 'parite' | 'fav';
export type TradeDir = 'BUY' | 'SELL';
export type AlarmDir = '>=' | '<=';
export type ChartTf = '1G' | '1H' | '1A' | '1Y';

export interface PublicRateRow {
  currency: string;
  buyRate: number;
  sellRate: number;
  baseCurrency?: string;
  effectiveAt?: string | null;
}

export interface MarketAsset {
  code: string;
  name: string;
  cat: 'doviz' | 'altin' | 'parite';
  buy: number;
  sell: number;
  low: number;
  high: number;
  chg: number;
  dec: number;
  derived?: boolean;
  sourceCode?: string;
}

export interface RatePoint {
  t: number;
  buy: number;
  sell: number;
}

export interface PriceAlarm {
  id: number;
  code: string;
  target: number;
  dir: AlarmDir;
}

const TROY_OZ_GRAMS = 31.1034768;
const HISTORY_KEY = 'expay-mobile-rate-history-v2';
const FAV_KEY = 'expay-mobile-favs';
const ALARM_KEY = 'expay-mobile-alarms';
const MAX_POINTS = 720;

const GOLD_CODES = new Set(['XAU', 'XAG', 'GA', 'CEYREK', 'YARIM', 'TAM', 'ATA', 'BILEZIK22', 'GUMUS']);

const DECIMALS: Record<string, number> = {
  IQD: 2,
  JPY: 2,
  IRR: 4,
  LBP: 4,
  SYP: 4,
  KWD: 3,
  BHD: 3,
  OMR: 3,
  JOD: 3,
  XAU: 0,
  XAG: 2,
  GA: 0,
  CEYREK: 0,
  YARIM: 0,
  TAM: 0,
  ATA: 0,
  BILEZIK22: 0,
  GUMUS: 0,
  EURUSD: 4,
  GBPUSD: 4,
  USDIQD: 2,
};

export function decimalsFor(code: string): number {
  return DECIMALS[code] ?? 2;
}

export function isGoldCode(code: string): boolean {
  return GOLD_CODES.has(code);
}

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function mid(buy: number, sell: number): number {
  if (buy > 0 && sell > 0) return (buy + sell) / 2;
  return buy || sell || 0;
}

/**
 * Kamu kurları IQD kotasyonlu olmalı. Bazı kayıtlar USD çaprazı veya ters metal
 * fiyatı olarak geliyor; ekranda IQD karşılığına çevir.
 */
export function normalizePublicRates(rows: PublicRateRow[]): PublicRateRow[] {
  const usd = rows.find((r) => r.currency === 'USD');
  const usdMid = usd ? mid(num(usd.buyRate), num(usd.sellRate)) : 0;
  return rows.map((row) => {
    let buy = num(row.buyRate);
    let sell = num(row.sellRate);
    if (buy <= 0 || usdMid < 100 || row.currency === 'USD' || row.currency === 'IQD') {
      return { ...row, buyRate: buy, sellRate: sell };
    }
    if (row.currency === 'XAG' && buy < 1) {
      const usdBuy = 1 / buy;
      const usdSell = sell > 0 ? 1 / sell : usdBuy;
      buy = Math.min(usdBuy, usdSell) * usdMid;
      sell = Math.max(usdBuy, usdSell) * usdMid;
      return { ...row, buyRate: buy, sellRate: sell };
    }
    const gulfUsdQuote = ['BHD', 'KWD', 'OMR', 'JOD'].includes(row.currency) && buy < 50;
    if (buy < 1 || gulfUsdQuote) {
      buy *= usdMid;
      sell *= usdMid;
    }
    return { ...row, buyRate: buy, sellRate: sell };
  });
}

function scale(rate: PublicRateRow | undefined, factor: number): { buy: number; sell: number } | null {
  if (!rate) return null;
  const buy = num(rate.buyRate) * factor;
  const sell = num(rate.sellRate) * factor;
  if (buy <= 0 || sell <= 0) return null;
  return { buy, sell };
}

function cross(
  base: PublicRateRow | undefined,
  quote: PublicRateRow | undefined,
): { buy: number; sell: number } | null {
  if (!base || !quote) return null;
  const baseBuy = num(base.buyRate);
  const baseSell = num(base.sellRate);
  const quoteBuy = num(quote.buyRate);
  const quoteSell = num(quote.sellRate);
  if (baseBuy <= 0 || quoteBuy <= 0 || quoteSell <= 0) return null;
  return {
    buy: baseBuy / quoteSell,
    sell: baseSell / quoteBuy,
  };
}

function withStats(
  code: string,
  name: string,
  cat: MarketAsset['cat'],
  buy: number,
  sell: number,
  history: RatePoint[],
  extra?: Partial<MarketAsset>,
): MarketAsset {
  const prices = history.flatMap((p) => [p.buy, p.sell]).filter((v) => v > 0);
  const low = prices.length ? Math.min(...prices, buy, sell) : Math.min(buy, sell);
  const high = prices.length ? Math.max(...prices, buy, sell) : Math.max(buy, sell);
  const first = history[0];
  const lastMid = mid(buy, sell);
  const firstMid = first ? mid(first.buy, first.sell) : lastMid;
  let chg = firstMid > 0 ? ((lastMid - firstMid) / firstMid) * 100 : 0;
  if (!Number.isFinite(chg) || Math.abs(chg) > 25) chg = 0;
  return {
    code,
    name,
    cat,
    buy,
    sell,
    low,
    high,
    chg,
    dec: decimalsFor(code),
    ...extra,
  };
}

export function buildMarketAssets(
  rows: PublicRateRow[],
  names: Record<string, string>,
  history: Record<string, RatePoint[]>,
): MarketAsset[] {
  const normalized = normalizePublicRates(rows).filter((r) => num(r.buyRate) > 0 && num(r.sellRate) > 0);
  const byCode = new Map(normalized.map((r) => [r.currency, r]));
  const assets: MarketAsset[] = [];

  for (const row of normalized) {
    if (row.currency === 'IQD') continue;
    const cat: MarketAsset['cat'] = isGoldCode(row.currency) ? 'altin' : 'doviz';
    assets.push(
      withStats(
        row.currency,
        names[row.currency] ?? row.currency,
        cat,
        num(row.buyRate),
        num(row.sellRate),
        history[row.currency] ?? [],
      ),
    );
  }

  const xau = byCode.get('XAU');
  const gram = scale(xau, 1 / TROY_OZ_GRAMS);
  if (gram) {
    const products: Array<{ code: string; name: string; factor: number }> = [
      { code: 'GA', name: names.GA ?? 'Gram Altın (24K)', factor: 1 },
      { code: 'CEYREK', name: names.CEYREK ?? 'Çeyrek Altın', factor: 1.754 * (22 / 24) },
      { code: 'YARIM', name: names.YARIM ?? 'Yarım Altın', factor: 3.508 * (22 / 24) },
      { code: 'TAM', name: names.TAM ?? 'Tam Altın', factor: 7.016 * (22 / 24) },
      { code: 'ATA', name: names.ATA ?? 'Ata Cumhuriyet', factor: 7.216 * (22 / 24) },
      { code: 'BILEZIK22', name: names.BILEZIK22 ?? '22 Ayar Bilezik (g)', factor: 22 / 24 },
    ];
    for (const item of products) {
      assets.push(
        withStats(
          item.code,
          item.name,
          'altin',
          gram.buy * item.factor,
          gram.sell * item.factor,
          (history.GA ?? []).map((p) => ({ t: p.t, buy: p.buy * item.factor, sell: p.sell * item.factor })),
          { derived: true, sourceCode: 'XAU' },
        ),
      );
    }
  }

  const xag = byCode.get('XAG');
  const silverGram = scale(xag, 1 / TROY_OZ_GRAMS);
  if (silverGram) {
    assets.push(
      withStats(
        'GUMUS',
        names.GUMUS ?? 'Gümüş (Gram)',
        'altin',
        silverGram.buy,
        silverGram.sell,
        history.GUMUS ?? [],
        { derived: true, sourceCode: 'XAG' },
      ),
    );
  }

  const usd = byCode.get('USD');
  const pairs: Array<{ code: string; name: string; base?: string; quote?: string }> = [
    { code: 'EURUSD', name: names.EURUSD ?? 'EUR / USD', base: 'EUR', quote: 'USD' },
    { code: 'GBPUSD', name: names.GBPUSD ?? 'GBP / USD', base: 'GBP', quote: 'USD' },
    { code: 'USDIQD', name: names.USDIQD ?? 'USD / IQD' },
  ];
  for (const pair of pairs) {
    const quote =
      pair.code === 'USDIQD'
        ? usd
          ? { buy: num(usd.buyRate), sell: num(usd.sellRate) }
          : null
        : cross(byCode.get(pair.base ?? ''), byCode.get(pair.quote ?? ''));
    if (!quote) continue;
    assets.push(
      withStats(pair.code, pair.name, 'parite', quote.buy, quote.sell, history[pair.code] ?? [], {
        derived: pair.code !== 'USDIQD',
      }),
    );
  }

  return assets;
}

export function loadHistory(): Record<string, RatePoint[]> {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, RatePoint[]>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function pushHistory(
  history: Record<string, RatePoint[]>,
  assets: Array<{ code: string; buy: number; sell: number }>,
): Record<string, RatePoint[]> {
  const now = Date.now();
  const next: Record<string, RatePoint[]> = { ...history };
  for (const asset of assets) {
    const prev = next[asset.code] ?? [];
    const last = prev[prev.length - 1];
    if (last && Math.abs(last.buy - asset.buy) < 1e-9 && Math.abs(last.sell - asset.sell) < 1e-9 && now - last.t < 4000) {
      continue;
    }
    const jumped = last && last.buy > 0 && Math.abs(asset.buy - last.buy) / last.buy > 0.25;
    const base = jumped ? [] : prev;
    next[asset.code] = [...base, { t: now, buy: asset.buy, sell: asset.sell }].slice(-MAX_POINTS);
  }
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch {
    /* ignore quota */
  }
  return next;
}

export function chartPoints(history: RatePoint[], tf: ChartTf, fallback: number): number[] {
  const now = Date.now();
  const windowMs =
    tf === '1G' ? 24 * 60 * 60 * 1000 : tf === '1H' ? 7 * 24 * 60 * 60 * 1000 : tf === '1A' ? 30 * 24 * 60 * 60 * 1000 : 365 * 24 * 60 * 60 * 1000;
  const sliced = history.filter((p) => now - p.t <= windowMs).map((p) => p.sell || p.buy);
  if (sliced.length >= 3) return sliced;
  const base = fallback || 1;
  return Array.from({ length: 12 }, (_, i) => base * (1 + Math.sin(i / 2.4) * 0.004));
}

export function loadFavs(): string[] {
  try {
    const raw = localStorage.getItem(FAV_KEY);
    if (!raw) return ['USD', 'EUR', 'XAU', 'GA'];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : ['USD', 'EUR', 'XAU', 'GA'];
  } catch {
    return ['USD', 'EUR', 'XAU', 'GA'];
  }
}

export function saveFavs(favs: string[]) {
  localStorage.setItem(FAV_KEY, JSON.stringify(favs));
}

export function loadAlarms(): PriceAlarm[] {
  try {
    const raw = localStorage.getItem(ALARM_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveAlarms(alarms: PriceAlarm[]) {
  localStorage.setItem(ALARM_KEY, JSON.stringify(alarms));
}

export const BANKNOTE_DENOMS: Record<string, number[]> = {
  USD: [100, 50, 20, 10, 5, 1],
  EUR: [200, 100, 50, 20, 10, 5],
  GBP: [50, 20, 10, 5],
  IQD: [50000, 25000, 10000, 5000, 1000, 500, 250],
};

export function denomsFor(currency: string): number[] {
  return BANKNOTE_DENOMS[currency] ?? [100, 50, 20, 10, 5, 1];
}

export const RECEIPT_CURRENCIES = [
  'USD', 'EUR', 'GBP', 'CHF', 'JPY', 'AUD', 'CAD', 'SAR', 'AED', 'KWD', 'RUB', 'CNY',
  'IRR', 'SEK', 'NOK', 'DKK', 'PLN', 'INR', 'PKR', 'EGP', 'JOD', 'LBP', 'SYP', 'AZN',
  'GEL', 'BAM', 'QAR', 'OMR', 'BHD',
];
