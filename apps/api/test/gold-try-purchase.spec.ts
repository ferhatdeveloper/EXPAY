import { describe, it, expect } from 'vitest';
import {
  boardRateToGramIqd,
  computeGoldDeal,
  fineGramsOf,
  iqdAmountOf,
  productBoardPrice,
} from '../src/modules/gold-counter/gold-pricing';
import { cashDigits, resolveQuoteCurrency, roundCashAmount } from '../src/modules/gold-counter/gold-quote';
import {
  applyPurchasePayment,
  invoiceTotals,
  purchaseLineAmount,
  wholesalerOutstanding,
} from '../src/modules/gold-counter/gold-purchase';
import { signedCariAmount } from '../src/modules/customer/cari-balance';
import { formatCashGuardAmount } from '../src/modules/cash/cash-balance.guard';

describe('TRY kuyumcu fiyat ve kasa yuvarlama', () => {
  it('TR şube veya TRY ana para IQ dışıysa TRY teklif eder', () => {
    expect(resolveQuoteCurrency({ country: 'TR', baseCurrency: 'IQD' })).toBe('TRY');
    expect(resolveQuoteCurrency({ country: 'IQ', baseCurrency: 'TRY' })).toBe('IQD');
    expect(resolveQuoteCurrency({ country: '', baseCurrency: 'TRY' })).toBe('TRY');
    expect(resolveQuoteCurrency({ country: 'IQ', baseCurrency: 'IQD' })).toBe('IQD');
  });

  it('TRY tutarını iki kuruşa, IQD tutarını tam dinara yuvarlar', () => {
    expect(cashDigits('TRY')).toBe(2);
    expect(cashDigits('IQD')).toBe(0);
    expect(roundCashAmount(1234.567, 'TRY')).toBe(1234.57);
    expect(roundCashAmount(1234.567, 'IQD')).toBe(1235);
    expect(iqdAmountOf(1.754 * 0.916, 3120.456, 'TRY')).toBe(roundCashAmount(1.754 * 0.916 * 3120.456, 'TRY'));
    expect(formatCashGuardAmount(12.3, 'TRY')).toBe('12.3');
    expect(formatCashGuardAmount(12.345, 'TRY')).toBe('12.35');
  });

  it('TRY gram ve ons pano kurunu gram fiyata çevirir', () => {
    expect(boardRateToGramIqd('XAU', 3120.5, 34.2, 'TRY')).toBe(3120.5);
    const ounce = boardRateToGramIqd('XAU', 97_200, 34.2, 'TRY');
    expect(ounce).toBeGreaterThan(3000);
    expect(ounce).toBeLessThan(3300);
  });

  it('TRY tezgâh tutarını iki kuruş bırakır', () => {
    const deal = computeGoldDeal({
      dealType: 'SELL',
      metalCode: 'XAU',
      productKind: 'GRAM',
      grams: 1.25,
      purity: 0.995,
      ratePerGram: 3120.456,
      laborIqd: 15.555,
      laborMode: 'ADD',
      quoteCurrency: 'TRY',
    });
    expect(deal.metalIqd).toBe(iqdAmountOf(deal.fineGrams, 3120.456, 'TRY'));
    expect(deal.iqdAmount).toBe(roundCashAmount(deal.metalIqd + 15.56, 'TRY'));
    expect(String(deal.iqdAmount)).toMatch(/^\d+(\.\d{1,2})?$/);
    const board = productBoardPrice({ productKind: 'CEYREK', ratePerGram: 3120.5, quoteCurrency: 'TRY' });
    expect(board).toBe(iqdAmountOf(fineGramsOf(1.754, 0.916), 3120.5, 'TRY'));
  });
});

describe('Toptancı alış faturası borç ve ödeme', () => {
  it('açık fatura CREDIT bakiyeyi artırır, ödeme DEBIT ile düşürür', () => {
    const line = purchaseLineAmount({ piece: true, quantity: 2, unitCost: 1250.555 }, 'TRY');
    expect(line).toBe(2501.11);
    const totals = invoiceTotals([line], 500, 'TRY');
    expect(totals.totalAmount).toBe(2501.11);
    expect(totals.paidAmount).toBe(500);
    expect(totals.unpaidAmount).toBe(2001.11);

    let balance = 0;
    balance += signedCariAmount('CREDIT', totals.unpaidAmount);
    expect(wholesalerOutstanding(balance, 'TRY')).toBe(2001.11);

    const payment = applyPurchasePayment(totals.unpaidAmount, 1000, 'TRY');
    balance += signedCariAmount('DEBIT', payment.paidDelta);
    expect(payment.unpaidAmount).toBe(1001.11);
    expect(wholesalerOutstanding(balance, 'TRY')).toBe(1001.11);

    const rest = applyPurchasePayment(payment.unpaidAmount, 1001.11, 'TRY');
    balance += signedCariAmount('DEBIT', rest.paidDelta);
    expect(rest.unpaidAmount).toBe(0);
    expect(wholesalerOutstanding(balance, 'TRY')).toBe(0);
  });

  it('fazla ödemeyi ve tam ödenmiş faturayı reddeder', () => {
    expect(() => invoiceTotals([1000], 1000.01, 'TRY')).toThrow(/aşamaz/);
    expect(() => applyPurchasePayment(0, 10, 'TRY')).toThrow(/fazla/);
    expect(() => applyPurchasePayment(50, 0, 'TRY')).toThrow(/sıfırdan/);
  });
});
