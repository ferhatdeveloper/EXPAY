import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import type { AuthUser } from '@doviz/shared';
import type {
  EmanetCreateInput,
  EmanetReleaseInput,
  EmanetCloseInput,
  EmanetAdjustInput,
  EmanetExitInput,
} from './emanet.schema';
import { assertCashAccountCanPay } from '../cash/cash-balance.guard';
import {
  assertBusinessDayOpen,
  assertDrawerCanPay,
  requireOpenCurrencyDrawer,
} from '../cash/drawer-ops.guard';

@Injectable()
export class EmanetService {
  constructor(private readonly prisma: PrismaService) {}

  /** Yeni emanet açma — DEPOSIT transaction ile birlikte atomik. */
  async create(input: EmanetCreateInput, userId: string) {
    const customer = await this.prisma.customer.findUnique({ where: { id: input.customerId } });
    if (!customer) throw new NotFoundException('Customer not found');

    // Reference no üret — yıl bazında unique sayaç
    const yearStart = new Date(`${new Date().getFullYear()}-01-01T00:00:00Z`);
    const yearCount = await this.prisma.customerEmanet.count({
      where: { branchId: input.branchId, openedAt: { gte: yearStart } },
    });
    const referenceNo = `EMT-${new Date().getFullYear()}-${String(yearCount + 1).padStart(5, '0')}`;

    const tryValue = input.initialAmount * input.entryRate;

    return this.prisma.$transaction(async (tx) => {
      const emanet = await tx.customerEmanet.create({
        data: {
          branchId: input.branchId,
          customerId: input.customerId,
          currency: input.currency,
          kind: input.kind,
          metalType: input.metalType ?? null,
          weightGrams: input.weightGrams ?? null,
          purity: input.purity ?? null,
          initialAmount: input.initialAmount,
          currentAmount: input.initialAmount,
          unit: input.unit,
          entryRate: input.entryRate,
          entryTRYEquivalent: tryValue,
          currentTRYEquivalent: tryValue,
          storageLocation: input.storageLocation ?? null,
          vaultNumber: input.vaultNumber ?? null,
          referenceNo,
          description: input.description ?? null,
          expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
          openedBy: userId,
          status: 'OPEN',
        },
        include: { customer: true, branch: true, opener: true },
      });

      // İlk DEPOSIT transaction
      await tx.customerEmanetTransaction.create({
        data: {
          emanetId: emanet.id,
          type: 'DEPOSIT',
          currency: input.currency,
          amount: input.initialAmount,
          rateTRY: input.entryRate,
          tryEquivalent: tryValue,
          customerId: input.customerId,
          description: `Emanet açıldı — ${referenceNo}`,
          createdBy: userId,
        },
      });

      return emanet;
    });
  }

  /** Kısmi veya tam iade (tek transaction). */
  async release(input: EmanetReleaseInput, userId: string) {
    const emanet = await this.prisma.customerEmanet.findUnique({ where: { id: input.emanetId } });
    if (!emanet) throw new NotFoundException('Emanet not found');
    if (emanet.status === 'CLOSED' || emanet.status === 'FORFEIT') {
      throw new BadRequestException(`Emanet durumu: ${emanet.status}`);
    }

    const currentAmt = Number(emanet.currentAmount);
    if (input.amount > currentAmt + 0.0001) {
      throw new BadRequestException(`İade tutarı kalan miktarı aşıyor (${currentAmt})`);
    }

    const tryEq = input.amount * input.rateIQD;
    const newCurrent = +(currentAmt - input.amount).toFixed(4);
    const isFullClose = newCurrent <= 0.0001;
    const newStatus = isFullClose ? 'CLOSED' : 'PARTIAL';

    return this.prisma.$transaction(async (tx) => {
      await tx.customerEmanetTransaction.create({
        data: {
          emanetId: emanet.id,
          type: isFullClose ? 'CLOSE' : 'RELEASE',
          currency: emanet.currency,
          amount: input.amount,
          rateTRY: input.rateIQD,
          tryEquivalent: tryEq,
          customerId: emanet.customerId,
          receiptId: input.receiptId ?? null,
          cashAccountId: input.cashAccountId ?? null,
          description: input.description ?? (isFullClose ? 'Tam iade' : 'Kısmi iade'),
          createdBy: userId,
        },
      });

      return tx.customerEmanet.update({
        where: { id: emanet.id },
        data: {
          currentAmount: isFullClose ? 0 : newCurrent,
          status: newStatus,
          closedAt: isFullClose ? new Date() : null,
          closedBy: isFullClose ? userId : null,
          closedReason: isFullClose ? input.description ?? 'Tam iade' : null,
          currentTRYEquivalent: isFullClose ? 0 : newCurrent * input.rateIQD,
        },
      });
    });
  }

  /**
   * Emanet'ten çıkış — CASH veya CUSTOMER_ACCOUNT.
   * CASH: kasadan -amount (müşteriye ödenir). CashTransaction + Voucher (102 Borç / 120 emanet kapatma Alacak).
   * CUSTOMER_ACCOUNT: müşteri cari hesabına +amount. CustomerMovement + Voucher.
   * currentAmount = 0 olursa status CLOSED.
   */
  async exit(input: EmanetExitInput, userId: string) {
    const emanet = await this.prisma.customerEmanet.findUnique({ where: { id: input.emanetId } });
    if (!emanet) throw new NotFoundException('Emanet not found');
    if (emanet.status === 'CLOSED' || emanet.status === 'FORFEIT') {
      throw new BadRequestException(`Emanet durumu: ${emanet.status}`);
    }

    const currentAmt = Number(emanet.currentAmount);
    if (input.amount <= 0) {
      throw new BadRequestException('Amount pozitif olmalı');
    }
    if (input.amount > currentAmt + 0.0001) {
      throw new BadRequestException(`Çıkış tutarı kalan miktarı aşıyor (${currentAmt})`);
    }

    if (input.exitMethod === 'CASH') {
      if (!input.cashAccountId) {
        throw new BadRequestException('CASH çıkışı için cashAccountId zorunlu');
      }
    } else if (input.exitMethod === 'CUSTOMER_ACCOUNT') {
      if (!input.customerAccountCurrency) {
        throw new BadRequestException('CUSTOMER_ACCOUNT çıkışı için customerAccountCurrency zorunlu');
      }
    }

    const newCurrent = +(currentAmt - input.amount).toFixed(4);
    const isFullClose = newCurrent <= 0.0001;
    const newStatus = isFullClose ? 'CLOSED' : 'PARTIAL';

    // Emanet kayıtlarında TRY karşılığı yok (kind=PRECIOUS_METAL olabilir), bu yüzden
    // muhasebe satırlarında 120 emanet kapatma hesabı için currentTRYEquivalent'i kullanmıyoruz;
    // bunun yerine amount bilgisini emanet.currency cinsinden yazıyoruz.
    const description =
      input.description ??
      (input.exitMethod === 'CASH'
        ? `Emanet çıkış — nakit ödeme (${emanet.currency})`
        : `Emanet çıkış — cari aktarımı`);

    return this.prisma.$transaction(async (tx) => {
      if (input.exitMethod === 'CASH') {
        const cashAccount = await tx.cashAccount.findFirst({
          where: { id: input.cashAccountId!, deletedAt: null },
        });
        if (!cashAccount) {
          throw new BadRequestException('Kasa hesabı bulunamadı');
        }
        if (cashAccount.branchId !== emanet.branchId) {
          throw new BadRequestException('Kasa hesabı bu şubeye ait değil');
        }
        if (cashAccount.currencyCode !== emanet.currency) {
          throw new BadRequestException('Kasa hesabı emanet dövizi ile aynı olmalıdır');
        }
        await assertBusinessDayOpen(tx, emanet.branchId);
        const drawer = await requireOpenCurrencyDrawer(tx, emanet.branchId, emanet.currency);
        await assertCashAccountCanPay(tx, {
          cashAccountId: cashAccount.id,
          currencyCode: emanet.currency,
          amount: input.amount,
        });
        await assertDrawerCanPay(tx as never, {
          branchId: emanet.branchId,
          drawerId: drawer.id,
          currencyCode: emanet.currency,
          amount: Number(input.amount),
        });
        // CashTransaction — kasadan -amount
        await tx.cashTransaction.create({
          data: {
            branchId: emanet.branchId,
            cashAccountId: input.cashAccountId!,
            cashDrawerId: drawer.id,
            currencyCode: emanet.currency,
            debit: 0,
            credit: input.amount,
            description,
            refType: 'EMANET_EXIT',
            refId: emanet.id,
          },
        });
        // AccountingVoucher: 120 emanet kapatma Borç (currentTRYEquivalent kullanmıyoruz, amount emanet.currency cinsinden yazılır)
        // Burada currency = emanet.currency; muhasebe defteri TRY üzerinden tutulduğundan emanet TRY ise direkt yaz,
        // değilse bilgi amaçlı foreign-currency accountingLine not'u bırakılmaz. Bu işlem TRY zorunlu olduğundan
        // entryTRYEquivalent kullanılır (girişte hesaplanan TRY değeri).
        const entryTRY = Number(emanet.entryTRYEquivalent);
        const ratio = currentAmt === 0 ? 0 : input.amount / currentAmt;
        const tryLine = +(entryTRY * ratio).toFixed(4);

        const branch = await tx.branch.findUnique({
          where: { id: emanet.branchId },
          select: { country: true, timezone: true },
        });
        const day = new Date();
        const ymd = `${day.getFullYear()}${String(day.getMonth() + 1).padStart(2, '0')}${String(day.getDate()).padStart(2, '0')}`;
        const todayCount = await tx.accountingVoucher.count({
          where: { branchId: emanet.branchId, createdAt: { gte: new Date(day.setHours(0, 0, 0, 0)) } },
        });
        const voucherNo = `V-${ymd}-${String(todayCount + 1).padStart(5, '0')}`;

        const voucher = await tx.accountingVoucher.create({
          data: {
            branchId: emanet.branchId,
            voucherNo,
            voucherType: 'NORMAL',
            voucherDate: new Date(),
            description: `Emanet çıkış (nakit) — ${emanet.referenceNo}`,
            totalDebit: tryLine,
            totalCredit: tryLine,
            userId,
          },
        });
        // 120 Borç (emanetten çıkış), 102 Alacak (kasadan ödeme)
        const acc120 = await tx.accountingAccount.findUnique({ where: { code: '120' } });
        const acc102 = await tx.accountingAccount.findUnique({ where: { code: '102' } });
        if (!acc120 || !acc102) {
          throw new BadRequestException('Muhasebe hesapları (120/102) tanımsız');
        }
        await tx.accountingVoucherLine.create({
          data: {
            voucherId: voucher.id,
            accountId: acc120.id,
            currencyCode: 'IQD',
            debit: tryLine,
            credit: 0,
            description: 'Emanet kapatma (borç)',
          },
        });
        await tx.accountingVoucherLine.create({
          data: {
            voucherId: voucher.id,
            accountId: acc102.id,
            currencyCode: 'IQD',
            debit: 0,
            credit: tryLine,
            description: 'Kasa çıkışı',
          },
        });
      } else {
        // CUSTOMER_ACCOUNT — cari hesaba +amount
        const targetCurrency = input.customerAccountCurrency!;
        await tx.customerMovement.create({
          data: {
            branchId: emanet.branchId,
            customerId: emanet.customerId,
            userId,
            currencyCode: targetCurrency,
            direction: 'CREDIT',
            amount: input.amount,
            description,
            refType: 'EMANET_EXIT',
            refId: emanet.id,
          },
        });
        // AccountingVoucher: 120 emanet kapatma Borç, 120 Müşteri Cari Alacak
        const entryTRY = Number(emanet.entryTRYEquivalent);
        const ratio = currentAmt === 0 ? 0 : input.amount / currentAmt;
        const tryLine = +(entryTRY * ratio).toFixed(4);

        const day = new Date();
        const ymd = `${day.getFullYear()}${String(day.getMonth() + 1).padStart(2, '0')}${String(day.getDate()).padStart(2, '0')}`;
        const todayCount = await tx.accountingVoucher.count({
          where: { branchId: emanet.branchId, createdAt: { gte: new Date(day.setHours(0, 0, 0, 0)) } },
        });
        const voucherNo = `V-${ymd}-${String(todayCount + 1).padStart(5, '0')}`;

        const voucher = await tx.accountingVoucher.create({
          data: {
            branchId: emanet.branchId,
            voucherNo,
            voucherType: 'NORMAL',
            voucherDate: new Date(),
            description: `Emanet çıkış (cari) — ${emanet.referenceNo}`,
            totalDebit: tryLine,
            totalCredit: tryLine,
            userId,
          },
        });
        const acc120 = await tx.accountingAccount.findUnique({ where: { code: '120' } });
        if (!acc120) {
          throw new BadRequestException('Muhasebe hesabı (120) tanımsız');
        }
        await tx.accountingVoucherLine.create({
          data: {
            voucherId: voucher.id,
            accountId: acc120.id,
            currencyCode: 'IQD',
            debit: tryLine,
            credit: 0,
            description: 'Emanet kapatma (borç)',
          },
        });
        await tx.accountingVoucherLine.create({
          data: {
            voucherId: voucher.id,
            accountId: acc120.id,
            currencyCode: 'IQD',
            debit: 0,
            credit: tryLine,
            description: 'Müşteri cari alacak',
          },
        });
      }

      // EmanetTransaction (type='EXIT')
      await tx.customerEmanetTransaction.create({
        data: {
          emanetId: emanet.id,
          type: 'EXIT',
          currency: emanet.currency,
          amount: input.amount,
          rateTRY: Number(emanet.entryRate),
          tryEquivalent: +(Number(emanet.entryTRYEquivalent) * (input.amount / currentAmt || 0)).toFixed(4),
          customerId: emanet.customerId,
          cashAccountId: input.exitMethod === 'CASH' ? input.cashAccountId ?? null : null,
          description,
          createdBy: userId,
        },
      });

      return tx.customerEmanet.update({
        where: { id: emanet.id },
        data: {
          currentAmount: isFullClose ? 0 : newCurrent,
          status: newStatus,
          closedAt: isFullClose ? new Date() : null,
          closedBy: isFullClose ? userId : null,
          closedReason: isFullClose ? description : null,
          currentTRYEquivalent: isFullClose
            ? 0
            : +(Number(emanet.entryTRYEquivalent) * (newCurrent / Number(emanet.initialAmount || 1))).toFixed(4),
        },
      });
    });
  }

  /** Tam iade (tüm bakiyeyi tek seferde kapat). */
  async close(input: EmanetCloseInput, userId: string) {
    const emanet = await this.prisma.customerEmanet.findUnique({ where: { id: input.emanetId } });
    if (!emanet) throw new NotFoundException('Emanet not found');
    const current = Number(emanet.currentAmount);
    if (current <= 0.0001) {
      throw new BadRequestException('Emanet zaten kapalı');
    }
    return this.release(
      {
        emanetId: input.emanetId,
        amount: current,
        rateIQD: input.rateIQD,
        receiptId: input.receiptId,
        cashAccountId: input.cashAccountId,
        description: input.reason ?? 'Tam iade',
      },
      userId,
    );
  }

  /** Manuel düzeltme — kayıp/hasar/sayım farkı için. Negatif değer azaltır. */
  async adjust(input: EmanetAdjustInput, userId: string) {
    const emanet = await this.prisma.customerEmanet.findUnique({ where: { id: input.emanetId } });
    if (!emanet) throw new NotFoundException('Emanet not found');
    if (emanet.status === 'CLOSED' || emanet.status === 'FORFEIT') {
      throw new BadRequestException(`Emanet durumu: ${emanet.status}`);
    }

    const currentAmt = Number(emanet.currentAmount);
    const newCurrent = +(currentAmt + input.amount).toFixed(4);
    if (newCurrent < -0.0001) {
      throw new BadRequestException('Düzeltme sonrası bakiye negatif olamaz');
    }

    const isFullClose = Math.abs(newCurrent) <= 0.0001;
    const newStatus = isFullClose ? 'CLOSED' : 'PARTIAL';
    const tryEq = Math.abs(input.amount) * input.rateIQD;

    return this.prisma.$transaction(async (tx) => {
      await tx.customerEmanetTransaction.create({
        data: {
          emanetId: emanet.id,
          type: 'ADJUST',
          currency: emanet.currency,
          amount: input.amount,
          rateTRY: input.rateIQD,
          tryEquivalent: tryEq,
          customerId: emanet.customerId,
          description: `Düzeltme: ${input.reason}`,
          createdBy: userId,
        },
      });

      return tx.customerEmanet.update({
        where: { id: emanet.id },
        data: {
          currentAmount: isFullClose ? 0 : newCurrent,
          status: newStatus,
          closedAt: isFullClose ? new Date() : null,
          closedBy: isFullClose ? userId : null,
          closedReason: isFullClose ? `Düzeltme: ${input.reason}` : null,
          currentTRYEquivalent: isFullClose ? 0 : newCurrent * input.rateIQD,
        },
      });
    });
  }

  /** Listeleme — branchId/customerId/status/currency filtresi. */
  async list(filter: { branchId?: string; customerId?: string; status?: string; currency?: string }) {
    return this.prisma.customerEmanet.findMany({
      where: {
        deletedAt: null,
        ...(filter.branchId ? { branchId: filter.branchId } : {}),
        ...(filter.customerId ? { customerId: filter.customerId } : {}),
        ...(filter.status ? { status: filter.status } : {}),
        ...(filter.currency ? { currency: filter.currency } : {}),
      },
      orderBy: { openedAt: 'desc' },
      include: { customer: true, branch: true, opener: { select: { id: true, fullName: true, username: true } } },
    });
  }

  async get(id: string) {
    const e = await this.prisma.customerEmanet.findUnique({
      where: { id },
      include: {
        customer: true,
        branch: true,
        opener: { select: { id: true, fullName: true, username: true } },
        closer: { select: { id: true, fullName: true, username: true } },
        transactions: {
          orderBy: { createdAt: 'desc' },
          include: { user: { select: { id: true, fullName: true, username: true } } },
        },
      },
    });
    if (!e) throw new NotFoundException('Emanet not found');
    return e;
  }

  /** Müşteri açık emanetleri ve toplam TRY karşılığı. */
  async summaryByCustomer(customerId: string) {
    const items = await this.prisma.customerEmanet.findMany({
      where: { deletedAt: null, customerId, status: { in: ['OPEN', 'PARTIAL'] } },
      orderBy: { openedAt: 'desc' },
      include: {
        branch: true,
        customer: true,
      },
    });

    // Her kalem için: kalan / başlangıç oranı * başlangıç TRY değeri
    const totalTRY = items.reduce((sum, e) => {
      const ratio = Number(e.currentAmount) / Number(e.initialAmount || 1);
      return sum + Number(e.entryTRYEquivalent) * ratio;
    }, 0);

    return { items, totalTRY };
  }

  /** Şube bazlı özet — kasa emanet durumu raporu için. */
  async branchSummary(branchId: string) {
    const items = await this.prisma.customerEmanet.findMany({
      where: { deletedAt: null, branchId, status: { in: ['OPEN', 'PARTIAL'] } },
    });

    const byCurrency = new Map<string, { count: number; totalAmount: number; totalTRY: number }>();
    let grandTotalTRY = 0;

    for (const e of items) {
      const ratio = Number(e.currentAmount) / Number(e.initialAmount || 1);
      const tryVal = Number(e.entryTRYEquivalent) * ratio;
      const cur = byCurrency.get(e.currency) ?? { count: 0, totalAmount: 0, totalTRY: 0 };
      cur.count += 1;
      cur.totalAmount += Number(e.currentAmount);
      cur.totalTRY += tryVal;
      byCurrency.set(e.currency, cur);
      grandTotalTRY += tryVal;
    }

    return {
      totalCount: items.length,
      grandTotalTRY,
      byCurrency: Array.from(byCurrency.entries()).map(([currency, v]) => ({ currency, ...v })),
    };
  }
}
