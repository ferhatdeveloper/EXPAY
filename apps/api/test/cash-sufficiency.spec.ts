import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import {
  assertBranchCurrencyCanPay,
  assertCashAccountCanPay,
  cashShortfallMessage,
} from '../src/modules/cash/cash-balance.guard';
import { CashService } from '../src/modules/cash/cash.service';
import { registerCashSufficiencyMiddleware } from '../src/prisma/cash-sufficiency.middleware';

function ledger(balance: number) {
  return {
    cashTransaction: {
      aggregate: vi.fn(async () => ({
        _sum: { debit: Math.max(balance, 0), credit: balance < 0 ? -balance : 0 },
      })),
    },
    cashAccount: {
      findFirst: vi.fn(async () => ({ id: 'acc-iqd' })),
    },
  };
}

describe('Kasa eksi bakiye koruması', () => {
  it('çıkış bakiyeden büyükse reddeder ve bakiye mesajı üretir', async () => {
    const tx = ledger(0);
    await expect(
      assertCashAccountCanPay(tx, {
        cashAccountId: 'acc-iqd',
        currencyCode: 'IQD',
        amount: 1000,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(cashShortfallMessage('IQD', 1000, 0)).toContain('eksiye düşemez');
  });

  it('mevcut bakiyeye eşit çıkışa izin verir', async () => {
    const tx = ledger(250);
    await expect(
      assertCashAccountCanPay(tx, {
        cashAccountId: 'acc-usd',
        currencyCode: 'USD',
        amount: 250,
      }),
    ).resolves.toBe(250);
  });

  it('şube döviz bakiyesi yoksa vezne çıkışını reddeder', async () => {
    const tx = ledger(0);
    tx.cashAccount.findFirst.mockResolvedValueOnce(null);
    await expect(
      assertBranchCurrencyCanPay(tx, {
        branchId: 'city-1',
        currencyCode: 'IQD',
        amount: 1,
      }),
    ).rejects.toThrow(/IQD kasa yetersiz/);
  });
});

describe('CashService kasa çıkışı', () => {
  const mockPrisma: any = {
    cashAccount: {
      findFirst: vi.fn(),
    },
    branch: {
      findUnique: vi.fn(async () => ({ country: 'IQ', timezone: 'Asia/Baghdad' })),
    },
    dayEnd: {
      findFirst: vi.fn(async () => null),
    },
    cashDrawer: {
      findMany: vi.fn(async () => [
        { id: 'd-iqd', code: 'D-IQD', name: 'IQD Vezne', status: 'OPEN', branchId: 'br-1' },
      ]),
    },
    vezneReceipt: {
      findMany: vi.fn(async () => []),
    },
    vezneTransfer: {
      findMany: vi.fn(async () => []),
    },
    currency: {
      findUnique: vi.fn(async () => ({ decimalDigits: 0 })),
    },
    cashMovement: {
      findFirst: vi.fn(),
      create: vi.fn(async ({ data }: any) => ({ id: 'mv-1', ...data })),
      update: vi.fn(async ({ data }: any) => data),
    },
    cashTransaction: {
      aggregate: vi.fn(async () => ({ _sum: { debit: 0, credit: 0 } })),
      findMany: vi.fn(async () => []),
      create: vi.fn(async ({ data }: any) => ({ id: 'ctx', ...data })),
    },
    accountingAccount: { findUnique: vi.fn(async () => null) },
    accountingVoucher: { count: vi.fn(async () => 0), create: vi.fn(), updateMany: vi.fn() },
  };
  mockPrisma.$transaction = vi.fn(async (fn: any) => fn(mockPrisma));

  const audit = { setReason: vi.fn() };
  let service: CashService;

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.cashAccount.findFirst.mockResolvedValue({
      id: 'acc-iqd',
      branchId: 'br-1',
      currencyCode: 'IQD',
      active: true,
      deletedAt: null,
    });
    mockPrisma.cashTransaction.aggregate.mockResolvedValue({
      _sum: { debit: 0, credit: 0 },
    });
    service = new CashService(mockPrisma, audit as never);
  });

  it('sıfır bakiyeli kasadan para çıkışını reddeder', async () => {
    await expect(
      service.createMovement(
        {
          branchId: 'br-1',
          cashAccountId: 'acc-iqd',
          currencyCode: 'IQD',
          direction: 'OUT',
          amount: 100,
        } as never,
        { id: 'u1' } as never,
      ),
    ).rejects.toThrow(/kasa yetersiz/);
    expect(mockPrisma.cashTransaction.create).not.toHaveBeenCalled();
  });

  it('giriş düzeltmesi para harcandıysa eksiye düşürmez', async () => {
    mockPrisma.cashMovement.findFirst.mockResolvedValue({
      id: 'mv-in',
      branchId: 'br-1',
      cashAccountId: 'acc-iqd',
      currencyCode: 'IQD',
      direction: 'IN',
      amount: 500,
      description: 'giriş',
      deletedAt: null,
    });
    mockPrisma.cashTransaction.aggregate.mockResolvedValue({
      _sum: { debit: 100, credit: 0 },
    });

    await expect(
      service.correctMovement('mv-in', 'yanlış giriş', { id: 'u1' } as never),
    ).rejects.toThrow(/kasa yetersiz/);
    expect(mockPrisma.cashTransaction.create).not.toHaveBeenCalled();
  });
});

describe('CashTransaction middleware', () => {
  it('create çıkışında yetersiz bakiyeyi yazmadan keser', async () => {
    const handlers: Array<(params: any, next: any) => Promise<unknown>> = [];
    const prisma: any = {
      $use: (fn: any) => handlers.push(fn),
      cashTransaction: {
        aggregate: vi.fn(async () => ({ _sum: { debit: 10, credit: 0 } })),
      },
    };
    registerCashSufficiencyMiddleware(prisma);
    const next = vi.fn(async () => ({ id: 'written' }));

    await expect(
      handlers[0](
        {
          model: 'CashTransaction',
          action: 'create',
          args: {
            data: {
              cashAccountId: 'acc-iqd',
              currencyCode: 'IQD',
              debit: 0,
              credit: 50,
            },
          },
        },
        next,
      ),
    ).rejects.toThrow(/kasa yetersiz/);
    expect(next).not.toHaveBeenCalled();
  });

  it('giriş kaydını bakiyeden bağımsız yazar', async () => {
    const handlers: Array<(params: any, next: any) => Promise<unknown>> = [];
    const prisma: any = {
      $use: (fn: any) => handlers.push(fn),
      cashTransaction: {
        aggregate: vi.fn(async () => ({ _sum: { debit: 0, credit: 0 } })),
      },
    };
    registerCashSufficiencyMiddleware(prisma);
    const next = vi.fn(async () => ({ id: 'written' }));
    await handlers[0](
      {
        model: 'CashTransaction',
        action: 'create',
        args: {
          data: {
            cashAccountId: 'acc-iqd',
            currencyCode: 'IQD',
            debit: 50,
            credit: 0,
          },
        },
      },
      next,
    );
    expect(next).toHaveBeenCalled();
  });
});
