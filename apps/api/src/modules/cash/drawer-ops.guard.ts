import { BadRequestException } from '@nestjs/common';
import { getTimezone } from '../../common/utils/date.util';

const EPS = 0.00005;

export type DrawerOpsClient = {
  branch: {
    findUnique: (args: any) => Promise<any>;
  };
  dayEnd: {
    findFirst: (args: any) => Promise<any>;
  };
  cashDrawer: {
    findFirst: (args: any) => Promise<any>;
    findMany: (args: any) => Promise<any>;
  };
  cashTransaction: {
    findMany: (args: any) => Promise<any>;
  };
  vezneReceipt: {
    findMany: (args: any) => Promise<any>;
  };
  vezneTransfer: {
    findMany: (args: any) => Promise<any>;
  };
};

export function drawerCurrencyFromCode(code: string | null | undefined): string {
  if (!code) return '';
  const idx = code.lastIndexOf('-');
  return idx >= 0 ? code.slice(idx + 1) : '';
}

export function drawerClosedMessage(drawer: { code?: string; name?: string }): string {
  const label = drawer.name || drawer.code || 'Çekmece';
  return `${label} kapalı. Kapalı çekmecede fiş veya kasa işlemi yapılamaz. Önce çekmeceyi açın.`;
}

export function dayClosedMessage(): string {
  return 'Gün sonu kapatıldı. Bu iş gününde yeni fiş veya kasa işlemi yapılamaz.';
}

export function toBusinessDate(
  branch: { country?: string | null; timezone?: string | null } | null | undefined,
  at: Date = new Date(),
): Date {
  const tz = branch?.timezone || getTimezone(branch?.country);
  const ymd = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(at);
  return new Date(`${ymd}T00:00:00.000Z`);
}

export function parseBusinessDate(ymd: string): Date {
  return new Date(`${ymd.slice(0, 10)}T00:00:00.000Z`);
}

export async function assertBusinessDayOpen(
  tx: Pick<DrawerOpsClient, 'branch' | 'dayEnd'>,
  branchId: string,
  at: Date = new Date(),
): Promise<void> {
  const branch = await tx.branch.findUnique({
    where: { id: branchId },
    select: { country: true, timezone: true },
  });
  const businessDate = toBusinessDate(branch, at);
  const dayEnd = await tx.dayEnd.findFirst({
    where: { branchId, businessDate, status: 'CLOSED' },
    select: { id: true },
  });
  if (dayEnd) {
    throw new BadRequestException(dayClosedMessage());
  }
}

export function assertDrawerOpen(drawer: { status?: string; code?: string; name?: string } | null): void {
  if (!drawer) {
    throw new BadRequestException('Çekmece bulunamadı');
  }
  if (drawer.status !== 'OPEN') {
    throw new BadRequestException(drawerClosedMessage(drawer));
  }
}

export async function requireOpenDrawer(
  tx: Pick<DrawerOpsClient, 'cashDrawer'>,
  drawerId: string,
  branchId: string,
) {
  const drawer = await tx.cashDrawer.findFirst({
    where: { id: drawerId, branchId, deletedAt: null },
  });
  if (!drawer) throw new BadRequestException('Çekmece bu şubeye ait değil');
  assertDrawerOpen(drawer);
  return drawer;
}

export async function findCurrencyDrawer(
  tx: Pick<DrawerOpsClient, 'cashDrawer'>,
  branchId: string,
  currencyCode: string,
  preferOpen = true,
) {
  const drawers = await tx.cashDrawer.findMany({
    where: { branchId, deletedAt: null },
    orderBy: { code: 'asc' },
  });
  const matching = drawers.filter((d: { code: string }) => drawerCurrencyFromCode(d.code) === currencyCode);
  if (preferOpen) {
    const open = matching.find((d: { status: string }) => d.status === 'OPEN');
    if (open) return open;
  }
  return matching[0] ?? null;
}

export async function requireOpenCurrencyDrawer(
  tx: DrawerOpsClient,
  branchId: string,
  currencyCode: string,
) {
  const drawer = await findCurrencyDrawer(tx, branchId, currencyCode, true);
  if (!drawer) {
    throw new BadRequestException(`${currencyCode} çekmecesi tanımlı değil`);
  }
  assertDrawerOpen(drawer);
  return drawer;
}

type LedgerTx = {
  id?: string;
  cashDrawerId?: string | null;
  currencyCode: string;
  debit: unknown;
  credit: unknown;
  refType?: string | null;
  refId?: string | null;
};

/**
 * Çekmece bakiyesi: çekmeceye işlenmiş kasa hareketleri.
 * Eski (çekmece etiketsiz) satırlar, şubede o döviz için tek çekmece varsa
 * o çekmeceye yazılır; aksi halde fiş/transfer bağı ile dağıtılır.
 */
export async function computeDrawerBalances(
  tx: DrawerOpsClient,
  branchId: string,
): Promise<Map<string, Record<string, number>>> {
  const drawers = await tx.cashDrawer.findMany({
    where: { branchId, deletedAt: null },
    orderBy: { code: 'asc' },
  });
  const balances = new Map<string, Record<string, number>>();
  for (const drawer of drawers) balances.set(drawer.id, {});

  const drawersByCurrency = new Map<string, string[]>();
  for (const drawer of drawers) {
    const ccy = drawerCurrencyFromCode(drawer.code);
    if (!ccy) continue;
    const list = drawersByCurrency.get(ccy) ?? [];
    list.push(drawer.id);
    drawersByCurrency.set(ccy, list);
  }

  const txs: LedgerTx[] = await tx.cashTransaction.findMany({
    where: { branchId, deletedAt: null },
    select: {
      id: true,
      cashDrawerId: true,
      currencyCode: true,
      debit: true,
      credit: true,
      refType: true,
      refId: true,
    },
  });

  const receiptIds = [
    ...new Set(
      txs
        .filter((row) => row.refId && String(row.refType ?? '').startsWith('VEZNE'))
        .map((row) => row.refId as string),
    ),
  ];
  const receipts = receiptIds.length
    ? await tx.vezneReceipt.findMany({
        where: { id: { in: receiptIds } },
        select: { id: true, cashDrawerId: true, currencyCode: true },
      })
    : [];
  const receiptById = new Map<string, { id: string; cashDrawerId: string }>(
    receipts.map((r: { id: string; cashDrawerId: string }) => [r.id, r]),
  );

  const transferIds = [
    ...new Set(
      txs
        .filter((row) => row.refId && String(row.refType ?? '').includes('TRANSFER'))
        .map((row) => row.refId as string),
    ),
  ];
  const transfers = transferIds.length
    ? await tx.vezneTransfer.findMany({
        where: { id: { in: transferIds } },
        select: { id: true, fromDrawerId: true, toDrawerId: true },
      })
    : [];
  const transferById = new Map<string, { id: string; fromDrawerId: string; toDrawerId: string | null }>(
    transfers.map((t: { id: string; fromDrawerId: string; toDrawerId: string | null }) => [t.id, t]),
  );

  const iqdDrawerId = (drawersByCurrency.get('IQD') ?? [])[0];

  const drawerById = new Map<string, { id: string; code: string }>(
    drawers.map((d: { id: string; code: string }) => [d.id, d]),
  );

  const add = (drawerId: string | undefined, currencyCode: string, amount: number) => {
    if (!drawerId || !balances.has(drawerId)) return;
    const row = balances.get(drawerId)!;
    row[currencyCode] = Number(((row[currencyCode] ?? 0) + amount).toFixed(4));
  };

  const uniqueCurrencyDrawer = (currencyCode: string): string | undefined => {
    const unique = drawersByCurrency.get(currencyCode) ?? [];
    return unique.length === 1 ? unique[0] : undefined;
  };

  /** Fiş nakitı döviz çekmecesine aittir; transfer ile taşınan döviz çekmecede kalır. */
  const receiptHomeDrawer = (
    labeledDrawerId: string | null | undefined,
    currencyCode: string,
    refType: string | null | undefined,
  ): string | undefined => {
    const isReceiptCash =
      String(refType ?? '').startsWith('VEZNE') && !String(refType ?? '').includes('TRANSFER');
    const home = uniqueCurrencyDrawer(currencyCode);
    if (isReceiptCash && home) {
      if (!labeledDrawerId) return home;
      const labeled = drawerById.get(labeledDrawerId);
      const labeledCcy = drawerCurrencyFromCode(labeled?.code);
      if (labeledCcy && labeledCcy !== currencyCode) return home;
    }
    return labeledDrawerId ?? home;
  };

  for (const row of txs) {
    const amount = Number(row.debit ?? 0) - Number(row.credit ?? 0);
    if (row.cashDrawerId) {
      add(receiptHomeDrawer(row.cashDrawerId, row.currencyCode, row.refType), row.currencyCode, amount);
      continue;
    }

    const receipt = row.refId ? receiptById.get(row.refId) : undefined;
    if (receipt) {
      if (row.currencyCode === 'IQD' && iqdDrawerId) {
        add(iqdDrawerId, 'IQD', amount);
      } else {
        add(
          receiptHomeDrawer(receipt.cashDrawerId, row.currencyCode, row.refType),
          row.currencyCode,
          amount,
        );
      }
      continue;
    }

    const transfer = row.refId ? transferById.get(row.refId) : undefined;
    if (transfer) {
      const target = amount >= 0 ? transfer.toDrawerId ?? transfer.fromDrawerId : transfer.fromDrawerId;
      add(target ?? undefined, row.currencyCode, amount);
      continue;
    }

    if (String(row.refType ?? '') === 'BULK_TRANSFER') {
      continue;
    }

    const unique = uniqueCurrencyDrawer(row.currencyCode);
    if (unique) add(unique, row.currencyCode, amount);
  }

  return balances;
}

export async function getDrawerCurrencyBalance(
  tx: DrawerOpsClient,
  branchId: string,
  drawerId: string,
  currencyCode: string,
): Promise<number> {
  const all = await computeDrawerBalances(tx, branchId);
  return Number(all.get(drawerId)?.[currencyCode] ?? 0);
}

export async function assertDrawerCanPay(
  tx: DrawerOpsClient,
  input: { branchId: string; drawerId: string; currencyCode: string; amount: number },
): Promise<number> {
  const needed = Number(input.amount);
  const available = await getDrawerCurrencyBalance(
    tx,
    input.branchId,
    input.drawerId,
    input.currencyCode,
  );
  if (needed > 0 && needed - available > EPS) {
    const unit = input.currencyCode === 'XAU' || input.currencyCode === 'XAG' ? ' g' : '';
    throw new BadRequestException(
      `${input.currencyCode} çekmece bakiyesi yetersiz. Gerekli ${needed}${unit}, mevcut ${Math.max(available, 0)}${unit}.`,
    );
  }
  return available;
}
