import { PrismaClient } from '@prisma/client';
import { assertCashAccountCanPay } from '../modules/cash/cash-balance.guard';
import { assertDrawerCanPay } from '../modules/cash/drawer-ops.guard';

type CashWrite = {
  branchId?: string;
  cashAccountId?: string;
  cashDrawerId?: string | null;
  currencyCode?: string;
  debit?: unknown;
  credit?: unknown;
};

function netOutflow(row: CashWrite): number {
  return Number(row.credit ?? 0) - Number(row.debit ?? 0);
}

/**
 * CashTransaction yazımında son güvenlik ağı:
 * alacak (çıkış) bakiyeyi eksiye düşürecekse kayıt yazılmaz.
 * İptal / ters kayıtlar da aynı kurala tabidir.
 */
export function registerCashSufficiencyMiddleware(prisma: PrismaClient): void {
  prisma.$use(async (params, next) => {
    if (params.model !== 'CashTransaction') return next(params);

    if (params.action === 'create') {
      const data = (params.args?.data ?? {}) as CashWrite;
      const outflow = netOutflow(data);
      if (outflow > 0 && data.cashAccountId && data.currencyCode) {
        await assertCashAccountCanPay(prisma, {
          cashAccountId: data.cashAccountId,
          currencyCode: data.currencyCode,
          amount: outflow,
        });
      }
      if (outflow > 0 && data.branchId && data.cashDrawerId && data.currencyCode) {
        await assertDrawerCanPay(prisma as never, {
          branchId: data.branchId,
          drawerId: data.cashDrawerId,
          currencyCode: data.currencyCode,
          amount: outflow,
        });
      }
      return next(params);
    }

    if (params.action === 'createMany') {
      const raw = params.args?.data;
      const rows: CashWrite[] = Array.isArray(raw) ? raw : raw ? [raw] : [];
      const pending = new Map<string, number>();
      const pendingDrawer = new Map<string, number>();
      for (const row of rows) {
        if (row.cashAccountId && row.currencyCode) {
          const key = `${row.cashAccountId}:${row.currencyCode}`;
          const nextPending = (pending.get(key) ?? 0) + netOutflow(row);
          pending.set(key, nextPending);
          if (nextPending > 0) {
            await assertCashAccountCanPay(prisma, {
              cashAccountId: row.cashAccountId,
              currencyCode: row.currencyCode,
              amount: nextPending,
            });
          }
        }
        if (row.branchId && row.cashDrawerId && row.currencyCode) {
          const drawerKey = `${row.branchId}:${row.cashDrawerId}:${row.currencyCode}`;
          const nextDrawer = (pendingDrawer.get(drawerKey) ?? 0) + netOutflow(row);
          pendingDrawer.set(drawerKey, nextDrawer);
          if (nextDrawer > 0) {
            await assertDrawerCanPay(prisma as never, {
              branchId: row.branchId,
              drawerId: row.cashDrawerId,
              currencyCode: row.currencyCode,
              amount: nextDrawer,
            });
          }
        }
      }
      return next(params);
    }

    return next(params);
  });
}
