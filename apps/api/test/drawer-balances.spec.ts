import { describe, it, expect, vi } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import {
  assertDrawerCanPay,
  computeDrawerBalances,
} from '../src/modules/cash/drawer-ops.guard';

const drawers = [
  { id: 'd-eur', code: 'D-EUR', name: 'EUR', status: 'CLOSED', branchId: 'main' },
  { id: 'd-iqd', code: 'D-IQD', name: 'IQD', status: 'CLOSED', branchId: 'main' },
  { id: 'd-usd', code: 'D-USD', name: 'USD', status: 'CLOSED', branchId: 'main' },
];

function client(opts: {
  txs: Array<Record<string, unknown>>;
  receipts?: Array<Record<string, unknown>>;
}) {
  return {
    branch: { findUnique: vi.fn() },
    dayEnd: { findFirst: vi.fn() },
    cashDrawer: {
      findFirst: vi.fn(),
      findMany: vi.fn(async () => drawers),
    },
    cashTransaction: {
      findMany: vi.fn(async () => opts.txs),
    },
    vezneReceipt: {
      findMany: vi.fn(async () => opts.receipts ?? []),
    },
    vezneTransfer: {
      findMany: vi.fn(async () => []),
    },
  };
}

describe('Çekmece bakiyesi', () => {
  it('yanlış çekmeceye yazılmış USD fişini D-USD üzerinde toplar', async () => {
    const tx = client({
      txs: [
        {
          id: 't1',
          cashDrawerId: null,
          currencyCode: 'USD',
          debit: 500,
          credit: 0,
          refType: 'VEZNE_RECEIPT_FOREIGN',
          refId: 'r-buy',
        },
        {
          id: 't2',
          cashDrawerId: null,
          currencyCode: 'USD',
          debit: 0,
          credit: 10,
          refType: 'VEZNE_RECEIPT_FOREIGN',
          refId: 'r-sell',
        },
      ],
      receipts: [
        { id: 'r-buy', cashDrawerId: 'd-eur', currencyCode: 'USD' },
        { id: 'r-sell', cashDrawerId: 'd-usd', currencyCode: 'USD' },
      ],
    });

    const balances = await computeDrawerBalances(tx as never, 'main');
    expect(balances.get('d-usd')?.USD).toBe(490);
    expect(balances.get('d-eur')?.USD ?? 0).toBe(0);
    expect(balances.get('d-usd')?.USD ?? 0).toBeGreaterThanOrEqual(0);
  });

  it('çekmece bakiyesinden büyük çıkışı reddeder', async () => {
    const tx = client({
      txs: [
        {
          id: 't1',
          cashDrawerId: 'd-usd',
          currencyCode: 'USD',
          debit: 490,
          credit: 0,
          refType: 'MOVEMENT',
          refId: 'm1',
        },
      ],
    });

    await expect(
      assertDrawerCanPay(tx as never, {
        branchId: 'main',
        drawerId: 'd-usd',
        currencyCode: 'USD',
        amount: 491,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
