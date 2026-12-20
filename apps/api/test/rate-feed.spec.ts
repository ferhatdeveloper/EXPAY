import { describe, expect, it } from 'vitest';
import {
  convertTryQuotesToIqd,
  parseCbiHtml,
  parseIraqGold,
  parseIraqMarketFx,
  parseTcmbXml,
  scaleOfficialToMarket,
} from '../src/modules/exchange-rates/rate-feed.parsers';

describe('rate feed parsers', () => {
  it('reads TCMB banknote rates and unit', () => {
    const xml = `
      <Tarih_Date Date="12/18/2026">
        <Currency CurrencyCode="USD">
          <Unit>1</Unit>
          <ForexBuying>51.23</ForexBuying>
          <ForexSelling>51.32</ForexSelling>
          <BanknoteBuying>51.19</BanknoteBuying>
          <BanknoteSelling>51.40</BanknoteSelling>
        </Currency>
        <Currency CurrencyCode="JPY">
          <Unit>100</Unit>
          <ForexBuying>31.67</ForexBuying>
          <ForexSelling>31.88</ForexSelling>
          <BanknoteBuying>31.55</BanknoteBuying>
          <BanknoteSelling>32.00</BanknoteSelling>
        </Currency>
      </Tarih_Date>`;
    const parsed = parseTcmbXml(xml);
    expect(parsed.asOf).toBe('12/18/2026');
    expect(parsed.quotes.find((q) => q.currency === 'USD')?.buyRate).toBeCloseTo(51.19);
    expect(parsed.quotes.find((q) => q.currency === 'JPY')?.sellRate).toBeCloseTo(0.32);
  });

  it('falls back to TCMB forex rates when banknote fields are empty', () => {
    const xml = `
      <Tarih_Date Date="12/18/2026">
        <Currency CurrencyCode="RUB">
          <Unit>1</Unit>
          <ForexBuying>0.61288</ForexBuying>
          <ForexSelling>0.62090</ForexSelling>
          <BanknoteBuying></BanknoteBuying>
          <BanknoteSelling></BanknoteSelling>
        </Currency>
      </Tarih_Date>`;
    const parsed = parseTcmbXml(xml);
    expect(parsed.quotes.find((q) => q.currency === 'RUB')?.buyRate).toBeCloseTo(0.61288);
    expect(parsed.quotes.find((q) => q.currency === 'RUB')?.sellRate).toBeCloseTo(0.6209);
  });

  it('reads CBI homepage quotes in IQD', () => {
    const html = `
      <tr><td>U.S. dollar</td><td>USD</td><td>1510.000</td></tr>
      <tr><td>Euro</td><td>EUR</td><td>1617.361</td></tr>
      <tr><td>Gold for a 24-ounce</td><td>GOLD</td><td>5,542,365.000</td></tr>`;
    const quotes = parseCbiHtml(html);
    expect(quotes.find((q) => q.currency === 'USD')?.buyRate).toBe(1510);
    expect(quotes.find((q) => q.currency === 'EUR')?.sellRate).toBeCloseTo(1617.361);
    expect(quotes.find((q) => q.currency === 'XAU')?.buyRate).toBe(5542365);
  });

  it('reads Iraq parallel market dollar', () => {
    const parsed = parseIraqMarketFx({
      asOf: '2026-12-20',
      parallel: { buy: 1688.5, sell: 1688.5 },
      official: { cbi: 1510 },
    });
    expect(parsed?.usdBuy).toBe(1688.5);
    expect(parsed?.officialUsd).toBe(1510);
  });

  it('keeps Iraq gold ounce buy below sell', () => {
    const quotes = parseIraqGold({
      ounce: { buy: { iqd: 6181458 }, sell: { iqd: 6179769 } },
    });
    expect(quotes[0]?.buyRate).toBe(6179769);
    expect(quotes[0]?.sellRate).toBe(6181458);
  });

  it('scales official crosses with the Iraq market dollar', () => {
    const scaled = scaleOfficialToMarket(
      [
        { currency: 'USD', buyRate: 1510, sellRate: 1510 },
        { currency: 'EUR', buyRate: 1617.361, sellRate: 1617.361 },
      ],
      1510,
      1688.5,
      1688.5,
    );
    expect(scaled.find((q) => q.currency === 'USD')?.buyRate).toBe(1688.5);
    expect(scaled.find((q) => q.currency === 'EUR')?.buyRate).toBeCloseTo(1808.55, 1);
  });

  it('converts Harem TRY quotes into IQD with the Iraq dollar', () => {
    const converted = convertTryQuotesToIqd(
      [
        { currency: 'USD', buyRate: 51.41, sellRate: 51.42 },
        { currency: 'EUR', buyRate: 54.87, sellRate: 54.89 },
      ],
      1688.5,
      1688.5,
    );
    expect(converted.find((q) => q.currency === 'USD')?.buyRate).toBe(1688.5);
    expect(converted.find((q) => q.currency === 'EUR')?.buyRate).toBeGreaterThan(1700);
  });

  it('converts Harem ounce gold from USD into IQD', () => {
    const converted = convertTryQuotesToIqd(
      [
        { currency: 'USD', buyRate: 51.41, sellRate: 51.42, pricedIn: 'TRY' },
        { currency: 'XAU', buyRate: 3658, sellRate: 3660, pricedIn: 'USD' },
      ],
      1688.5,
      1688.5,
    );
    expect(converted.find((q) => q.currency === 'XAU')?.buyRate).toBeCloseTo(3658 * 1688.5, 1);
  });
});
