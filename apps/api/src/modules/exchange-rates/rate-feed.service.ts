import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  convertTryQuotesToIqd,
  extractHaremQuotes,
  parseCbiHtml,
  parseIraqGold,
  parseIraqMarketFx,
  parseTcmbXml,
  scaleOfficialToMarket,
  type FeedQuote,
} from './rate-feed.parsers';

export type FeedSourceId = 'HAREM' | 'IRAQ_MARKET' | 'CENTRAL_BANK';

export type FeedSourceResult = {
  id: FeedSourceId;
  ok: boolean;
  asOf: string | null;
  error: string | null;
  quotes: FeedQuote[];
  note: string;
};

export type SuggestedRate = {
  currency: string;
  buyRate: number;
  sellRate: number;
  rawBuyRate: number;
  rawSellRate: number;
  source: FeedSourceId;
};

const FETCH_MS = 12_000;
const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

@Injectable()
export class RateFeedService {
  private readonly logger = new Logger(RateFeedService.name);

  constructor(private readonly prisma: PrismaService) {}

  async pull(branchId?: string, rateType: 'FREE' | 'RAW_FREE' = 'FREE') {
    const iraq = await this.pullIraqMarket();
    const iraqUsd = iraq.quotes.find((q) => q.currency === 'USD');
    const [harem, central] = await Promise.all([
      this.pullHarem(),
      this.pullCentralBanks(iraqUsd),
    ]);

    const cbiUsd = central.quotes.find((q) => q.currency === 'USD');
    const haremUsdTry = harem.quotes.find((q) => q.currency === 'USD');
    const bridgeBuy = iraqUsd?.buyRate ?? cbiUsd?.buyRate;
    const bridgeSell = iraqUsd?.sellRate ?? cbiUsd?.sellRate;

    let haremIqd: FeedQuote[] = [];
    if (harem.ok && bridgeBuy && bridgeSell && haremUsdTry) {
      haremIqd = convertTryQuotesToIqd(harem.quotes, bridgeBuy, bridgeSell);
    }

    let iraqBoard: FeedQuote[] = [];
    if (iraqUsd) {
      const officialUsd = cbiUsd?.buyRate ?? iraqUsd.buyRate;
      iraqBoard = scaleOfficialToMarket(
        cbiUsd ? central.quotes : [],
        officialUsd,
        iraqUsd.buyRate,
        iraqUsd.sellRate,
      );
      const gold = iraq.quotes.filter((q) => q.currency === 'XAU' || q.currency === 'XAG');
      for (const g of gold) {
        iraqBoard = iraqBoard.filter((q) => q.currency !== g.currency);
        iraqBoard.push(g);
      }
      if (!iraqBoard.some((q) => q.currency === 'USD')) {
        iraqBoard.unshift(iraqUsd);
      }
    }

    const spreads = await this.loadSpreads(branchId);
    const suggested = this.buildSuggested(
      {
        IRAQ_MARKET: iraqBoard,
        HAREM: haremIqd,
        CENTRAL_BANK: central.quotes,
      },
      spreads,
      rateType,
    );

    return {
      fetchedAt: new Date().toISOString(),
      quoteUnit: 'IQD',
      sources: [
        {
          ...harem,
          ok: harem.ok && haremIqd.length > 0,
          quotes: haremIqd,
          error:
            harem.ok && haremIqd.length === 0
              ? 'Harem kurları IQD karşılığına çevrilemedi'
              : harem.error,
        },
        { ...iraq, quotes: iraqBoard.length ? iraqBoard : iraq.quotes },
        central,
      ],
      suggested,
    };
  }

  private buildSuggested(
    boards: Record<FeedSourceId, FeedQuote[]>,
    spreads: Map<string, { buySpread: number; sellSpread: number }>,
    rateType: 'FREE' | 'RAW_FREE',
  ): SuggestedRate[] {
    const order: FeedSourceId[] = ['IRAQ_MARKET', 'HAREM', 'CENTRAL_BANK'];
    const currencies = new Set<string>(['IQD']);
    for (const id of order) {
      for (const q of boards[id]) currencies.add(q.currency);
    }
    const out: SuggestedRate[] = [];
    for (const currency of currencies) {
      if (currency === 'IQD') {
        out.push({
          currency,
          buyRate: 1,
          sellRate: 1,
          rawBuyRate: 1,
          rawSellRate: 1,
          source: 'IRAQ_MARKET',
        });
        continue;
      }
      let picked: FeedQuote | undefined;
      let source: FeedSourceId = 'IRAQ_MARKET';
      for (const id of order) {
        picked = boards[id].find((q) => q.currency === currency);
        if (picked) {
          source = id;
          break;
        }
      }
      if (!picked) continue;
      const spread = spreads.get(currency) ?? { buySpread: 0, sellSpread: 0 };
      const rawBuy = round6(picked.buyRate);
      const rawSell = round6(picked.sellRate);
      const buyRate =
        rateType === 'FREE' ? round6(rawBuy * (1 - spread.buySpread / 100)) : rawBuy;
      const sellRate =
        rateType === 'FREE' ? round6(rawSell * (1 + spread.sellSpread / 100)) : rawSell;
      out.push({ currency, buyRate, sellRate, rawBuyRate: rawBuy, rawSellRate: rawSell, source });
    }
    return out.sort((a, b) => a.currency.localeCompare(b.currency));
  }

  private async loadSpreads(branchId?: string) {
    const map = new Map<string, { buySpread: number; sellSpread: number }>();
    const currencies = await this.prisma.currency.findMany({
      where: { active: true },
      select: { code: true, buySpread: true, sellSpread: true },
    });
    for (const c of currencies) {
      map.set(c.code, {
        buySpread: Number(c.buySpread),
        sellSpread: Number(c.sellSpread),
      });
    }
    void branchId;
    return map;
  }

  private async pullIraqMarket(): Promise<FeedSourceResult> {
    try {
      const [fx, gold] = await Promise.all([
        this.fetchJson('https://iraqsm.com/data/fx.json'),
        this.fetchJson('https://iraqsm.com/data/gold.json').catch(() => null),
      ]);
      const parsed = parseIraqMarketFx(fx);
      if (!parsed) throw new Error('Irak piyasa JSON beklenen alanları içermiyor');
      const quotes: FeedQuote[] = [
        { currency: 'USD', buyRate: parsed.usdBuy, sellRate: parsed.usdSell },
      ];
      if (gold) quotes.push(...parseIraqGold(gold));
      return {
        id: 'IRAQ_MARKET',
        ok: true,
        asOf: parsed.asOf,
        error: null,
        quotes,
        note: 'IQWealth (iraqsm.com) Bağdat paralel piyasa',
      };
    } catch (err) {
      return this.fail('IRAQ_MARKET', err, 'Irak serbest piyasa');
    }
  }

  private async pullCentralBanks(iraqUsd?: FeedQuote): Promise<FeedSourceResult> {
    const quotes: FeedQuote[] = [];
    const notes: string[] = [];
    const errors: string[] = [];
    let asOf: string | null = null;

    try {
      const html = await this.fetchText('https://cbi.iq/?lang=en');
      const cbi = parseCbiHtml(html);
      if (cbi.length === 0) throw new Error('CBI tablosu okunamadı');
      quotes.push(...cbi.map((q) => ({ ...q, pricedIn: 'IQD' as const })));
      notes.push('Irak Merkez Bankası');
    } catch (err) {
      errors.push(`CBI: ${messageOf(err)}`);
    }

    try {
      const xml = await this.fetchText('https://www.tcmb.gov.tr/kurlar/today.xml');
      const tcmb = parseTcmbXml(xml);
      asOf = tcmb.asOf;
      const usd = tcmb.quotes.find((q) => q.currency === 'USD');
      const cbiUsd = quotes.find((q) => q.currency === 'USD');
      const pivotBuy = cbiUsd?.buyRate ?? iraqUsd?.buyRate;
      const pivotSell = cbiUsd?.sellRate ?? iraqUsd?.sellRate;
      if (usd && pivotBuy && pivotSell) {
        for (const q of tcmb.quotes) {
          if (quotes.some((existing) => existing.currency === q.currency)) continue;
          quotes.push({
            currency: q.currency,
            buyRate: (q.buyRate / usd.sellRate) * pivotBuy,
            sellRate: (q.sellRate / usd.buyRate) * pivotSell,
            pricedIn: 'IQD',
          });
        }
      }
      notes.push('TCMB');
    } catch (err) {
      errors.push(`TCMB: ${messageOf(err)}`);
    }

    if (quotes.length === 0) {
      return {
        id: 'CENTRAL_BANK',
        ok: false,
        asOf,
        error: errors.join(' · ') || 'Merkez bankası kuru alınamadı',
        quotes: [],
        note: 'CBI + TCMB',
      };
    }
    return {
      id: 'CENTRAL_BANK',
      ok: errors.length === 0,
      asOf,
      error: errors.length ? errors.join(' · ') : null,
      quotes,
      note: notes.join(' + ') || 'CBI + TCMB',
    };
  }

  private async pullHarem(): Promise<FeedSourceResult> {
    try {
      const quotes = await this.fetchHaremSocket();
      if (quotes.length === 0) throw new Error('Harem fiyat listesi boş döndü');
      return {
        id: 'HAREM',
        ok: true,
        asOf: new Date().toISOString(),
        error: null,
        quotes,
        note: 'Harem Altın canlı piyasa (TRY), IQD karşılığı Irak doları ile hesaplanır',
      };
    } catch (err) {
      const raw = messageOf(err);
      this.logger.warn(`Harem feed failed: ${raw}`);
      const blocked = /403|Turnstile|reddedildi|forbidden/i.test(raw);
      return this.fail(
        'HAREM',
        blocked
          ? new Error('Harem canlı fiyatları Cloudflare Turnstile ile korunuyor')
          : err,
        'Harem canlı fiyatları Cloudflare Turnstile ile korunuyor; otomatik çekim reddedildi',
      );
    }
  }

  private async fetchHaremSocket(): Promise<FeedQuote[]> {
    const tokenRes = await this.fetchJson<{ t?: string }>(
      'https://hrmsocketonly.haremaltin.com/sock_t.php',
      {
        Origin: 'https://canlipiyasalar.haremaltin.com',
        Referer: 'https://canlipiyasalar.haremaltin.com/',
      },
    );
    const token = tokenRes?.t;
    const base =
      'https://hrmsocketonly.haremaltin.com/socket.io/?EIO=4&transport=polling' +
      (token ? `&t=${encodeURIComponent(token)}` : '');
    const handshake = await this.fetchText(base, {
      Origin: 'https://canlipiyasalar.haremaltin.com',
      Referer: 'https://canlipiyasalar.haremaltin.com/',
    });
    if (handshake.includes('403') || handshake.startsWith('<')) {
      throw new Error('Harem canlı bağlantısı reddedildi');
    }
    const payload = handshake.startsWith('0') ? handshake.slice(1) : handshake;
    const sid = JSON.parse(payload)?.sid as string | undefined;
    if (!sid) throw new Error('Harem oturum kimliği alınamadı');

    const sessionUrl = `${base}&sid=${encodeURIComponent(sid)}`;
    await this.fetchText(sessionUrl, {
      Origin: 'https://canlipiyasalar.haremaltin.com',
      Referer: 'https://canlipiyasalar.haremaltin.com/',
      'Content-Type': 'text/plain;charset=UTF-8',
    }, '40');

    const collected: FeedQuote[] = [];
    for (let i = 0; i < 4; i++) {
      const packet = await this.fetchText(sessionUrl, {
        Origin: 'https://canlipiyasalar.haremaltin.com',
        Referer: 'https://canlipiyasalar.haremaltin.com/',
      });
      collected.push(...extractHaremQuotes(safeJson(packet)));
      if (collected.length > 0) break;
    }
    const uniq = new Map(collected.map((q) => [q.currency, q]));
    return [...uniq.values()];
  }

  private fail(id: FeedSourceId, err: unknown, note: string): FeedSourceResult {
    return {
      id,
      ok: false,
      asOf: null,
      error: messageOf(err),
      quotes: [],
      note,
    };
  }

  private async fetchJson<T = unknown>(url: string, headers: Record<string, string> = {}): Promise<T> {
    const text = await this.fetchText(url, headers);
    return JSON.parse(text) as T;
  }

  private async fetchText(
    url: string,
    headers: Record<string, string> = {},
    body?: string,
  ): Promise<string> {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), FETCH_MS);
    try {
      const res = await fetch(url, {
        method: body ? 'POST' : 'GET',
        headers: {
          'User-Agent': UA,
          Accept: '*/*',
          ...headers,
        },
        body,
        signal: ctrl.signal,
      });
      const text = await res.text();
      if (!res.ok) {
        throw new Error(`${res.status} ${url}`);
      }
      return text;
    } finally {
      clearTimeout(timer);
    }
  }
}

function round6(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}

function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function safeJson(packet: string): unknown {
  const start = packet.indexOf('[');
  const obj = packet.indexOf('{');
  const idx = start >= 0 && (obj < 0 || start < obj) ? start : obj;
  if (idx < 0) return null;
  try {
    return JSON.parse(packet.slice(idx));
  } catch {
    return packet;
  }
}
