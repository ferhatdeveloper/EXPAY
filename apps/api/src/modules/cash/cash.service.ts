import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateCashAccountInput, CreateCashMovementInput } from '@doviz/shared';
import { AuthUser } from "@doviz/shared";
import { assertCashAccountCanPay } from './cash-balance.guard';
import {
  assertBusinessDayOpen,
  assertDrawerCanPay,
  requireOpenCurrencyDrawer,
} from './drawer-ops.guard';

@Injectable()
export class CashService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // ===== Accounts =====
  listAccounts(branchId?: string) {
    return this.prisma.cashAccount.findMany({
      where: { deletedAt: null, ...(branchId ? { branchId } : {}) },
      orderBy: [{ branchId: 'asc' }, { code: 'asc' }],
    });
  }

  async getAccount(id: string) {
    const a = await this.prisma.cashAccount.findFirst({ where: { id, deletedAt: null } });
    if (!a) throw new NotFoundException('Account not found');
    return a;
  }

  createAccount(input: CreateCashAccountInput) {
    return this.prisma.cashAccount.create({ data: input as any });
  }

  async updateAccount(id: string, input: Partial<CreateCashAccountInput>) {
    await this.getAccount(id);
    return this.prisma.cashAccount.update({ where: { id }, data: input as any });
  }

  async softDeleteAccount(id: string, reason?: string) {
    await this.getAccount(id);
    // R-12: reason'ı audit context'e set et
    if (reason) {
      this.audit.setReason(reason);
    }
    return this.prisma.cashAccount.update({ where: { id }, data: { deletedAt: new Date(), active: false } });
  }

  // ===== Movements =====
  async createMovement(input: CreateCashMovementInput, user: AuthUser) {
    const account = await this.getAccount(input.cashAccountId);
    if (account.branchId !== input.branchId) {
      throw new BadRequestException('Kasa hesabı bu şubeye ait değil');
    }
    if (!account.active) {
      throw new BadRequestException('Pasif kasa hesabına hareket yazılamaz');
    }
    if (account.currencyCode !== input.currencyCode) {
      throw new BadRequestException('Para birimi kasa hesabı ile aynı olmalıdır');
    }

    const currency = await this.prisma.currency.findUnique({ where: { code: input.currencyCode } });
    const digits = currency?.decimalDigits ?? (input.currencyCode === 'IQD' ? 0 : 2);
    const factor = 10 ** digits;
    const amount = Math.round(Number(input.amount) * factor) / factor;
    if (!(amount > 0)) {
      throw new BadRequestException('Tutar sıfırdan büyük olmalıdır');
    }

    return this.prisma.$transaction(async (tx) => {
      await assertBusinessDayOpen(tx, input.branchId);
      const drawer = await requireOpenCurrencyDrawer(tx, input.branchId, input.currencyCode);
      if (input.direction === 'OUT') {
        await assertCashAccountCanPay(tx, {
          cashAccountId: account.id,
          currencyCode: input.currencyCode,
          amount,
        });
        await assertDrawerCanPay(tx as never, {
          branchId: input.branchId,
          drawerId: drawer.id,
          currencyCode: input.currencyCode,
          amount,
        });
      }

      const movement = await tx.cashMovement.create({
        data: {
          branchId: input.branchId,
          cashAccountId: input.cashAccountId,
          userId: user.id,
          currencyCode: input.currencyCode,
          direction: input.direction,
          amount,
          description: input.description,
        },
      });

      const label = input.direction === 'IN' ? 'Kasa para girişi' : 'Kasa para çıkışı';
      await tx.cashTransaction.create({
        data: {
          branchId: input.branchId,
          cashAccountId: input.cashAccountId,
          cashDrawerId: drawer.id,
          currencyCode: input.currencyCode,
          debit: input.direction === 'IN' ? amount : 0,
          credit: input.direction === 'OUT' ? amount : 0,
          description: input.description?.trim()
            ? `${label}: ${input.description.trim()}`
            : label,
          refType: 'MOVEMENT',
          refId: movement.id,
        },
      });

      if (input.currencyCode === 'IQD') {
        await this.postCapitalVoucher(tx, {
          branchId: input.branchId,
          userId: user.id,
          movementId: movement.id,
          direction: input.direction,
          amount,
          description: input.description,
        });
      }

      return movement;
    });
  }

  async correctMovement(id: string, reason: string, user: AuthUser) {
    const m = await this.prisma.cashMovement.findFirst({ where: { id, deletedAt: null } });
    if (!m) throw new NotFoundException('Movement not found');
    if (!reason || reason.trim().length < 3) {
      throw new BadRequestException('Düzeltme sebebi zorunludur');
    }

    return this.prisma.$transaction(async (tx) => {
      await assertBusinessDayOpen(tx, m.branchId);
      const drawer = await requireOpenCurrencyDrawer(tx, m.branchId, m.currencyCode);
      // Giriş düzeltmesi kasadan çıkış üretir; para harcandıysa bakiye eksiye düşemez.
      if (m.direction === 'IN') {
        await assertCashAccountCanPay(tx, {
          cashAccountId: m.cashAccountId,
          currencyCode: m.currencyCode,
          amount: Number(m.amount),
        });
        await assertDrawerCanPay(tx as never, {
          branchId: m.branchId,
          drawerId: drawer.id,
          currencyCode: m.currencyCode,
          amount: Number(m.amount),
        });
      }
      await tx.cashMovement.update({
        where: { id },
        data: { deletedAt: new Date(), description: `${m.description ?? ''} | Duzeltme: ${reason}` },
      });
      await tx.cashTransaction.create({
        data: {
          branchId: m.branchId,
          cashAccountId: m.cashAccountId,
          cashDrawerId: drawer.id,
          currencyCode: m.currencyCode,
          debit: m.direction === 'OUT' ? Number(m.amount) : 0,
          credit: m.direction === 'IN' ? Number(m.amount) : 0,
          description: `Duzeltme: ${reason}`,
          refType: 'CORRECTION',
          refId: m.id,
        },
      });
      await tx.accountingVoucher.updateMany({
        where: {
          branchId: m.branchId,
          deletedAt: null,
          description: { contains: m.id },
        },
        data: { deletedAt: new Date() },
      });
      return { ok: true, userId: user.id };
    });
  }

  private async postCapitalVoucher(
    tx: {
      accountingAccount: PrismaService['accountingAccount'];
      accountingVoucher: PrismaService['accountingVoucher'];
    },
    input: {
      branchId: string;
      userId: string;
      movementId: string;
      direction: 'IN' | 'OUT';
      amount: number;
      description?: string;
    },
  ) {
    const cashAcc = await tx.accountingAccount.findUnique({ where: { code: '100' } });
    const capitalAcc = await tx.accountingAccount.findUnique({ where: { code: '500' } });
    if (!cashAcc || !capitalAcc) return;

    const today = new Date();
    const ymd = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`;
    const count = await tx.accountingVoucher.count({
      where: { branchId: input.branchId, createdAt: { gte: new Date(today.setHours(0, 0, 0, 0)) } },
    });
    const voucherNo = `V-${ymd}-${String(count + 1).padStart(5, '0')}`;
    const title = input.direction === 'IN' ? 'Kasa para girişi' : 'Kasa para çıkışı';
    const description = `${title} ${input.amount} IQD | hareket ${input.movementId}${
      input.description?.trim() ? ` | ${input.description.trim()}` : ''
    }`.slice(0, 255);

    await tx.accountingVoucher.create({
      data: {
        branchId: input.branchId,
        voucherNo,
        voucherType: 'NORMAL',
        voucherDate: new Date(),
        description,
        totalDebit: input.amount,
        totalCredit: input.amount,
        userId: input.userId,
        postedAt: new Date(),
        lines: {
          create:
            input.direction === 'IN'
              ? [
                  { accountId: cashAcc.id, currencyCode: 'IQD', debit: input.amount, credit: 0, description: title },
                  { accountId: capitalAcc.id, currencyCode: 'IQD', debit: 0, credit: input.amount, description: 'Sermaye girişi' },
                ]
              : [
                  { accountId: capitalAcc.id, currencyCode: 'IQD', debit: input.amount, credit: 0, description: 'Sermaye çıkışı' },
                  { accountId: cashAcc.id, currencyCode: 'IQD', debit: 0, credit: input.amount, description: title },
                ],
        },
      },
    });
  }

  // ===== Ledger & Balances =====
  async ledger(branchId: string, cashAccountId?: string, startDate?: Date, endDate?: Date) {
    return this.prisma.cashTransaction.findMany({
      where: {
        branchId,
        deletedAt: null,
        ...(cashAccountId ? { cashAccountId } : {}),
        ...(startDate || endDate
          ? {
              txnDate: {
                ...(startDate ? { gte: startDate } : {}),
                ...(endDate ? { lte: endDate } : {}),
              },
            }
          : {}),
      },
      include: { cashAccount: true, currency: true },
      orderBy: { txnDate: 'asc' },
    });
  }

  async balances(branchId: string, cashAccountId?: string) {
    const where = {
      branchId,
      deletedAt: null,
      ...(cashAccountId ? { cashAccountId } : {}),
    };
    const accounts = await this.prisma.cashAccount.findMany({ where: { ...where, deletedAt: null } });
    const out: Array<{ cashAccountId: string; accountName: string; balances: Array<{ currencyCode: string; balance: number }> }> = [];
    for (const acc of accounts) {
      const rows = await this.prisma.cashTransaction.groupBy({
        by: ['currencyCode'],
        where: { cashAccountId: acc.id, deletedAt: null },
        _sum: { debit: true, credit: true },
      });
      const balances = rows.map((r) => ({
        currencyCode: r.currencyCode,
        balance: Number(r._sum.debit ?? 0) - Number(r._sum.credit ?? 0),
      }));
      if (!balances.some((row) => row.currencyCode === acc.currencyCode)) {
        balances.push({ currencyCode: acc.currencyCode, balance: 0 });
      }
      out.push({
        cashAccountId: acc.id,
        accountName: `${acc.code} - ${acc.name}`,
        balances,
      });
    }
    return out;
  }

  async detail(branchId: string, cashAccountId: string, startDate?: Date, endDate?: Date) {
    return this.ledger(branchId, cashAccountId, startDate, endDate);
  }

  async listMovements(branchId: string, startDate?: Date, endDate?: Date) {
    const rows = await this.ledger(branchId, undefined, startDate, endDate);
    const movementIds = rows
      .filter((row) => row.refType === 'MOVEMENT' && row.refId)
      .map((row) => row.refId as string);
    const movements = movementIds.length
      ? await this.prisma.cashMovement.findMany({
          where: { id: { in: movementIds } },
          include: { user: { select: { id: true, fullName: true, username: true } } },
        })
      : [];
    const userByMovement = new Map(movements.map((movement) => [movement.id, movement.user]));

    return rows
      .map((row) => {
        const debit = Number(row.debit);
        const credit = Number(row.credit);
        const direction = debit > 0 ? 'IN' : 'OUT';
        return {
          id: row.id,
          movementId: row.refType === 'MOVEMENT' ? row.refId : null,
          cashAccount: row.cashAccount,
          currencyCode: row.currencyCode,
          direction,
          amount: debit > 0 ? debit : credit,
          description: row.description,
          movementDate: row.txnDate,
          refType: row.refType,
          refId: row.refId,
          user: row.refType === 'MOVEMENT' && row.refId ? userByMovement.get(row.refId) : undefined,
        };
      })
      .reverse();
  }
}