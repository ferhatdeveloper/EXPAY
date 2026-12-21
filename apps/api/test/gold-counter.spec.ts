import { describe, it, expect } from 'vitest';
import {
  boardRateToGramIqd,
  computeGoldDeal,
  fineGramsOf,
  fireGramsOf,
  gramQuoteFromBoard,
  iqdAmountOf,
  normalizePurity,
  productBoardPrice,
  settleIqdAmount,
  stockFineGramsOf,
} from '../src/modules/gold-counter/gold-pricing';
import { cashShortfallMessage } from '../src/modules/cash/cash-balance.guard';
import { drawerClosedMessage } from '../src/modules/cash/drawer-ops.guard';
import { decodeGoldImage } from '../src/modules/gold-counter/gold-image';
import {
  applyCatalogStockAdjust,
  applyCatalogStockIn,
  applyCatalogStockOut,
  applyCatalogStockRestore,
  assertCatalogStockAvailable,
} from '../src/modules/gold-counter/gold-stock';

describe('Kuyumcu tezgâh fiyat ve ayar', () => {
  it('22 ayarı milyeme çevirir', () => {
    expect(normalizePurity(22)).toBeCloseTo(22 / 24, 4);
    expect(normalizePurity(0.916)).toBe(0.916);
    expect(normalizePurity(916)).toBe(0.916);
    expect(normalizePurity(21)).toBeCloseTo(21 / 24, 4);
    expect(normalizePurity(8)).toBeCloseTo(8 / 24, 4);
  });

  it('has gram ve IQD tutarını hesaplar', () => {
    const fine = fineGramsOf(10, 0.916);
    expect(fine).toBe(9.16);
    expect(iqdAmountOf(fine, 198654.2)).toBe(Math.round(9.16 * 198654.2));
  });

  it('çeyrek altını standart gramaj ve 22 ayar hasına çevirir', () => {
    const deal = computeGoldDeal({
      dealType: 'BUY',
      metalCode: 'XAU',
      productKind: 'CEYREK',
      quantity: 2,
      ratePerGram: 200_000,
    });
    expect(deal.grams).toBeCloseTo(3.508, 4);
    expect(deal.purity).toBe(0.916);
    expect(deal.fineGrams).toBe(fineGramsOf(3.508, 0.916));
    expect(deal.iqdAmount).toBe(iqdAmountOf(deal.fineGrams, 200_000));
  });

  it('hurda alışta fireyi has gramdan düşer', () => {
    const deal = computeGoldDeal({
      dealType: 'BUY',
      dealKind: 'SCRAP',
      metalCode: 'XAU',
      productKind: 'HURDA',
      grams: 10,
      purity: 0.916,
      firePercent: 2,
      ratePerGram: 200_000,
    });
    expect(deal.fireGrams).toBe(0.2);
    expect(deal.netGrams).toBe(9.8);
    expect(deal.fineGrams).toBe(fineGramsOf(9.8, 0.916));
    expect(deal.iqdAmount).toBe(iqdAmountOf(deal.fineGrams, 200_000));
  });

  it('satışta işçiliği ekler, hurdada işçiliği düşer', () => {
    expect(settleIqdAmount(1_000_000, 50_000, 'ADD')).toBe(1_050_000);
    expect(settleIqdAmount(1_000_000, 50_000, 'DEDUCT')).toBe(950_000);
    const sale = computeGoldDeal({
      dealType: 'SELL',
      metalCode: 'XAU',
      productKind: 'BILEZIK',
      grams: 20,
      purity: 22,
      laborIqd: 75_000,
      ratePerGram: 180_000,
    });
    expect(sale.laborMode).toBe('ADD');
    expect(sale.iqdAmount).toBe(sale.metalIqd + 75_000);
    const scrap = computeGoldDeal({
      dealType: 'BUY',
      dealKind: 'SCRAP',
      metalCode: 'XAU',
      productKind: 'HURDA',
      grams: 12,
      purity: 18,
      laborIqd: 20_000,
      ratePerGram: 180_000,
    });
    expect(scrap.laborMode).toBe('DEDUCT');
    expect(scrap.iqdAmount).toBe(scrap.metalIqd - 20_000);
  });

  it('hurda satışını ve gümüş çeyreği reddeder', () => {
    expect(() =>
      computeGoldDeal({
        dealType: 'SELL',
        dealKind: 'SCRAP',
        metalCode: 'XAU',
        productKind: 'HURDA',
        grams: 5,
        ratePerGram: 180_000,
      }),
    ).toThrow(/Hurda/);
    expect(() =>
      computeGoldDeal({
        dealType: 'BUY',
        metalCode: 'XAG',
        productKind: 'CEYREK',
        quantity: 1,
        ratePerGram: 1_500,
      }),
    ).toThrow(/maden/);
  });

  it('ata cumhuriyet pano fiyatını has gramdan üretir', () => {
    const price = productBoardPrice({ productKind: 'ATA', ratePerGram: 200_000 });
    expect(price).toBe(iqdAmountOf(fineGramsOf(7.216, 0.916), 200_000));
  });

  it('eski fişte saklı has yoksa fire düşülmüş gramı kullanır', () => {
    expect(stockFineGramsOf({ grams: 10, purity: 0.916, fireGrams: 0.2 })).toBe(fineGramsOf(9.8, 0.916));
    expect(fireGramsOf(10, 0, 1)).toBe(0.1);
  });

  it('XAU ons kurunu gram fiyata çevirir', () => {
    const gram = boardRateToGramIqd('XAU', 6_178_842.03465, 1688.91555);
    expect(gram).toBeGreaterThan(190_000);
    expect(gram).toBeLessThan(210_000);
  });

  it('ters XAG kotasyonunu gram IQD yapar', () => {
    const quote = gramQuoteFromBoard({
      metalCode: 'XAG',
      buyRate: 0.043055,
      sellRate: 0.044585,
      usdBuyRate: 1688.91555,
      usdSellRate: 1689.126675,
    });
    expect(quote.buyRatePerGram).toBeGreaterThan(800);
    expect(quote.buyRatePerGram).toBeLessThan(2500);
    expect(quote.sellRatePerGram).toBeGreaterThan(quote.buyRatePerGram);
  });

  it('XAU ons kurunda satış gramı alışın üstünde kalır', () => {
    const quote = gramQuoteFromBoard({
      metalCode: 'XAU',
      buyRate: 6_178_842.03465,
      sellRate: 6_182_694.2916,
      usdBuyRate: 1688.91555,
      usdSellRate: 1689.126675,
    });
    expect(quote.buyRatePerGram).toBeGreaterThan(190_000);
    expect(quote.sellRatePerGram).toBeGreaterThan(quote.buyRatePerGram);
  });

  it('yetersiz maden stoğu mesajı üretir', () => {
    expect(cashShortfallMessage('XAU', 1.5, 0)).toMatch(/stok yetersiz|kasa yetersiz/);
  });

  it('kapalı çekmece mesajı üretir', () => {
    expect(drawerClosedMessage({ name: 'XAU Vezne' })).toContain('Kapalı çekmecede');
  });

  it('ürün stok girişi satılabilir adet ve gramı artırır', () => {
    const next = applyCatalogStockIn(
      { piece: true, unitGrams: 1.754, stockQty: 1, stockGrams: 1.754, purity: 0.916 },
      { quantity: 2 },
    );
    expect(next.stockQty).toBe(3);
    expect(next.stockGrams).toBeCloseTo(5.262, 4);
    expect(next.fineGrams).toBeCloseTo(3.508 * 0.916, 4);
  });

  it('satış ürün stoğunu düşürür ve fazla satışı reddeder', () => {
    const product = { piece: true, unitGrams: 1.754, stockQty: 2, stockGrams: 3.508, purity: 0.916 };
    const sold = applyCatalogStockOut(product, 1, 1.754);
    expect(sold.stockQty).toBe(1);
    expect(sold.stockGrams).toBeCloseTo(1.754, 4);
    expect(() => assertCatalogStockAvailable(product, 3, 5.262)).toThrow(/yetersiz/);
    expect(() => applyCatalogStockOut(product, 3, 5.262)).toThrow(/yetersiz/);
  });

  it('gramajlı ürün satışında gram stoğunu kontrol eder', () => {
    const product = { piece: false, unitGrams: null, stockQty: 10, stockGrams: 10, purity: 0.995 };
    const sold = applyCatalogStockOut(product, 1, 4);
    expect(sold.stockGrams).toBe(6);
    expect(() => applyCatalogStockOut(product, 1, 11)).toThrow(/yetersiz/);
    const restored = applyCatalogStockRestore({ ...product, stockQty: 6, stockGrams: 6 }, 1, 4);
    expect(restored.stockGrams).toBe(10);
  });

  it('stok düzeltmesi hedef adede iner veya çıkar', () => {
    const product = { piece: true, unitGrams: 1.754, stockQty: 2, stockGrams: 3.508, purity: 0.916 };
    const up = applyCatalogStockAdjust(product, { quantity: 5 });
    expect(up.direction).toBe('IN');
    expect(up.stockQty).toBe(5);
    expect(up.stockGrams).toBeCloseTo(8.77, 4);
    const down = applyCatalogStockAdjust(product, { quantity: 1 });
    expect(down.direction).toBe('OUT');
    expect(down.stockQty).toBe(1);
    expect(down.stockGrams).toBeCloseTo(1.754, 4);
    expect(() => applyCatalogStockAdjust(product, { quantity: -1 })).toThrow(/sıfır/);
    const same = applyCatalogStockAdjust(product, { quantity: 2 });
    expect(same.direction).toBe('NONE');
  });

  it('ürün görselini JPEG olarak kabul eder', () => {
    const png =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const decoded = decodeGoldImage({ mimeType: 'image/png', dataBase64: png });
    expect(decoded.ext).toBe('.png');
    expect(decoded.buffer.length).toBeGreaterThan(10);
    expect(() => decodeGoldImage({ mimeType: 'image/gif', dataBase64: png })).toThrow(/JPEG|PNG|WEBP/);
  });
});
