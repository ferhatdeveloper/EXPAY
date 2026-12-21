import { BadRequestException } from '@nestjs/common';

const EPS = 0.00005;

export type CashLedgerClient = {
  cashTransaction: {
    aggregate: (args: any) => Promise<any>;
  };
  cashAccount: {
    findFirst: (args: any) => Promise<any>;
  };
};

export function cashBalanceFromSums(debit: unknown, credit: unknown): number {
  return Number(debit ?? 0) - Number(credit ?? 0);
}

export function formatCashGuardAmount(amount: number, currencyCode: string): string {
  if (currencyCode === 'IQD') return String(Math.round(amount));
  if (currencyCode === 'TRY') return String(Number(Number(amount).toFixed(2)));
  return String(Number(Number(amount).toFixed(4)));
}

/** Kasa çıkışı bakiyeyi eksiye düşürecekse operatöre gösterilecek mesaj. */
export function cashShortfallMessage(
  currencyCode: string,
  needed: number,
  available: number,
): string {
  if (currencyCode === 'XAU' || currencyCode === 'XAG') {
    return `${currencyCode} stok yetersiz. Gerekli ${formatCashGuardAmount(needed, currencyCode)} g, mevcut ${formatCashGuardAmount(Math.max(available, 0), currencyCode)} g. Maden stoğu eksiye düşemez.`;
  }
  return `${currencyCode} kasa yetersiz. Gerekli ${formatCashGuardAmount(needed, currencyCode)}, mevcut ${formatCashGuardAmount(Math.max(available, 0), currencyCode)}. Kasada yeterli para yok; bakiye eksiye düşemez.`;
}

export async function getCashAccountBalance(
  tx: Pick<CashLedgerClient, 'cashTransaction'>,
  cashAccountId: string,
  currencyCode: string,
): Promise<number> {
  const rows = await tx.cashTransaction.aggregate({
    where: { cashAccountId, currencyCode, deletedAt: null },
    _sum: { debit: true, credit: true },
  });
  return cashBalanceFromSums(rows._sum.debit, rows._sum.credit);
}

export async function getBranchCurrencyCashBalance(
  tx: CashLedgerClient,
  branchId: string,
  currencyCode: string,
): Promise<number> {
  const account = await tx.cashAccount.findFirst({
    where: { branchId, currencyCode, deletedAt: null },
    select: { id: true },
  });
  if (!account) return 0;
  return getCashAccountBalance(tx, account.id, currencyCode);
}

/**
 * Çıkış tutarı, ilgili kasa hesabı + döviz bakiyesinden büyükse işlemi reddeder.
 * Bakiye 0 ise 0 kalır; eksiye inilmez.
 */
export async function assertCashAccountCanPay(
  tx: Pick<CashLedgerClient, 'cashTransaction'>,
  input: { cashAccountId: string; currencyCode: string; amount: number },
): Promise<number> {
  const needed = Number(input.amount);
  if (!(needed > 0)) return getCashAccountBalance(tx, input.cashAccountId, input.currencyCode);
  const available = await getCashAccountBalance(tx, input.cashAccountId, input.currencyCode);
  if (needed - available > EPS) {
    throw new BadRequestException(
      cashShortfallMessage(input.currencyCode, needed, available),
    );
  }
  return available;
}

export async function assertBranchCurrencyCanPay(
  tx: CashLedgerClient,
  input: { branchId: string; currencyCode: string; amount: number },
): Promise<number> {
  const needed = Number(input.amount);
  const available = await getBranchCurrencyCashBalance(tx, input.branchId, input.currencyCode);
  if (needed > 0 && needed - available > EPS) {
    throw new BadRequestException(
      cashShortfallMessage(input.currencyCode, needed, available),
    );
  }
  return available;
}
