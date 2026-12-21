import { describe, it, expect } from 'vitest';
import { countAdjustTarget, countHasDiff, fireGramsOfJob } from '../src/modules/jeweler/jeweler-count';
import { fineGramsOf, normalizePurity } from '../src/modules/gold-counter/gold-pricing';

describe('Kuyumcu sayım ve atölye', () => {
  it('adetli üründe sayım hedefini adede göre verir', () => {
    expect(countAdjustTarget({ piece: true, countedQty: 3, countedGrams: 5.26 })).toEqual({ quantity: 3 });
  });

  it('gramlı üründe sayım hedefini grama göre verir', () => {
    expect(countAdjustTarget({ piece: false, countedQty: 1, countedGrams: 12.4 })).toEqual({ grams: 12.4 });
  });

  it('sayım farkını adet ve gram için ayırır', () => {
    expect(countHasDiff(true, 2, 3.5, 2, 3.5)).toBe(false);
    expect(countHasDiff(true, 2, 3.5, 1, 1.75)).toBe(true);
    expect(countHasDiff(false, 1, 10, 1, 9.5)).toBe(true);
  });

  it('atölye firesini giriş eksi çıkış olarak hesaplar', () => {
    expect(fireGramsOfJob(10, 9.4)).toBe(0.6);
    expect(() => fireGramsOfJob(10, 10.2)).toThrow();
  });

  it('ürün kartı has gramını milyem ile üretir', () => {
    const purity = normalizePurity(916);
    expect(Math.round(purity * 1000)).toBe(916);
    expect(fineGramsOf(12.4, purity)).toBe(11.3584);
  });
});
