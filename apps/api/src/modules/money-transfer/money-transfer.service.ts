import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '@doviz/shared';
import type {
  MoneyTransferCreateInput,
  MoneyTransferPayoutInput,
  MoneyTransferCancelInput,
  MoneyTransferFeeRuleInput,
  MoneyTransferCalculateFeeInput,
} from './money-transfer.schema';
import {
  startOfDayInBranch,
  endOfDayInBranch,
  formatYmd,
} from '../../common/utils/date.util';
import { assertCashAccountCanPay } from '../cash/cash-balance.guard';
import {
  assertBusinessDayOpen,
  assertDrawerCanPay,
  requireOpenCurrencyDrawer,
} from '../cash/drawer-ops.guard';
import { ComplianceService } from '../compliance/compliance.service';

const PIVOT_IQD = 'IQD';

/**
 * EXPAY Exchange — Para Transferi (Money Transfer) modülü.
 *
 * Akış:
 *  1) `create()` -> DRAFT (henüz kasa/cari hareketi yok)
 *  2) `post()`   -> POSTED. Kasa -amount, CustomerMovement -amount (sender), Voucher
 *  3) `payout()` -> PAID_OUT (sadece CASH_PICKUP için). pick-up kodu ile.
 *  4) `cancel()` -> CANCELLED. POSTED ise ters kayıtlar (kasa + cari + muhasebe).
 *
 * Pivot para: IQD (Irak pazarı — TRY kaldırıldı, tüm muhasebe IQD cinsinden yazılır).
 * payoutCurrency her zaman IQD'dir; appliedRate müşterinin verdiği dövizin IQD değeridir.
 */
@Injectable()
export class MoneyTransferService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly compliance: ComplianceService,
  ) {}

  // ============================================================
  //  Helpers
  // ============================================================

  private async getBranchContext(branchId: string) {
    const branch = await this.prisma.branch.findUnique({
      where: { id: branchId },
      select: { id: true, code: true, country: true, timezone: true },
    });
    if (!branch) throw new NotFoundException('Branch not found');
    return branch;
  }

  /** Şubenin pivot para birimi — Irak pazarı: yalnızca IQD. */
  private pivotCurrency(_country: 'TR' | 'IQ'): string {
    return PIVOT_IQD;
  }

  /** Aktif FREE ExchangeRate -> sellRate (müşteriye satış kuru = biz alıyoruz). */
  private async getActiveRate(branchId: string, currencyCode: string) {
    const rate = await this.prisma.exchangeRate.findFirst({
      where: {
        branchId,
        currencyCode,
        rateType: 'FREE',
        deletedAt: null,
      },
      orderBy: { effectiveAt: 'desc' },
    });
    if (!rate) {
      throw new BadRequestException(
        `${currencyCode} için aktif kur bulunamadı. Önce kuru tanımlayın.`,
      );
    }
    return rate;
  }

  /**
   * Transfer numarası üret — branch + businessDate başına atomic sayaç.
   * Format: `MT-{YYYYMMDD}-{00001}` (R-15 / VezneReceiptSequence stili).
   */
  private async allocateTransferNo(branchId: string, businessDate: Date): Promise<string> {
    const branch = await this.getBranchContext(branchId);
    const day = startOfDayInBranch(branch, businessDate);
    const updated = await this.prisma.transferSequence.upsert({
      where: { branchId_businessDate: { branchId, businessDate: day } },
      create: { branchId, businessDate: day, lastNo: 1 },
      update: { lastNo: { increment: 1 } },
    });
    return `MT-${branch.code}-${formatYmd(branch, businessDate)}-${String(updated.lastNo).padStart(5, '0')}`;
  }

  /** Pivot para birimine çevirmek için aktif kur (currency -> IQD). */
  private async rateToPivot(branchId: string, currencyCode: string): Promise<number> {
    if (currencyCode === PIVOT_IQD) {
      return 1;
    }
    const rate = await this.getActiveRate(branchId, currencyCode);
    return Number(rate.buyRate); // müşterinin verdiği dövizin IQD değeri
  }

  /** Komisyon kuralı eşleştir. */
  private async matchFeeRule(
    branchId: string,
    currencyCode: string,
    channel: 'CASH_PICKUP' | 'BANK_ACCOUNT' | 'WALLET',
    amount: number,
  ): Promise<{ feeFixed: number; feePercent: number }> {
    const candidates = await this.prisma.transferFeeRule.findMany({
      where: {
        active: true,
        currencyCode,
        channel,
        OR: [{ branchId }, { branchId: null }],
      },
    });

    // Branch-specific öncelikli, sonra global
    const ordered = [
      ...candidates.filter((c) => c.branchId === branchId),
      ...candidates.filter((c) => c.branchId === null),
    ];

    for (const rule of ordered) {
      const min = rule.minAmount !== null && rule.minAmount !== undefined ? Number(rule.minAmount) : null;
      const max = rule.maxAmount !== null && rule.maxAmount !== undefined ? Number(rule.maxAmount) : null;
      const inMin = min === null || amount >= min;
      const inMax = max === null || amount <= max;
      if (inMin && inMax) {
        return { feeFixed: Number(rule.feeFixed), feePercent: Number(rule.feePercent) };
      }
    }
    return { feeFixed: 0, feePercent: 0 };
  }

  /** Komisyon hesapla: feeIncluded ise feeTotal = amount * feePercent/(100+feePercent) + feeFixed*(...), aksi halde feeTotal = feeFixed + amount*feePercent/100. */
  private computeFee(
    amount: number,
    feeFixed: number,
    feePercent: number,
    feeIncluded: boolean,
  ): number {
    if (!feeIncluded) {
      return +(feeFixed + (amount * feePercent) / 100).toFixed(4);
    }
    // feeIncluded: amount zaten fee'yi içeriyor. feeTotal = amount * feePercent / (100 + feePercent)
    const pct = (amount * feePercent) / (100 + feePercent);
    return +(feeFixed + pct).toFixed(4);
  }

  /** Muhasebe voucher'ı oluştur (pivot para birimi üzerinden). */
  private async createAccountingVoucher(
    tx: import('@prisma/client').Prisma.TransactionClient,
    branchId: string,
    userId: string,
    description: string,
    lines: Array<{
      accountCode: string;
      currencyCode: string;
      debit: number;
      credit: number;
      description?: string;
    }>,
  ): Promise<string> {
    const totalDebit = lines.reduce((s, l) => s + Number(l.debit), 0);
    const totalCredit = lines.reduce((s, l) => s + Number(l.credit), 0);
    if (Math.abs(totalDebit - totalCredit) > 0.001) {
      throw new BadRequestException(
        `Voucher unbalanced: debit=${totalDebit} credit=${totalCredit}`,
      );
    }

    const today = new Date();
    const branch = await tx.branch.findUnique({
      where: { id: branchId },
      select: { country: true, timezone: true },
    });
    const ymd = formatYmd(branch, today);
    const todayCount = await tx.accountingVoucher.count({
      where: { branchId, createdAt: { gte: startOfDayInBranch(branch, today) } },
    });
    const voucherNo = `V-${ymd}-${String(todayCount + 1).padStart(5, '0')}`;

    const voucher = await tx.accountingVoucher.create({
      data: {
        branchId,
        voucherNo,
        voucherType: 'NORMAL',
        voucherDate: today,
        description,
        totalDebit,
        totalCredit,
        userId,
      },
    });

    for (const line of lines) {
      if (Number(line.debit) === 0 && Number(line.credit) === 0) continue;
      const acc = await tx.accountingAccount.findUnique({ where: { code: line.accountCode } });
      if (!acc) {
        throw new BadRequestException(`Unknown accounting account: ${line.accountCode}`);
      }
      await tx.accountingVoucherLine.create({
        data: {
          voucherId: voucher.id,
          accountId: acc.id,
          currencyCode: line.currencyCode,
          debit: line.debit,
          credit: line.credit,
          description: line.description ?? null,
        },
      });
    }
    return voucher.id;
  }

  // ============================================================
  //  Public API
  // ============================================================

  /** Yeni transfer — DRAFT. Henüz kasa/cari hareketi yok. */
  async create(input: MoneyTransferCreateInput, userId: string) {
    if (input.amount <= 0) {
      throw new BadRequestException('Amount must be > 0');
    }

    const [branch, sender, currency, payoutCurrency] = await Promise.all([
      this.getBranchContext(input.branchId),
      this.prisma.customer.findUnique({ where: { id: input.senderId } }),
      this.prisma.currency.findUnique({ where: { code: input.currencyCode } }),
      this.prisma.currency.findUnique({ where: { code: input.payoutCurrency } }),
    ]);
    if (!sender || sender.deletedAt) throw new NotFoundException('Sender customer not found');
    if (!currency) throw new NotFoundException(`Currency not found: ${input.currencyCode}`);
    if (!payoutCurrency) throw new NotFoundException(`Currency not found: ${input.payoutCurrency}`);
    if (['USD', 'EUR', 'GBP'].includes(input.currencyCode)) {
      const previewRate = await this.rateToPivot(input.branchId, input.currencyCode);
      if (previewRate < 100) {
        throw new BadRequestException(
          `${input.currencyCode} kuru IQD piyasasına uymuyor (${previewRate}). Önce şube kurunu güncelleyin.`,
        );
      }
    }

    const payoutBranchId = input.payoutBranchId ?? input.branchId;
    const payoutBranch = await this.prisma.branch.findFirst({
      where: { id: payoutBranchId, deletedAt: null, active: true },
    });
    if (!payoutBranch) throw new NotFoundException('Payout branch not found');

    // Kur hesaplama: appliedRate = customerCurrency -> pivotCurrency (veya payoutCurrency)
    const rateToPivot = await this.rateToPivot(input.branchId, input.currencyCode);

    const feeExpected = this.computeFee(
      input.amount,
      input.feeFixed,
      input.feePercent,
      input.feeIncluded,
    );
    // Alınan: client override verdiyse onu kullan, yoksa expected.
    const feeTotal =
      input.feeTotal !== undefined && input.feeTotal !== null
        ? +Number(input.feeTotal).toFixed(4)
        : feeExpected;
    if (input.feeIncluded && feeTotal >= input.amount) {
      throw new BadRequestException('İçinden masraf, gönderilen tutardan küçük olmalı');
    }
    const payoutBase = input.feeIncluded ? input.amount - feeTotal : input.amount;
    const payoutAmount = +(payoutBase * rateToPivot).toFixed(4);

    await this.compliance.assertPartyAllowed({
      names: [sender.fullName, input.receiverFullName],
      iqdAmount: payoutAmount,
      idType: input.idDocumentType,
      idNumber: input.idDocumentNumber,
      customerId: sender.id,
    });

    const transferNo = await this.allocateTransferNo(input.branchId, new Date());

    return this.prisma.moneyTransfer.create({
      data: {
        branchId: input.branchId,
        payoutBranchId,
        userId,
        transferNo,
        currencyCode: input.currencyCode,
        amount: input.amount,
        feeFixed: input.feeFixed,
        feePercent: input.feePercent,
        feeExpected,
        feeTotal,
        feeIncluded: input.feeIncluded,
        payoutAmount,
        payoutCurrency: PIVOT_IQD,
        appliedRate: rateToPivot,
        channel: input.channel,
        status: 'DRAFT',
        senderId: input.senderId,
        receiverFullName: input.receiverFullName,
        receiverPhone: input.receiverPhone ?? null,
        receiverCountry: input.receiverCountry,
        receiverCity: input.receiverCity ?? null,
        receiverAddress: input.receiverAddress ?? null,
        receiverBankName: input.receiverBankName ?? null,
        receiverIBAN: input.receiverIBAN ?? null,
        receiverWalletId: input.receiverWalletId ?? null,
        pickupCode: input.pickupCode ?? null,
        idDocumentType: input.idDocumentType ?? null,
        idDocumentNumber: input.idDocumentNumber ?? null,
        idDocumentImage: input.idDocumentImage ?? null,
        idDocumentMime: input.idDocumentMime ?? null,
        idCapturedAt:
          input.idDocumentImage && input.idDocumentType ? new Date() : null,
        notes: input.notes ?? null,
      },
      include: {
        branch: { select: { id: true, code: true, name: true, country: true } },
        payoutBranch: { select: { id: true, code: true, name: true } },
        user: { select: { id: true, fullName: true, username: true } },
        sender: { select: { id: true, fullName: true, code: true, phone: true } },
      },
    });
  }

  /** DRAFT -> POSTED. Kasadan -amount, cari -amount, muhasebe voucher'ı. */
  async post(id: string, userId: string) {
    const transfer = await this.prisma.moneyTransfer.findUnique({ where: { id } });
    if (!transfer) throw new NotFoundException('Transfer not found');
    if (transfer.status !== 'DRAFT') {
      throw new BadRequestException(`Transfer status must be DRAFT (current: ${transfer.status})`);
    }

    // payoutAmount ve komisyon IQD karşılığı appliedRate ile yazılır.
    const payoutAmountIQD = Number(transfer.payoutAmount);
    const feeTotal = Number(transfer.feeTotal);
    const rate = Number(transfer.appliedRate);
    const feeTotalIQD = +(feeTotal * rate).toFixed(4);
    const cashIn = transfer.feeIncluded
      ? Number(transfer.amount)
      : Number(transfer.amount) + feeTotal;
    const cashInIQD = +(cashIn * rate).toFixed(4);

    return this.prisma.$transaction(async (tx) => {
      // Müşteri gönderim tutarını (haricen ise masrafla birlikte) kasaya bırakır.
      const cashAccount = await tx.cashAccount.findFirst({
        where: { branchId: transfer.branchId, currencyCode: transfer.currencyCode, active: true, deletedAt: null },
      });
      if (!cashAccount) {
        throw new BadRequestException(
          `Şube için ${transfer.currencyCode} kasası tanımlı değil`,
        );
      }
      await assertBusinessDayOpen(tx, transfer.branchId);
      const drawer = await requireOpenCurrencyDrawer(tx, transfer.branchId, transfer.currencyCode);
      const cashTxn = await tx.cashTransaction.create({
        data: {
          branchId: transfer.branchId,
          cashAccountId: cashAccount.id,
          cashDrawerId: drawer.id,
          currencyCode: transfer.currencyCode,
          debit: cashIn,
          credit: 0,
          description: `Para transferi alındı — ${transfer.transferNo}`,
          refType: 'MONEY_TRANSFER',
          refId: transfer.id,
        },
      });

      // 2) CustomerMovement — sender (müşteriden -amount; müşteri borçlandı)
      const customerTxn = await tx.customerMovement.create({
        data: {
          branchId: transfer.branchId,
          customerId: transfer.senderId,
          userId,
          currencyCode: transfer.currencyCode,
          direction: 'DEBIT',
          amount: transfer.amount,
          description: `Para transferi — ${transfer.transferNo}`,
          refType: 'MONEY_TRANSFER',
          refId: transfer.id,
        },
      });

      // 3) Muhasebe voucher'ı — IQD üzerinden
      //    102 Banka/Kasa Borç  : amount * appliedRate (IQD karşılığı)
      //    120 Alıcılar Alacak  : payoutAmount IQD (havale gönderilecek tutar)
      //    602 Komisyon Geliri Alacak : feeTotal IQD
      const voucherId = await this.createAccountingVoucher(
        tx,
        transfer.branchId,
        userId,
        `Para transferi post — ${transfer.transferNo}`,
        [
          {
            accountCode: '102',
            currencyCode: 'IQD',
            debit: cashInIQD,
            credit: 0,
            description: 'Kasa/Banka — transfer tahsilatı',
          },
          {
            accountCode: '120',
            currencyCode: 'IQD',
            debit: 0,
            credit: +payoutAmountIQD.toFixed(4),
            description: 'Alıcılar — payout tutarı',
          },
          {
            accountCode: '600',
            currencyCode: 'IQD',
            debit: 0,
            credit: +feeTotalIQD.toFixed(4),
            description: 'Komisyon geliri',
          },
        ],
      );

      // 4) Status güncelle
      return tx.moneyTransfer.update({
        where: { id: transfer.id },
        data: {
          status: 'POSTED',
          postedAt: new Date(),
          cashAccountId: cashAccount.id,
          cashTxnId: cashTxn.id,
          customerTxnId: customerTxn.id,
          voucherId,
        },
        include: {
          branch: true,
          user: { select: { id: true, fullName: true, username: true } },
          sender: true,
          cashAccount: true,
        },
      });
    });
  }

  /** POSTED -> PAID_OUT (sadece CASH_PICKUP). Ödeme şubesinin IQD kasasından çıkar. */
  async payout(id: string, userId: string, pickupCode?: string, allowedBranchIds?: string[]) {
    const transfer = await this.prisma.moneyTransfer.findUnique({ where: { id } });
    if (!transfer) throw new NotFoundException('Transfer not found');
    if (transfer.status !== 'POSTED') {
      throw new BadRequestException(`Transfer status must be POSTED (current: ${transfer.status})`);
    }
    if (transfer.channel !== 'CASH_PICKUP') {
      throw new BadRequestException('Sadece CASH_PICKUP transferleri payout yapılabilir');
    }
    if (pickupCode && transfer.pickupCode && pickupCode !== transfer.pickupCode) {
      throw new BadRequestException('Teslim kodu eşleşmiyor');
    }

    const payoutBranchId = transfer.payoutBranchId ?? transfer.branchId;
    if (allowedBranchIds && allowedBranchIds.length > 0 && !allowedBranchIds.includes(payoutBranchId)) {
      throw new BadRequestException('Bu gönderim başka şubeden ödenir');
    }

    const payoutAmountIQD = Number(transfer.payoutAmount);
    return this.prisma.$transaction(async (tx) => {
      const cashAccount = await tx.cashAccount.findFirst({
        where: { branchId: payoutBranchId, currencyCode: PIVOT_IQD, active: true, deletedAt: null },
      });
      if (!cashAccount) {
        throw new BadRequestException('Ödeme şubesinde IQD kasası tanımlı değil');
      }
      await assertBusinessDayOpen(tx, payoutBranchId);
      const payoutDrawer = await requireOpenCurrencyDrawer(tx, payoutBranchId, PIVOT_IQD);
      await assertCashAccountCanPay(tx, {
        cashAccountId: cashAccount.id,
        currencyCode: PIVOT_IQD,
        amount: payoutAmountIQD,
      });
      await assertDrawerCanPay(tx as never, {
        branchId: payoutBranchId,
        drawerId: payoutDrawer.id,
        currencyCode: PIVOT_IQD,
        amount: payoutAmountIQD,
      });

      await tx.cashTransaction.create({
        data: {
          branchId: payoutBranchId,
          cashAccountId: cashAccount.id,
          cashDrawerId: payoutDrawer.id,
          currencyCode: PIVOT_IQD,
          debit: 0,
          credit: payoutAmountIQD,
          description: `Para transferi ödendi — ${transfer.transferNo}`,
          refType: 'MONEY_TRANSFER_PAYOUT',
          refId: transfer.id,
        },
      });

      await this.createAccountingVoucher(
        tx,
        payoutBranchId,
        userId,
        `Para transferi ödeme — ${transfer.transferNo}`,
        [
          {
            accountCode: '120',
            currencyCode: 'IQD',
            debit: +payoutAmountIQD.toFixed(4),
            credit: 0,
            description: 'Alıcılar — nakit teslim',
          },
          {
            accountCode: '100',
            currencyCode: 'IQD',
            debit: 0,
            credit: +payoutAmountIQD.toFixed(4),
            description: 'Kasa — nakit teslim',
          },
        ],
      );

      return tx.moneyTransfer.update({
        where: { id },
        data: {
          status: 'PAID_OUT',
          paidOutAt: new Date(),
          pickupCode: pickupCode ?? transfer.pickupCode ?? null,
          payoutBranchId,
        },
      });
    });
  }

  /** DRAFT veya POSTED -> CANCELLED. POSTED ise ters kayıtlar. */
  async cancel(id: string, userId: string, reason: string) {
    const transfer = await this.prisma.moneyTransfer.findUnique({ where: { id } });
    if (!transfer) throw new NotFoundException('Transfer not found');
    if (!['DRAFT', 'POSTED'].includes(transfer.status)) {
      throw new BadRequestException(
        `Transfer sadece DRAFT veya POSTED iken iptal edilebilir (current: ${transfer.status})`,
      );
    }

    if (transfer.status === 'DRAFT') {
      return this.prisma.moneyTransfer.update({
        where: { id },
        data: {
          status: 'CANCELLED',
          cancelledAt: new Date(),
          cancellationReason: reason,
        },
      });
    }

    // POSTED ise ters kayıtlar (reverse cashTxn + customerMovement + voucher)
    const payoutAmountIQD = Number(transfer.payoutAmount);
    const rate = Number(transfer.appliedRate);
    const feeTotal = Number(transfer.feeTotal);
    const feeTotalIQD = +(feeTotal * rate).toFixed(4);
    const cashIn = transfer.feeIncluded
      ? Number(transfer.amount)
      : Number(transfer.amount) + feeTotal;
    const amountIQD = +(cashIn * rate).toFixed(4);

    return this.prisma.$transaction(async (tx) => {
      // Ters kasa hareketi — tahsil edilen para harcandıysa iptal eksiye düşüremez.
      if (transfer.cashAccountId) {
        await assertBusinessDayOpen(tx, transfer.branchId);
        const drawer = await requireOpenCurrencyDrawer(tx, transfer.branchId, transfer.currencyCode);
        await assertCashAccountCanPay(tx, {
          cashAccountId: transfer.cashAccountId,
          currencyCode: transfer.currencyCode,
          amount: cashIn,
        });
        await assertDrawerCanPay(tx as never, {
          branchId: transfer.branchId,
          drawerId: drawer.id,
          currencyCode: transfer.currencyCode,
          amount: cashIn,
        });
        await tx.cashTransaction.create({
          data: {
            branchId: transfer.branchId,
            cashAccountId: transfer.cashAccountId,
            cashDrawerId: drawer.id,
            currencyCode: transfer.currencyCode,
            debit: 0,
            credit: cashIn,
            description: `İptal — ${transfer.transferNo}`,
            refType: 'MONEY_TRANSFER_CANCEL',
            refId: transfer.id,
          },
        });
      }
      // Ters customer movement
      if (transfer.customerTxnId) {
        await tx.customerMovement.create({
          data: {
            branchId: transfer.branchId,
            customerId: transfer.senderId,
            userId,
            currencyCode: transfer.currencyCode,
            direction: 'CREDIT',
            amount: transfer.amount,
            description: `İptal — ${transfer.transferNo}`,
            refType: 'MONEY_TRANSFER_CANCEL',
            refId: transfer.id,
          },
        });
      }
      // Ters muhasebe voucher'ı (IQD)
      await this.createAccountingVoucher(
        tx,
        transfer.branchId,
        userId,
        `Para transferi iptal — ${transfer.transferNo} (${reason})`,
        [
          {
            accountCode: '120',
            currencyCode: 'IQD',
            debit: +payoutAmountIQD.toFixed(4),
            credit: 0,
            description: 'Alıcılar ters — payout iptal',
          },
          {
            accountCode: '600',
            currencyCode: 'IQD',
            debit: +feeTotalIQD.toFixed(4),
            credit: 0,
            description: 'Komisyon geliri ters',
          },
          {
            accountCode: '102',
            currencyCode: 'IQD',
            debit: 0,
            credit: +amountIQD.toFixed(4),
            description: 'Kasa/Banka ters — iade',
          },
        ],
      );

      return tx.moneyTransfer.update({
        where: { id },
        data: {
          status: 'CANCELLED',
          cancelledAt: new Date(),
          cancellationReason: reason,
        },
      });
    });
  }

  /** Listeleme + filtreleme. */
  async list(filter: {
    branchId?: string;
    status?: string;
    channel?: string;
    from?: Date;
    to?: Date;
    q?: string;
    skip?: number;
    take?: number;
  }) {
    const take = Math.min(Math.max(filter.take ?? 50, 1), 200);
    const skip = Math.max(filter.skip ?? 0, 0);
    return this.prisma.moneyTransfer.findMany({
      where: {
        deletedAt: null,
        ...(filter.branchId
          ? { OR: [{ branchId: filter.branchId }, { payoutBranchId: filter.branchId }] }
          : {}),
        ...(filter.status ? { status: filter.status as never } : {}),
        ...(filter.channel ? { channel: filter.channel as never } : {}),
        ...(filter.from || filter.to
          ? {
              createdAt: {
                ...(filter.from ? { gte: filter.from } : {}),
                ...(filter.to ? { lte: filter.to } : {}),
              },
            }
          : {}),
        ...(filter.q
          ? {
              OR: [
                { transferNo: { contains: filter.q, mode: 'insensitive' as const } },
                { receiverFullName: { contains: filter.q, mode: 'insensitive' as const } },
                { pickupCode: { contains: filter.q } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take,
      include: {
        branch: { select: { id: true, code: true, name: true } },
        user: { select: { id: true, fullName: true, username: true } },
        sender: { select: { id: true, fullName: true, code: true, phone: true } },
        cashAccount: { select: { id: true, code: true, name: true, currencyCode: true } },
      },
    });
  }

  /** Detay + bağlı hareketler (cash txn + customer movement). */
  async getById(id: string) {
    const transfer = await this.prisma.moneyTransfer.findUnique({
      where: { id },
      include: {
        branch: true,
        payoutBranch: true,
        user: { select: { id: true, fullName: true, username: true } },
        sender: true,
        cashAccount: true,
      },
    });
    if (!transfer) throw new NotFoundException('Transfer not found');

    const [cashTxns, customerTxns, voucher] = await Promise.all([
      transfer.cashTxnId
        ? this.prisma.cashTransaction.findMany({
            where: {
              refType: { in: ['MONEY_TRANSFER', 'MONEY_TRANSFER_CANCEL', 'MONEY_TRANSFER_PAYOUT'] },
              refId: id,
            },
            include: { cashAccount: true, currency: true },
            orderBy: { createdAt: 'asc' },
          })
        : Promise.resolve([]),
      this.prisma.customerMovement.findMany({
        where: {
          refType: { in: ['MONEY_TRANSFER', 'MONEY_TRANSFER_CANCEL'] },
          refId: id,
        },
        include: { currency: true },
        orderBy: { createdAt: 'asc' },
      }),
      transfer.voucherId
        ? this.prisma.accountingVoucher.findUnique({
            where: { id: transfer.voucherId },
            include: { lines: { include: { account: true, currency: true } } },
          })
        : Promise.resolve(null),
    ]);

    return { ...transfer, cashTxns, customerTxns, voucher };
  }

  /** Komisyon hesapla (kayıt oluşturmadan). */
  async calculateFee(input: MoneyTransferCalculateFeeInput) {
    if (input.amount <= 0) throw new BadRequestException('amount must be > 0');

    // Şube belirtilmediyse default pivot üzerinden kur hesaplanamaz; branchId olmadan
    // sadece feeTotal döner. BranchId zorunlu olsun:
    return null; // placeholder — controller branchId ile zenginleştiriyor
  }

  /** Komisyon kurallarını listele. */
  async listFeeRules(branchId?: string) {
    return this.prisma.transferFeeRule.findMany({
      where: {
        ...(branchId ? { OR: [{ branchId }, { branchId: null }] } : {}),
      },
      orderBy: [{ currencyCode: 'asc' }, { channel: 'asc' }],
    });
  }

  /** Komisyon kuralı oluştur. */
  async createFeeRule(input: MoneyTransferFeeRuleInput, _userId: string) {
    return this.prisma.transferFeeRule.create({
      data: {
        branchId: input.branchId ?? null,
        currencyCode: input.currencyCode,
        channel: input.channel,
        minAmount: input.minAmount ?? null,
        maxAmount: input.maxAmount ?? null,
        feeFixed: input.feeFixed,
        feePercent: input.feePercent,
        active: true,
      },
    });
  }

  /**
   * Komisyon hesaplama (branchId + currency + channel + amount + feeIncluded).
   * Sade ve stateless — DB'den kural çekip feeTotal döndürür.
   */
  async calculateFeeFor(branchId: string, input: MoneyTransferCalculateFeeInput) {
    const rule = await this.matchFeeRule(branchId, input.currencyCode, input.channel, input.amount);
    const feeExpected = this.computeFee(
      input.amount,
      rule.feeFixed,
      rule.feePercent,
      input.feeIncluded,
    );
    const appliedRate = await this.rateToPivot(branchId, input.currencyCode);
    const payoutBase = input.feeIncluded ? input.amount - feeExpected : input.amount;
    return {
      feeFixed: rule.feeFixed,
      feePercent: rule.feePercent,
      feeExpected,
      feeTotal: feeExpected, // varsayılan alınan = olması gereken
      appliedRate,
      payoutAmount: +(Math.max(payoutBase, 0) * appliedRate).toFixed(4),
      payoutCurrency: PIVOT_IQD,
    };
  }
}