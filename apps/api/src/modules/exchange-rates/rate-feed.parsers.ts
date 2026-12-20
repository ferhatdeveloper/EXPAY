export type FeedQuote = {
  currency: string;
  buyRate: number;
  sellRate: number;
  unit?: number;
  pricedIn?: 'TRY' | 'USD' | 'IQD';
};

const CBI_NAME_TO_CODE: Record<string, string> = {
  'u.s. dollar': 'USD',
  euro: 'EUR',
  'pound sterling': 'GBP',
  'canadian dollar': 'CAD',
  'swiss franc': 'CHF',
  'swedish krone': 'SEK',
  'norwegian krone': 'NOK',
  'danish krone': 'DKK',
  'japanese yen': 'JPY',
  'chinese yuan': 'CNY',
  'u.a.e dirham': 'AED',
  'jordanian dinar': 'JOD',
  'australian dollar': 'AUD',
  'saudi arabian rial': 'SAR',
  'omani rial': 'OMR',
  'indian rupee': 'INR',
  'turkish lira': 'TRY',
  'qatari riyal': 'QAR',
  gold: 'XAU',
};

export function parseNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value !== 'string') return null;
  if (!value.trim()) return null;
  let cleaned = value.replace(/[^\d,.\-]/g, '');
  if (!cleaned) return null;
  const lastComma = cleaned.lastIndexOf(',');
  const lastDot = cleaned.lastIndexOf('.');
  if (lastComma >= 0 && lastDot >= 0) {
    cleaned =
      lastComma > lastDot
        ? cleaned.replace(/\./g, '').replace(',', '.')
        : cleaned.replace(/,/g, '');
  } else if (lastComma >= 0) {
    const parts = cleaned.split(',');
    const thousands = parts.length > 1 && parts.slice(1).every((part) => part.length === 3);
    cleaned = thousands ? parts.join('') : cleaned.replace(',', '.');
  }
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export function parseTcmbXml(xml: string): { asOf: string | null; quotes: FeedQuote[] } {
  const dateMatch = xml.match(/Date="([^"]+)"/);
  const quotes: FeedQuote[] = [];
  const blocks = xml.match(/<Currency[\s\S]*?<\/Currency>/g) ?? [];
  for (const block of blocks) {
    const code = block.match(/CurrencyCode="([A-Z]{3})"/)?.[1];
    if (!code) continue;
    const unit = parseNumber(block.match(/<Unit>([^<]+)<\/Unit>/)?.[1] ?? '1') ?? 1;
    const buy =
      parseNumber(block.match(/<BanknoteBuying>([^<]*)<\/BanknoteBuying>/)?.[1]) ??
      parseNumber(block.match(/<ForexBuying>([^<]*)<\/ForexBuying>/)?.[1]);
    const sell =
      parseNumber(block.match(/<BanknoteSelling>([^<]*)<\/BanknoteSelling>/)?.[1]) ??
      parseNumber(block.match(/<ForexSelling>([^<]*)<\/ForexSelling>/)?.[1]);
    if (buy == null || sell == null || buy <= 0 || sell <= 0) continue;
    quotes.push({
      currency: code,
      buyRate: buy / unit,
      sellRate: sell / unit,
      unit,
    });
  }
  return { asOf: dateMatch?.[1] ?? null, quotes };
}

export function parseCbiHtml(html: string): FeedQuote[] {
  const text = html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ');
  const quotes: FeedQuote[] = [];
  const rowRe =
    /(U\.S\. dollar|Euro|Pound Sterling|Canadian Dollar|Swiss Franc|Swedish krone|Norwegian krone|Danish krone|Japanese yen|Chinese Yuan|U\.A\.E Dirham|Jordanian Dinar|Australian Dollar|Saudi Arabian Rial|Omani Rial|Indian Rupee|Turkish Lira|Qatari Riyal|Gold for a 24-ounce)\s+([A-Z]{3}|GOLD)\s+([\d,.]+)/gi;
  let match: RegExpExecArray | null;
  while ((match = rowRe.exec(text))) {
    const code = match[2] === 'GOLD' ? 'XAU' : match[2];
    const mid = parseNumber(match[3]);
    if (!code || mid == null || mid <= 0) continue;
    quotes.push({ currency: code, buyRate: mid, sellRate: mid });
  }
  if (quotes.length === 0) {
    for (const [name, code] of Object.entries(CBI_NAME_TO_CODE)) {
      const re = new RegExp(`${name}\\s+(?:[A-Z]{3}|GOLD)\\s+([\\d,.]+)`, 'i');
      const found = text.match(re);
      const mid = found ? parseNumber(found[1]) : null;
      if (mid && mid > 0) quotes.push({ currency: code, buyRate: mid, sellRate: mid });
    }
  }
  return quotes;
}

export function parseIraqMarketFx(payload: unknown): {
  asOf: string | null;
  usdBuy: number;
  usdSell: number;
  officialUsd: number | null;
} | null {
  if (!payload || typeof payload !== 'object') return null;
  const data = payload as {
    asOf?: string;
    parallel?: { buy?: number; sell?: number };
    official?: { cbi?: number };
  };
  const usdBuy = Number(data.parallel?.buy);
  const usdSell = Number(data.parallel?.sell);
  if (!Number.isFinite(usdBuy) || !Number.isFinite(usdSell) || usdBuy <= 0 || usdSell <= 0) {
    return null;
  }
  const official = Number(data.official?.cbi);
  return {
    asOf: data.asOf ?? null,
    usdBuy,
    usdSell,
    officialUsd: Number.isFinite(official) && official > 0 ? official : null,
  };
}

export function parseIraqGold(payload: unknown): FeedQuote[] {
  if (!payload || typeof payload !== 'object') return [];
  const data = payload as {
    ounce?: { buy?: { iqd?: number }; sell?: { iqd?: number } };
    gramByCarat?: Array<{ karat?: number; iqd?: number }>;
  };
  const quotes: FeedQuote[] = [];
  const ounceBuy = Number(data.ounce?.buy?.iqd);
  const ounceSell = Number(data.ounce?.sell?.iqd);
  if (ounceBuy > 0 && ounceSell > 0) {
    quotes.push({
      currency: 'XAU',
      buyRate: Math.min(ounceBuy, ounceSell),
      sellRate: Math.max(ounceBuy, ounceSell),
      pricedIn: 'IQD',
    });
  }
  return quotes;
}

export function extractHaremQuotes(payload: unknown): FeedQuote[] {
  const found = new Map<string, FeedQuote>();
  walk(payload, found);
  return [...found.values()];
}

function walk(node: unknown, found: Map<string, FeedQuote>) {
  if (!node) return;
  if (Array.isArray(node)) {
    for (const item of node) walk(item, found);
    return;
  }
  if (typeof node !== 'object') return;
  const rec = node as Record<string, unknown>;
  const symbol = String(rec.code ?? rec.symbol ?? rec.kod ?? rec.kaynak_kod ?? '');
  const buy = parseNumber(rec.alis ?? rec.buy ?? rec.buying);
  const sell = parseNumber(rec.satis ?? rec.sell ?? rec.selling);
  const mapped = mapHaremSymbol(symbol);
  const pricedIn = haremPricedIn(symbol);
  if (mapped && pricedIn && buy && sell && buy > 0 && sell > 0) {
    found.set(mapped, { currency: mapped, buyRate: buy, sellRate: sell, pricedIn });
  }
  for (const [key, value] of Object.entries(rec)) {
    const fromKey = mapHaremSymbol(key);
    const keyPricedIn = haremPricedIn(key);
    if (fromKey && keyPricedIn && value && typeof value === 'object') {
      const child = value as Record<string, unknown>;
      const childBuy = parseNumber(child.alis ?? child.buy ?? child.buying);
      const childSell = parseNumber(child.satis ?? child.sell ?? child.selling);
      if (childBuy && childSell) {
        found.set(fromKey, {
          currency: fromKey,
          buyRate: childBuy,
          sellRate: childSell,
          pricedIn: keyPricedIn,
        });
      }
    }
    walk(value, found);
  }
}

const HAREM_SYMBOLS: Record<string, { currency: string; pricedIn: 'TRY' | 'USD' }> = {
  USDTRY: { currency: 'USD', pricedIn: 'TRY' },
  EURTRY: { currency: 'EUR', pricedIn: 'TRY' },
  GBPTRY: { currency: 'GBP', pricedIn: 'TRY' },
  CHFTRY: { currency: 'CHF', pricedIn: 'TRY' },
  AUDTRY: { currency: 'AUD', pricedIn: 'TRY' },
  CADTRY: { currency: 'CAD', pricedIn: 'TRY' },
  SARTRY: { currency: 'SAR', pricedIn: 'TRY' },
  JPYTRY: { currency: 'JPY', pricedIn: 'TRY' },
  NOKTRY: { currency: 'NOK', pricedIn: 'TRY' },
  SEKTRY: { currency: 'SEK', pricedIn: 'TRY' },
  DKKTRY: { currency: 'DKK', pricedIn: 'TRY' },
  ONS: { currency: 'XAU', pricedIn: 'USD' },
  XAUUSD: { currency: 'XAU', pricedIn: 'USD' },
  XAGUSD: { currency: 'XAG', pricedIn: 'USD' },
  KULCEALTIN: { currency: 'XAU_GRAM', pricedIn: 'TRY' },
  ALTIN: { currency: 'XAU_GRAM', pricedIn: 'TRY' },
};

export function mapHaremSymbol(symbol: string): string | null {
  const key = symbol.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return HAREM_SYMBOLS[key]?.currency ?? null;
}

export function haremPricedIn(symbol: string): 'TRY' | 'USD' | null {
  const key = symbol.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return HAREM_SYMBOLS[key]?.pricedIn ?? null;
}

export function convertTryQuotesToIqd(
  tryQuotes: FeedQuote[],
  usdIqdBuy: number,
  usdIqdSell: number,
): FeedQuote[] {
  const usd = tryQuotes.find((q) => q.currency === 'USD');
  if (!usd || usd.buyRate <= 0 || usd.sellRate <= 0) return [];
  const out: FeedQuote[] = [];
  for (const q of tryQuotes) {
    if (q.currency === 'USD') {
      out.push({ currency: 'USD', buyRate: usdIqdBuy, sellRate: usdIqdSell });
      continue;
    }
    if (q.currency === 'XAU_GRAM') continue;
    if (q.pricedIn === 'USD') {
      const buy = q.buyRate * usdIqdBuy;
      const sell = q.sellRate * usdIqdSell;
      if (buy > 0 && sell > 0) out.push({ currency: q.currency, buyRate: buy, sellRate: sell, pricedIn: 'IQD' });
      continue;
    }
    const buy = (q.buyRate / usd.sellRate) * usdIqdBuy;
    const sell = (q.sellRate / usd.buyRate) * usdIqdSell;
    if (buy > 0 && sell > 0) {
      out.push({ currency: q.currency, buyRate: buy, sellRate: sell });
    }
  }
  return out;
}

export function scaleOfficialToMarket(
  official: FeedQuote[],
  officialUsd: number,
  marketUsdBuy: number,
  marketUsdSell: number,
): FeedQuote[] {
  if (officialUsd <= 0) return [];
  return official
    .filter((q) => q.currency !== 'IQD')
    .map((q) => ({
      currency: q.currency,
      buyRate: q.currency === 'USD' ? marketUsdBuy : (q.buyRate / officialUsd) * marketUsdBuy,
      sellRate: q.currency === 'USD' ? marketUsdSell : (q.sellRate / officialUsd) * marketUsdSell,
    }));
}
