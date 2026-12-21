import { describe, expect, it } from 'vitest';
import { computeFifoProfit } from '../src/modules/reports/fifo-profit';

describe('FIFO gerçekleşen kâr', () => {
  it('eski alış lotunu önce tüketir', () => {
    const rows = computeFifoProfit([
      {
        currencyCode: 'USD',
        kind: 'IN',
        qty: 100,
        iqdAmount: 160000,
        at: new Date('2026-12-01'),
        ref: 'B1',
      },
      {
        currencyCode: 'USD',
        kind: 'IN',
        qty: 100,
        iqdAmount: 170000,
        at: new Date('2026-12-02'),
        ref: 'B2',
      },
      {
        currencyCode: 'USD',
        kind: 'OUT',
        qty: 100,
        iqdAmount: 168000,
        at: new Date('2026-12-03'),
        ref: 'S1',
      },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0].costOfSold).toBe(160000);
    expect(rows[0].realizedProfit).toBe(8000);
    expect(rows[0].remainingQty).toBe(100);
    expect(rows[0].remainingCost).toBe(170000);
  });
});
