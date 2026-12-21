import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthUser } from '@doviz/shared';
import { assertCashAccountCanPay } from '../cash/cash-balance.guard';
import {
  assertBusinessDayOpen,
  assertDrawerCanPay,
  requireOpenCurrencyDrawer,
} from '../cash/drawer-ops.guard';
import { ComplianceService } from '../compliance/compliance.service';

@Injectable()
export class IncomingRemittanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly compliance: ComplianceService,
  ) {}

  async listCorrespondents(branchId: string) {
    const rows = await this.prisma.correspondent.findMany({
      where: { branchId, deletedAt: null },
      orderBy: { code: 'asc' },
      include: { movements: { where: { deletedAt: null } } },
    });
    return rows.map((row) => {
      const balances: Record<string, number> = {};
      for (const m of row.movements) {
        balances[m.currencyCode] = Number(
          ((balances[m.currencyCode] ?? 0) + Number(m.debit) - Number(m.credit)).toFixed(4),
        );
      }
      const { movements: _m, ...rest } = row;
      return { ...rest, balances };
    });
  }

  async createCorrespondent(input: { branchId: string; code: string; name: string; phone?: string; notes?: string }) {
    const code = input.code?.trim().toUpperCase();
    const name = input.name?.trim();
    if (!code || !name) throw new BadRequestException('Muhabir kodu ve adı zorunludur');
    await this.compliance.assertNamesClear([name]);
    return this.prisma.correspondent.create({
      data: {
        branchId: input.branchId,
        code,
        name,
        phone: input.phone?.trim() || null,
        notes: input.notes?.trim() || null,
      },
    });
  }

  list(branchId: string, status?: string) {
    return this.prisma.incomingRemittance.findMany({
      where: { branchId, deletedAt: null, ...(status ? { status } : {}) },
      include: { correspondent: { select: { code: true, name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }

  async receive(
    input: {
      branchId: string;
      correspondentId: string;
      currencyCode: string;
      amount: number;
      beneficiaryName: string;
      beneficiaryPhone?: string;
      senderName?: string;
      idType?: string;
      idNumber?: string;
      notes?: string;
    },
    user: AuthUser,
  ) {
    if (!(Number(input.amount) > 0)) throw new BadRequestException('Tutar sıfırdan büyük olmalıdır');
    const correspondent = await this.prisma.correspondent.findFirst({
      where: { id: input.correspondentId, branchId: input.branchId, deletedAt: null, active: true },
    });
    if (!correspondent) throw new NotFoundException('Muhabir bulunamadı');

    const iqdAmount = await this.toIqd(input.branchId, input.currencyCode, Number(input.amount));
    await this.compliance.assertPartyAllowed({
      names: [input.beneficiaryName, input.senderName, correspondent.name],
      iqdAmount,
      idType: input.idType,
      idNumber: input.idNumber,
    });

    const count = await this.prisma.incomingRemittance.count({ where: { branchId: input.branchId } });
    const remittanceNo = `G-${String(count + 1).padStart(5, '0')}`;
    const pickupCode = randomBytes(3).toString('hex').toUpperCase();

    return this.prisma.$transaction(async (tx) => {
      const row = await tx.incomingRemittance.create({
        data: {
          branchId: input.branchId,
          userId: user.id,
          correspondentId: correspondent.id,
          remittanceNo,
          currencyCode: input.currencyCode,
          amount: input.amount,
          beneficiaryName: input.beneficiaryName.trim(),
          beneficiaryPhone: input.beneficiaryPhone?.trim() || null,
          senderName: input.senderName?.trim() || null,
          idType: input.idType,
          idNumber: input.idNumber,
          pickupCode,
          notes: input.notes?.trim() || null,
          status: 'RECEIVED',
        },
      });
      await tx.correspondentMovement.create({
        data: {
          correspondentId: correspondent.id,
          branchId: input.branchId,
          currencyCode: input.currencyCode,
          debit: input.amount,
          credit: 0,
          refType: 'INCOMING_REMITTANCE',
          refId: row.id,
          description: `Gelen havale ${remittanceNo} — muhabir borcu`,
        },
      });
      return row;
    });
  }

  async payout(id: string, pickupCode: string, user: AuthUser, idType?: string, idNumber?: string) {
    const row = await this.prisma.incomingRemittance.findFirst({
      where: { id, deletedAt: null },
    });
    if (!row) throw new NotFoundException('Gelen havale bulunamadı');
    if (row.status !== 'RECEIVED') {
      throw new BadRequestException(`Havale ödenemez (durum: ${row.status})`);
    }
    if (pickupCode && row.pickupCode !== pickupCode.trim().toUpperCase()) {
      throw new BadRequestException('Teslim kodu eşleşmiyor');
    }

    const iqdAmount = await this.toIqd(row.branchId, row.currencyCode, Number(row.amount));
    await this.compliance.assertPartyAllowed({
      names: [row.beneficiaryName, row.senderName],
      iqdAmount,
      idType: idType ?? row.idType,
      idNumber: idNumber ?? row.idNumber,
    });

    return this.prisma.$transaction(async (tx) => {
      await assertBusinessDayOpen(tx, row.branchId);
      const drawer = await requireOpenCurrencyDrawer(tx, row.branchId, row.currencyCode);
      const account = await tx.cashAccount.findFirst({
        where: { branchId: row.branchId, currencyCode: row.currencyCode, deletedAt: null },
      });
      if (!account) throw new BadRequestException(`${row.currencyCode} kasası tanımlı değil`);

      await assertCashAccountCanPay(tx, {
        cashAccountId: account.id,
        currencyCode: row.currencyCode,
        amount: Number(row.amount),
      });
      await assertDrawerCanPay(tx as never, {
        branchId: row.branchId,
        drawerId: drawer.id,
        currencyCode: row.currencyCode,
        amount: Number(row.amount),
      });

      await tx.cashTransaction.create({
        data: {
          branchId: row.branchId,
          cashAccountId: account.id,
          cashDrawerId: drawer.id,
          currencyCode: row.currencyCode,
          debit: 0,
          credit: Number(row.amount),
          description: `Gelen havale ödeme ${row.remittanceNo}`,
          refType: 'INCOMING_REMITTANCE',
          refId: row.id,
        },
      });
      await tx.correspondentMovement.create({
        data: {
          correspondentId: row.correspondentId,
          branchId: row.branchId,
          currencyCode: row.currencyCode,
          debit: 0,
          credit: Number(row.amount),
          refType: 'INCOMING_REMITTANCE_PAYOUT',
          refId: row.id,
          description: `Gelen havale ödendi ${row.remittanceNo}`,
        },
      });
      return tx.incomingRemittance.update({
        where: { id: row.id },
        data: {
          status: 'PAID',
          paidAt: new Date(),
          idType: idType ?? row.idType,
          idNumber: idNumber ?? row.idNumber,
        },
      });
    });
  }

  async cancel(id: string, reason: string) {
    const row = await this.prisma.incomingRemittance.findFirst({ where: { id, deletedAt: null } });
    if (!row) throw new NotFoundException('Gelen havale bulunamadı');
    if (row.status === 'PAID') throw new BadRequestException('Ödenmiş havale iptal edilemez');
    if (row.status === 'CANCELLED') return row;
    return this.prisma.$transaction(async (tx) => {
      await tx.correspondentMovement.create({
        data: {
          correspondentId: row.correspondentId,
          branchId: row.branchId,
          currencyCode: row.currencyCode,
          debit: 0,
          credit: Number(row.amount),
          refType: 'INCOMING_REMITTANCE_CANCEL',
          refId: row.id,
          description: `Gelen havale iptal: ${reason || row.remittanceNo}`,
        },
      });
      return tx.incomingRemittance.update({
        where: { id },
        data: { status: 'CANCELLED', cancelledAt: new Date() },
      });
    });
  }

  private async toIqd(branchId: string, currencyCode: string, amount: number) {
    if (currencyCode === 'IQD') return amount;
    const rate = await this.prisma.exchangeRate.findFirst({
      where: { branchId, currencyCode, rateType: 'FREE', deletedAt: null },
      orderBy: { effectiveAt: 'desc' },
    });
    if (!rate) throw new BadRequestException(`${currencyCode} için aktif kur yok`);
    return +(amount * Number(rate.buyRate)).toFixed(4);
  }
}
