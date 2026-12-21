import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type { Prisma, PrismaClient, VezneReceipt } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  BulkTransferToMainInput,
  BanknoteCountInput,
  CreateVezneReceiptInput,
  CorrectVezneReceiptInput,
  CreateVezneTransferInput,
  DraftVezneReceiptInput,
  PostVezneReceiptInput,
  ReceiptType,
  VoidVezneReceiptInput,
} from '@doviz/shared';
import { AuthUser } from '@doviz/shared';
import { RateDifferenceService } from '../exchange-rates/rate-difference.service';
import { OpeningVoucherService } from '../accounting/opening-voucher.service';
import { TaxProfileService } from '../currencies/tax-profile.service';
import {
  startOfDayInBranch,
  endOfDayInBranch,
  isFirstDayOfYearInBranch,
  formatYmd,
} from '../../common/utils/date.util';
import { assertBranchCurrencyCanPay } from '../cash/cash-balance.guard';
import {
  assertBusinessDayOpen,
  assertDrawerCanPay,
  assertDrawerOpen,
  computeDrawerBalances,
  drawerCurrencyFromCode,
  findCurrencyDrawer,
  requireOpenCurrencyDrawer,
  requireOpenDrawer,
} from '../cash/drawer-ops.guard';
import { ComplianceService } from '../compliance/compliance.service';

type CreateReceiptInputWithDrawer = CreateVezneReceiptInput & {
  cashDrawerId?: string;
};
type DraftReceiptInputWithDrawer = DraftVezneReceiptInput & {
  cashDrawerId?: string;
};
type Tx = Omit<
  PrismaClient,
  '$connect' | '$disconnect' | '$on' | '$transaction' | '$use' | '$extends'
>;

/**
 * VezneService — fixes R-15 / R-02 / R-11 / R-03 / R-08 / R-09 (Sets 1 + 2).
 *
 * Every public mutation that touches more than one table is wrapped in
 * `prisma.$transaction`. Receipt numbers come from the atomic
 * VezneReceiptSequence row (R-15). Status lifecycle is DRAFT / POSTED /
 * VOIDED / CORRECTED (R-11). Receipt rows with `customerId` automatically
 * produce a mirrored CustomerMovement (R-03). Corrected/voided receipts are
 * matched by `originalId` and their reverse customer movements are written
 * in the same transaction (R-09). Banknote counts with drift against the
 * system balance produce an ADJUSTMENT receipt + accounting voucher (R-08).
 */
@Injectable()
export class VezneService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rateDifference: RateDifferenceService,
    private readonly openingVoucher: OpeningVoucherService,
    private readonly taxProfile: TaxProfileService,
    @Optional() private readonly compliance?: ComplianceService,
  ) {}

  // ============================================================
  //  R-15 + R-14 — atomic sequence allocation w/ branch timezone
  // ============================================================

  /**
   * Şubenin timezone'unu DB'den çekip start-of-day (local) hesaplar.
   * Cache'lenir (proses başına 1 sorgu yeterli).
   */
  private async getBranch(branchId: string) {
    return this.prisma.branch.findUnique({
      where: { id: branchId },
      select: { id: true, country: true, timezone: true },
    });
  }

  private async assertReceiptCashOutflow(
    tx: Tx,
    receiptType: string,
    branchId: string,
    currencyCode: string,
    tryAmount: number,
    foreignAmount: number,
    drawerId?: string,
  ) {
    if (receiptType === 'BUY') {
      await assertBranchCurrencyCanPay(tx, {
        branchId,
        currencyCode: 'IQD',
        amount: Number(tryAmount),
      });
      const iqdDrawer = await findCurrencyDrawer(tx as never, branchId, 'IQD', false);
      if (iqdDrawer) {
        await assertDrawerCanPay(tx as never, {
          branchId,
          drawerId: iqdDrawer.id,
          currencyCode: 'IQD',
          amount: Number(tryAmount),
        });
      }
    } else if (receiptType === 'SELL') {
      await assertBranchCurrencyCanPay(tx, {
        branchId,
        currencyCode,
        amount: Number(foreignAmount),
      });
      const payDrawer =
        (await findCurrencyDrawer(tx as never, branchId, currencyCode, false)) ??
        (drawerId
          ? await tx.cashDrawer.findFirst({ where: { id: drawerId, deletedAt: null } })
          : null);
      if (payDrawer) {
        await assertDrawerCanPay(tx as never, {
          branchId,
          drawerId: payDrawer.id,
          currencyCode,
          amount: Number(foreignAmount),
        });
      }
    }
  }

  private async assertReceiptTillReady(
    tx: Tx,
    branchId: string,
    drawer: { id: string; status: string; code: string; name: string },
    currencyCode: string,
  ) {
    await assertBusinessDayOpen(tx as never, branchId);
    assertDrawerOpen(drawer);
    if (currencyCode !== 'IQD') {
      await requireOpenCurrencyDrawer(tx as never, branchId, 'IQD');
    }
  }

  /** Fiş dövizi, kodu D-{döviz} olan çekmeceye yazılır. Yanlış çekmece reddedilir. */
  private async resolveReceiptDrawer(
    tx: Tx,
    branchId: string,
    currencyCode: string,
    cashDrawerId?: string,
  ) {
    const matching = await findCurrencyDrawer(tx as never, branchId, currencyCode, false);
    if (!matching) {
      throw new NotFoundException(`${currencyCode} çekmecesi tanımlı değil`);
    }
    if (cashDrawerId && cashDrawerId !== matching.id) {
      const chosen = await tx.cashDrawer.findFirst({
        where: { id: cashDrawerId, branchId, deletedAt: null },
      });
      if (!chosen) throw new BadRequestException('Çekmece bu şubeye ait değil');
      throw new BadRequestException(
        `${currencyCode} fişi ${matching.code} çekmecesinde işlenmelidir`,
      );
    }
    return matching;
  }

  private async allocateReceiptNo(
    tx: Tx,
    branchId: string,
    businessDate: Date,
  ): Promise<string> {
    // Branch timezone'una göre local gün başlangıcını hesapla
    const branch = await tx.branch.findUnique({
      where: { id: branchId },
      select: { code: true, country: true, timezone: true },
    });
    const day = startOfDayInBranch(branch, businessDate);
    const updated = await tx.vezneReceiptSequence.upsert({
      where: { branchId_date: { branchId, date: day } },
      create: { branchId, date: day, lastNumber: 1 },
      update: { lastNumber: { increment: 1 } },
    });
    return `R-${branch?.code ?? 'BR'}-${formatYmd(branch, businessDate)}-${String(updated.lastNumber).padStart(5, '0')}`;
  }

  // ============================================================
  //  R-03 — customer cari integration helpers
  // ============================================================

  /**
   * Müşteri snapshot'ı oluşturur: input'taki alanları öncelikli olarak kullanır,
   * eksikse DB'den çeker (customerId verildiyse). Vezne fiş oluşturma sırasında
   * müşteri telefonu ve kimlik bilgisi fişe snapshot olarak yazılır.
   */
  private async buildCustomerSnapshot(
    tx: Tx,
    input: {
      customerId?: string;
      customerName?: string;
      customerPhone?: string;
      idType?: string;
      idNumber?: string;
    },
  ) {
    const snapshot = {
      customerId: input.customerId ?? null,
      customerName: input.customerName ?? null,
      customerPhone: input.customerPhone ?? null,
      idType: input.idType ?? null,
      idNumber: input.idNumber ?? null,
    };

    if (input.customerId) {
      const customer = await tx.customer.findUnique({
        where: { id: input.customerId },
        select: {
          fullName: true,
          phone: true,
          idType: true,
          idNumber: true,
        },
      });
      if (customer) {
        return {
          customerId: input.customerId,
          customerName: snapshot.customerName ?? customer.fullName,
          customerPhone: snapshot.customerPhone ?? customer.phone,
          idType: snapshot.idType ?? customer.idType,
          idNumber: snapshot.idNumber ?? customer.idNumber,
        };
      }
    }

    return snapshot;
  }

  /**
   * Mirrors a receipt into the customer's ledger.
   *
   * BUY:  müşteri bize yabancı sattı -> biz IQD borçlandık -> müşteri ALACAKLI
   *      → row 1 (IQD): direction='CREDIT', amount=tryAmount (pivot IQD)
   *      → row 2 (foreign): direction='CREDIT', amount=foreignAmount, refType='VEZNE_RECEIPT_FOREIGN'
   *
   * SELL: tersi
   *      → row 1 (IQD): direction='DEBIT', amount=tryAmount (pivot IQD)
   *      → row 2 (foreign): direction='DEBIT'
   *
   * Schema'da direction enum'ı sadece DEBIT/CREDIT olduğundan, foreign
   * tarafı ayrı refType ile işaretlenir. reverse() aşamasında iki satır da
   * DEBIT/CREDIT sign'i ters çevrilerek kompanse edilir.
   *
   * NOT: `tryAmount` kolon adı DB şemasında korunuyor (geriye-uyumluluk) ama
   *       muhasebe anlamı artık IQD pivot değeridir.
   */
  private async createCustomerMovementsForReceipt(
    tx: Tx,
    receipt: VezneReceipt,
    user: AuthUser,
  ) {
    if (!receipt.customerId) return;
    const isBuy = receipt.receiptType === 'BUY';
    const receiptId = receipt.id;

    // 1) IQD (pivot) tarafı — müşterinin bizden IQD alacağı (BUY) / borcu (SELL)
    await tx.customerMovement.create({
      data: {
        branchId: receipt.branchId,
        customerId: receipt.customerId,
        userId: user.id,
        currencyCode: 'IQD',
        direction: isBuy ? 'CREDIT' : 'DEBIT',
        amount: Number(receipt.tryAmount),
        foreignAmount: 0,
        rate: Number(receipt.rate),
        refType: 'VEZNE_RECEIPT',
        refId: receiptId,
        description: isBuy
          ? `VEZNE BUY ${receipt.foreignAmount} ${receipt.currencyCode} @ ${receipt.rate}`
          : `VEZNE SELL ${receipt.foreignAmount} ${receipt.currencyCode} @ ${receipt.rate}`,
      },
    });

    // 2) Yabancı tarafı — müşterinin döviz cinsinden bakiyesi
    //    BUY'da müşteri döviz sattı → döviz bakiyesi azaldı (DEBIT)
    //    SELL'de müşteri döviz aldı → döviz bakiyesi arttı (CREDIT)
    await tx.customerMovement.create({
      data: {
        branchId: receipt.branchId,
        customerId: receipt.customerId,
        userId: user.id,
        currencyCode: receipt.currencyCode,
        direction: isBuy ? 'DEBIT' : 'CREDIT',
        amount: Number(receipt.foreignAmount),
        foreignAmount: Number(receipt.foreignAmount),
        foreignCurrency: receipt.currencyCode,
        rate: Number(receipt.rate),
        refType: 'VEZNE_RECEIPT_FOREIGN',
        refId: receiptId,
        description: isBuy
          ? `Müşteri döviz pozisyonu azaldı (BUY) ${receipt.foreignAmount} ${receipt.currencyCode}`
          : `Müşteri döviz pozisyonu arttı (SELL) ${receipt.foreignAmount} ${receipt.currencyCode}`,
      },
    });
  }

  /**
   * R-09: Reverse all customer movements linked to this receipt
   * (matched by refId=receipt.id — covers both TRY and foreign rows).
   */
  private async reverseCustomerMovementsForReceipt(
    tx: Tx,
    receipt: VezneReceipt,
    user: AuthUser,
    reasonPrefix: 'DÜZELTME' | 'İPTAL',
  ) {
    if (!receipt.customerId) return;
    const linked = await tx.customerMovement.findMany({
      where: {
        refId: receipt.id,
        deletedAt: null,
        refType: { in: ['VEZNE_RECEIPT', 'VEZNE_RECEIPT_FOREIGN'] },
      },
    });
    for (const m of linked) {
      const revDirection = m.direction === 'CREDIT' ? 'DEBIT' : 'CREDIT';
      await tx.customerMovement.create({
        data: {
          branchId: m.branchId,
          customerId: m.customerId,
          userId: user.id,
          currencyCode: m.currencyCode,
          direction: revDirection,
          amount: Number(m.amount),
          foreignAmount: Number(m.foreignAmount),
          foreignCurrency: m.foreignCurrency,
          rate: m.rate ? Number(m.rate) : null,
          refType: `${m.refType}_REVERSE`,
          refId: receipt.id,
          description: `${reasonPrefix}: ${m.description ?? ''}`,
        },
      });
    }
  }

  // ============================================================
  //  R-02 — atomic createReceipt (also R-03)
  // ============================================================

  /**
   * Gönderim masrafı hesabı.
   * feeIncluded=false (haricen): fee = feeFixed + amount * feePercent/100
   * feeIncluded=true  (içinden): fee = feeFixed + amount * feePercent/(100+feePercent)
   * baseAmount: IQD pivot (tryAmount) üzerinden hesaplanır.
   */
  private computeReceiptFee(
    baseAmount: number,
    feeFixed: number,
    feePercent: number,
    feeIncluded: boolean,
  ): number {
    if (feeFixed <= 0 && feePercent <= 0) return 0;
    if (!feeIncluded) {
      return +((feeFixed + (baseAmount * feePercent) / 100).toFixed(4));
    }
    const pct = (baseAmount * feePercent) / (100 + feePercent);
    return +((feeFixed + pct).toFixed(4));
  }

  /**
   * Masraf > 0 ise komisyon geliri voucher + IQD kasa hareketi yazar.
   * Haricen: kasaya ekstra giriş (debit). İçinden: satış satırından ayrışır
   * (ana voucher zaten tryAmount yazar; fee ayrı 600 gelir satırı olarak kaydedilir).
   */
  private async postFeeVoucherAndCash(
    tx: Tx,
    receipt: VezneReceipt,
    user: AuthUser,
    feeTotal: number,
  ): Promise<void> {
    if (feeTotal <= 0) return;

    const cashAcc = await tx.accountingAccount.findUnique({ where: { code: '100' } });
    const feeAcc =
      (await tx.accountingAccount.findUnique({ where: { code: '602' } })) ??
      (await tx.accountingAccount.findUnique({ where: { code: '600' } }));
    if (!cashAcc || !feeAcc) return;

    const iqdAccount = await this.findOrCreateCashAccount(
      tx,
      receipt.branchId,
      'IQD',
      `Ana Kasa IQD (auto)`,
    );

    // Haricen: müşteriden ekstra IQD alındı → kasa debit
    // İçinden: tutar zaten tryAmount içinde; kasa hareketi ana kayıtta yazıldı,
    // burada sadece muhasebe ayrıştırması (komisyon geliri) yapılır.
    const feeIncluded = Boolean(receipt.feeIncluded);
    if (!feeIncluded) {
      const iqdDrawer = await findCurrencyDrawer(tx as never, receipt.branchId, 'IQD', false);
      await tx.cashTransaction.create({
        data: {
          branchId: receipt.branchId,
          cashAccountId: iqdAccount.id,
          cashDrawerId: iqdDrawer?.id ?? receipt.cashDrawerId,
          currencyCode: 'IQD',
          debit: feeTotal,
          credit: 0,
          description: `Vezne masraf #${receipt.receiptNo} (haricen)`,
          refType: 'VEZNE_FEE',
          refId: receipt.id,
          txnDate: receipt.postedAt ?? new Date(),
        },
      });
    }

    const voucherNo = await this.nextVoucherNo(tx, receipt.branchId);
    await tx.accountingVoucher.create({
      data: {
        branchId: receipt.branchId,
        voucherNo,
        voucherType: 'NORMAL',
        voucherDate: receipt.postedAt ?? new Date(),
        description: `Vezne masraf ${receipt.receiptNo} — ${feeIncluded ? 'içinden' : 'haricen'} (alınan ${feeTotal})`,
        totalDebit: feeTotal,
        totalCredit: feeTotal,
        userId: user.id,
        postedAt: new Date(),
        lines: {
          create: [
            {
              accountId: cashAcc.id,
              currencyCode: 'IQD',
              debit: feeTotal,
              credit: 0,
              description: `Vezne #${receipt.receiptNo} masraf kasa`,
            },
            {
              accountId: feeAcc.id,
              currencyCode: 'IQD',
              debit: 0,
              credit: feeTotal,
              description: `Vezne #${receipt.receiptNo} komisyon geliri`,
            },
          ],
        },
      },
    });
  }

  async createReceipt(input: CreateVezneReceiptInput, user: AuthUser) {
    if (input.tryAmount <= 0 || input.foreignAmount <= 0 || input.rate <= 0) {
      throw new BadRequestException('Amounts and rate must be positive');
    }
    if (['USD', 'EUR', 'GBP'].includes(input.currencyCode) && Number(input.rate) < 100) {
      throw new BadRequestException(
        `${input.currencyCode} kuru IQD piyasasına uymuyor (${input.rate}). Önce şube kurunu güncelleyin.`,
      );
    }
    if (this.compliance) {
      await this.compliance.assertPartyAllowed({
        names: [input.customerName],
        iqdAmount: Number(input.tryAmount),
        idType: input.idType,
        idNumber: input.idNumber,
        customerId: input.customerId,
      });
    }
    return this.prisma.$transaction(async (tx) => {
      const drawer = await this.resolveReceiptDrawer(
        tx,
        input.branchId,
        input.currencyCode,
        input.cashDrawerId,
      );
      await this.assertReceiptTillReady(tx, input.branchId, drawer, input.currencyCode);

      await this.assertReceiptCashOutflow(
        tx,
        input.receiptType,
        input.branchId,
        input.currencyCode,
        Number(input.tryAmount),
        Number(input.foreignAmount),
        drawer.id,
      );
      // R-04: yılın ilk günü + ilk POSTED fiş → otomatik açılış fişi
      await this.openingVoucher.ensureOpeningVoucher(
        tx,
        input.branchId,
        new Date(),
        { ...user, id: user.id } as AuthUser,
      );

      const feeFixed = Number(input.feeFixed ?? 0);
      const feePercent = Number(input.feePercent ?? 0);
      const feeIncluded = Boolean(input.feeIncluded ?? false);
      const feeExpected =
        input.feeExpected !== undefined && input.feeExpected !== null
          ? Number(input.feeExpected)
          : this.computeReceiptFee(input.tryAmount, feeFixed, feePercent, feeIncluded);
      const feeTotal =
        input.feeTotal !== undefined && input.feeTotal !== null
          ? Number(input.feeTotal)
          : feeExpected;

      const receiptNo = await this.allocateReceiptNo(tx, input.branchId, new Date());
      const customerSnapshot = await this.buildCustomerSnapshot(tx, {
        customerId: input.customerId,
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        idType: input.idType,
        idNumber: input.idNumber,
      });
      const receipt = await tx.vezneReceipt.create({
        data: {
          branchId: input.branchId,
          cashDrawerId: drawer.id,
          userId: user.id,
          receiptNo,
          receiptType: input.receiptType as ReceiptType,
          currencyCode: input.currencyCode,
          foreignAmount: input.foreignAmount,
          rate: input.rate,
          tryAmount: input.tryAmount,
          customerId: customerSnapshot.customerId,
          customerName: customerSnapshot.customerName,
          customerPhone: customerSnapshot.customerPhone,
          idType: customerSnapshot.idType,
          idNumber: customerSnapshot.idNumber,
          feeIncluded,
          feePercent,
          feeFixed,
          feeExpected,
          feeTotal,
          description: input.description,
          status: 'POSTED',
          postedAt: new Date(),
        },
      });
      await this.createCustomerMovementsForReceipt(tx, receipt, user);

      // BUG FIX (P0): ana kasa + ana muhasebe fişi (her BUY/SELL için zorunlu).
      // Önce R-07 + R-06 yan etkileri çalışsın; ana kayıt onlardan sonra
      // yazılır ki R-09 ters çevirme sırasında description içinde receiptNo
      // ile eşleşen ana voucher'lar da bulunup tersine çevrilebilsin.
      await this.taxProfile.computeAndPost(
        tx,
        {
          id: receipt.id,
          branchId: receipt.branchId,
          currencyCode: receipt.currencyCode,
          tryAmount: Number(receipt.tryAmount),
          taxCountry: input.taxCountry,
          taxExempted: input.taxExempted,
        },
        user,
      );

      // R-06: kur farkı muhasebesi (kapanış kuru varsa)
      await this.applyRateDifference(tx, receipt, user);

      // BUG FIX (P0): ana kasa + ana muhasebe fişi.
      await this.postMainVoucherAndCash(
        tx,
        receipt,
        user,
        Number(receipt.tryAmount),
        Number(receipt.foreignAmount),
      );

      // Gönderim masrafı (içinden / haricen)
      await this.postFeeVoucherAndCash(tx, receipt, user, feeTotal);

      return receipt;
    });
  }

  /**
   * BUG FIX (P0): Ana vezne fişinin muhasebe ve kasa yansımaları.
   *
   * R-02 kapsamında her BUY/SELL POSTED fişi için iki kayıt üretir:
   *   1) CashTransaction × 2 (TRY + foreign) — kasa hareketi
   *   2) AccountingVoucher (VoucherType=VEZNE_DEGIL; "NORMAL", kind semantiği
   *      description içinde "Vezne #<no>") — 100 KASA ↔ 600 SATIŞ (TRY-only balanced)
   *
   * Neden ayrı voucher: R-06/R-07 kendi voucher'larını yazar (kur farkı, vergi).
   * Bunlar ayrı NORMAL voucher'lardır ve R-09 reverseAccountingForReceipt
   * description içinde fiş no'yu arayarak hepsini tersine çevirir — bu yüzden
   * ana voucher'ın description'ı da receiptNo'yu içermelidir.
   */
  private async postMainVoucherAndCash(
    tx: Tx,
    receipt: VezneReceipt,
    user: AuthUser,
    tryAmount: number,
    foreignAmount: number,
  ): Promise<void> {
    const isBuy = receipt.receiptType === 'BUY';

    // (1) CashTransaction — IQD (pivot) + foreign
    const iqdAccount = await this.findOrCreateCashAccount(
      tx,
      receipt.branchId,
      'IQD',
      `Ana Kasa IQD (auto)`,
    );
    const foreignAccount = await this.findOrCreateCashAccount(
      tx,
      receipt.branchId,
      receipt.currencyCode,
      `Ana Kasa ${receipt.currencyCode} (auto)`,
    );

    // BUY: IQD kasadan çıkar (credit), foreign kasaya girer (debit)
    // SELL: IQD kasaya girer (debit), foreign kasadan çıkar (credit)
    await this.assertReceiptCashOutflow(
      tx,
      receipt.receiptType,
      receipt.branchId,
      receipt.currencyCode,
      tryAmount,
      foreignAmount,
      receipt.cashDrawerId,
    );
    const iqdDrawer = await findCurrencyDrawer(tx as never, receipt.branchId, 'IQD', false);
    const foreignDrawer =
      (await findCurrencyDrawer(tx as never, receipt.branchId, receipt.currencyCode, false)) ??
      (await tx.cashDrawer.findFirst({
        where: { id: receipt.cashDrawerId, deletedAt: null },
      }));
    await tx.cashTransaction.createMany({
      data: [
        {
          branchId: receipt.branchId,
          cashAccountId: iqdAccount.id,
          cashDrawerId: iqdDrawer?.id ?? receipt.cashDrawerId,
          currencyCode: 'IQD',
          debit: isBuy ? 0 : tryAmount,
          credit: isBuy ? tryAmount : 0,
          description: `Vezne ${receipt.receiptType} #${receipt.receiptNo} (IQD)`,
          refType: 'VEZNE_RECEIPT',
          refId: receipt.id,
          txnDate: receipt.postedAt ?? new Date(),
        },
        {
          branchId: receipt.branchId,
          cashAccountId: foreignAccount.id,
          cashDrawerId: foreignDrawer?.id ?? receipt.cashDrawerId,
          currencyCode: receipt.currencyCode,
          debit: isBuy ? foreignAmount : 0,
          credit: isBuy ? 0 : foreignAmount,
          description: `Vezne ${receipt.receiptType} #${receipt.receiptNo} (${receipt.currencyCode})`,
          refType: 'VEZNE_RECEIPT_FOREIGN',
          refId: receipt.id,
          txnDate: receipt.postedAt ?? new Date(),
        },
      ],
    });

    // (2) Ana muhasebe fişi — IQD-only balanced (100 KASA ↔ 600 SATIŞ)
    // Açıklama: Vezne fişinin muhasebe yansıması kasadaki para hareketini
    // gelir tablosuna aktarır. Kur farkı (R-06) ve vergi (R-07) ayrı voucher.
    const cashAcc = await tx.accountingAccount.findUnique({
      where: { code: '100' },
    });
    const salesAcc = await tx.accountingAccount.findUnique({
      where: { code: '600' },
    });
    if (!cashAcc || !salesAcc) {
      // chart of accounts seed edilmemişse ana fişi yazma — ama cash hareketi
      // yine de yazıldı; admin console'dan accounts eklenmeli.
      return;
    }

    const voucherNo = await this.nextVoucherNo(tx, receipt.branchId);
    const description = `Vezne fişi ${receipt.receiptNo} ${receipt.receiptType} ${foreignAmount} ${receipt.currencyCode} @ ${Number(receipt.rate)} — ana kayıt`;
    // Açıklamada fiş no geçtiği için R-09 reverseAccountingForReceipt bunu
    // "fiş <receiptNo>" filtresiyle bulur ve ters çevirir.
    const cashLineDescription = `Vezne #${receipt.receiptNo} (${receipt.receiptType}) kasa`;
    const salesLineDescription = `Vezne #${receipt.receiptNo} (${receipt.receiptType}) satış`;

    // BUY:  600 borç (IQD), 100 alacak (IQD)  → IQD kasadan çıkar, gelir doğar
    // SELL: 100 borç (IQD), 600 alacak (IQD)  → IQD kasaya girer, gelir doğar
    const cashSide = isBuy ? 'credit' : 'debit';
    const salesSide = isBuy ? 'debit' : 'credit';

    await tx.accountingVoucher.create({
      data: {
        branchId: receipt.branchId,
        voucherNo,
        voucherType: 'NORMAL',
        voucherDate: receipt.postedAt ?? new Date(),
        description,
        totalDebit: tryAmount,
        totalCredit: tryAmount,
        userId: user.id,
        postedAt: new Date(),
        lines: {
          create: [
            {
              accountId: cashAcc.id,
              currencyCode: 'IQD',
              debit: cashSide === 'debit' ? tryAmount : 0,
              credit: cashSide === 'credit' ? tryAmount : 0,
              description: cashLineDescription,
            },
            {
              accountId: salesAcc.id,
              currencyCode: 'IQD',
              debit: salesSide === 'debit' ? tryAmount : 0,
              credit: salesSide === 'credit' ? tryAmount : 0,
              description: salesLineDescription,
            },
          ],
        },
      },
    });
  }

  /**
   * BUG FIX (P0): Branch + currency başına CashAccount find-or-create.
   * Şubenin IQD kasası zaten seed ile vardır. Döviz (USD, EUR, ...) için
   * otomatik olarak Kxx-XX formatında hesap açarız.
   */
  private async findOrCreateCashAccount(
    tx: Tx,
    branchId: string,
    currencyCode: string,
    fallbackName: string,
  ): Promise<{ id: string }> {
    const existing = await tx.cashAccount.findFirst({
      where: { branchId, currencyCode, deletedAt: null },
      select: { id: true },
    });
    if (existing) return existing;

    const count = await tx.cashAccount.count({
      where: { branchId, deletedAt: null },
    });
    const code = `K-${currencyCode}-${String(count + 1).padStart(2, '0')}`;
    return tx.cashAccount.create({
      data: {
        branchId,
        code,
        name: fallbackName,
        currencyCode,
        active: true,
      },
      select: { id: true },
    });
  }

  /**
   * BUG FIX (P0): Branş için sıralı voucherNo üretir.
   * banknoteCount içinde ad-hoc yazılmış versiyonun generic karşılığı.
   */
  private async nextVoucherNo(tx: Tx, branchId: string): Promise<string> {
    const today = new Date();
    const ymd = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`;
    const count = await tx.accountingVoucher.count({
      where: {
        branchId,
        createdAt: { gte: new Date(today.setHours(0, 0, 0, 0)) },
      },
    });
    return `V-${ymd}-${String(count + 1).padStart(5, '0')}`;
  }

  // ============================================================
  //  R-06 — kur farkı muhasebe helper
  // ============================================================

  /**
   * Kapanış kurunu DB'den çek ve R-06 voucher'ı oluştur (tx içinde).
   */
  private async applyRateDifference(
    tx: Tx,
    receipt: VezneReceipt,
    user: AuthUser,
  ) {
    // R-14: branch timezone'una göre bugünün aralığı
    const branch = await tx.branch.findUnique({
      where: { id: receipt.branchId },
      select: { country: true, timezone: true },
    });
    const today = startOfDayInBranch(branch, new Date());
    const tomorrow = endOfDayInBranch(branch, new Date());
    const closingBuy = await tx.exchangeRate.findFirst({
      where: {
        branchId: receipt.branchId,
        currencyCode: receipt.currencyCode,
        rateType: 'CLOSING',
        effectiveAt: { gte: today, lte: tomorrow },
        deletedAt: null,
      },
      orderBy: { effectiveAt: 'desc' },
    });
    const closingSell = await tx.exchangeRate.findFirst({
      where: {
        branchId: receipt.branchId,
        currencyCode: receipt.currencyCode,
        rateType: 'CLOSING',
        effectiveAt: { gte: today, lte: tomorrow },
        deletedAt: null,
      },
      orderBy: { effectiveAt: 'desc' },
    });
    await this.rateDifference.computeAndPost(
      tx,
      receipt,
      user,
      closingBuy ? Number(closingBuy.buyRate) : null,
      closingSell ? Number(closingSell.sellRate) : null,
    );
  }

  /**
   * Bu fiş için önceden oluşturulmuş R-06 ve R-07 voucher'ları ters çevirir
   * (R-09). Description içinde fiş ID'si geçer.
   */
  private async reverseAccountingForReceipt(
    tx: Tx,
    receipt: VezneReceipt,
    user: AuthUser,
    reasonPrefix: 'DÜZELTME' | 'İPTAL',
  ) {
    // R-06 voucher: description içinde "fiş <receiptNo>" geçer
    const vouchers = await tx.accountingVoucher.findMany({
      where: {
        branchId: receipt.branchId,
        deletedAt: null,
        description: { contains: receipt.receiptNo },
        voucherType: 'NORMAL',
      },
      include: { lines: true },
    });
    for (const v of vouchers) {
      const absTotal = Number(v.totalDebit);
      if (absTotal === 0) continue;
      const newNo = `${v.voucherNo}-REV-${reasonPrefix === 'İPTAL' ? 'V' : 'C'}`;
      await tx.accountingVoucher.create({
        data: {
          branchId: v.branchId,
          voucherNo: newNo,
          voucherType: 'CORRECTION',
          voucherDate: new Date(),
          description: `${reasonPrefix}: ${v.description}`,
          totalDebit: Number(v.totalCredit),
          totalCredit: Number(v.totalDebit),
          userId: user.id,
          postedAt: new Date(),
          lines: {
            create: v.lines.map((line) => ({
              accountId: line.accountId,
              currencyCode: line.currencyCode,
              debit: Number(line.credit),
              credit: Number(line.debit),
              description: `${reasonPrefix}: ${line.description ?? ''}`,
            })),
          },
        },
      });
      // Eski voucher'ı soft-delete
      await tx.accountingVoucher.update({
        where: { id: v.id },
        data: { deletedAt: new Date() },
      });
    }
  }

  // ============================================================
  //  R-11 — draft / post lifecycle (also R-03)
  // ============================================================

  async draftReceipt(input: DraftVezneReceiptInput, user: AuthUser) {
    if (input.tryAmount <= 0 || input.foreignAmount <= 0 || input.rate <= 0) {
      throw new BadRequestException('Amounts and rate must be positive');
    }
    if (this.compliance) {
      await this.compliance.assertPartyAllowed({
        names: [input.customerName],
        iqdAmount: Number(input.tryAmount),
        idType: input.idType,
        idNumber: input.idNumber,
        customerId: input.customerId,
      });
    }
    return this.prisma.$transaction(async (tx) => {
      const drawer = await this.resolveReceiptDrawer(
        tx,
        input.branchId,
        input.currencyCode,
        input.cashDrawerId,
      );
      await this.assertReceiptTillReady(tx, input.branchId, drawer, input.currencyCode);
      const receiptNo = await this.allocateReceiptNo(tx, input.branchId, new Date());
      const customerSnapshot = await this.buildCustomerSnapshot(tx, {
        customerId: input.customerId,
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        idType: input.idType,
        idNumber: input.idNumber,
      });
      const receipt = await tx.vezneReceipt.create({
        data: {
          branchId: input.branchId,
          cashDrawerId: drawer.id,
          userId: user.id,
          receiptNo,
          receiptType: input.receiptType as ReceiptType,
          currencyCode: input.currencyCode,
          foreignAmount: input.foreignAmount,
          rate: input.rate,
          tryAmount: input.tryAmount,
          customerId: customerSnapshot.customerId,
          customerName: customerSnapshot.customerName,
          customerPhone: customerSnapshot.customerPhone,
          idType: customerSnapshot.idType,
          idNumber: customerSnapshot.idNumber,
          feeIncluded: Boolean(input.feeIncluded ?? false),
          feePercent: Number(input.feePercent ?? 0),
          feeFixed: Number(input.feeFixed ?? 0),
          feeExpected: Number(
            input.feeExpected ??
              this.computeReceiptFee(
                input.tryAmount,
                Number(input.feeFixed ?? 0),
                Number(input.feePercent ?? 0),
                Boolean(input.feeIncluded ?? false),
              ),
          ),
          feeTotal: Number(
            input.feeTotal ??
              input.feeExpected ??
              this.computeReceiptFee(
                input.tryAmount,
                Number(input.feeFixed ?? 0),
                Number(input.feePercent ?? 0),
                Boolean(input.feeIncluded ?? false),
              ),
          ),
          description: input.description,
          status: 'DRAFT',
        },
      });
      // R-03: draft -> no customer movement yet (muhasebeleşmemiz lazım)
      return receipt;
    });
  }

  async postReceipt(input: PostVezneReceiptInput) {
    return this.prisma.$transaction(async (tx) => {
      const r = await tx.vezneReceipt.findFirst({
        where: { id: input.receiptId, deletedAt: null },
      });
      if (!r) throw new NotFoundException('Receipt not found');
      if (r.status === 'POSTED') return r;
      if (r.status !== 'DRAFT') {
        throw new BadRequestException(
          `Only DRAFT receipts can be posted (current: ${r.status})`,
        );
      }
      if (this.compliance) {
        await this.compliance.assertPartyAllowed({
          names: [r.customerName],
          iqdAmount: Number(r.tryAmount),
          idType: r.idType,
          idNumber: r.idNumber,
          customerId: r.customerId,
        });
      }
      // R-17: Draft'tan POSTED'a geçerken tryAmount'ı yeniden hesapla (IQD pivot).
      // Draft oluşturulduktan sonra kur değişmiş olabilir; bu adım muhasebe
      // tutarının güncel kura göre yazılmasını garanti eder.
      const recomputedTry = round4(Number(r.foreignAmount) * Number(r.rate));
      const drawer = await this.resolveReceiptDrawer(
        tx,
        r.branchId,
        r.currencyCode,
        r.cashDrawerId,
      );
      await this.assertReceiptTillReady(tx, r.branchId, drawer, r.currencyCode);
      await this.assertReceiptCashOutflow(
        tx,
        r.receiptType,
        r.branchId,
        r.currencyCode,
        recomputedTry,
        Number(r.foreignAmount),
        r.cashDrawerId,
      );
      const updated = await tx.vezneReceipt.update({
        where: { id: r.id },
        data: { status: 'POSTED', postedAt: new Date(), tryAmount: recomputedTry },
      });
      const user: AuthUser = { id: updated.userId } as AuthUser;
      await this.createCustomerMovementsForReceipt(tx, updated, user);
      // R-07 + R-06 post sonrası
      await this.taxProfile.computeAndPost(
        tx,
        {
          id: updated.id,
          branchId: updated.branchId,
          currencyCode: updated.currencyCode,
          tryAmount: Number(updated.tryAmount),
        },
        user,
      );
      await this.applyRateDifference(tx, updated, user);
      // BUG FIX (P0): draft→POSTED akışında da ana kasa + ana voucher üret.
      await this.postMainVoucherAndCash(
        tx,
        updated,
        user,
        Number(updated.tryAmount),
        Number(updated.foreignAmount),
      );
      await this.postFeeVoucherAndCash(tx, updated, user, Number(updated.feeTotal));
      return updated;
    });
  }

  // ============================================================
  //  R-09 — correct (ters cash + ters customer)
  // ============================================================

  async correctReceipt(input: CorrectVezneReceiptInput, user: AuthUser) {
    return this.prisma.$transaction(async (tx) => {
      const original = await tx.vezneReceipt.findFirst({
        where: { id: input.receiptId, deletedAt: null },
      });
      if (!original) throw new NotFoundException('Receipt not found');
      if (original.status === 'CORRECTED') {
        throw new BadRequestException('Already corrected');
      }
      if (original.status === 'VOIDED') {
        throw new BadRequestException('Cannot correct a voided receipt');
      }
      const drawer = await tx.cashDrawer.findFirst({
        where: { id: original.cashDrawerId, deletedAt: null },
      });
      if (!drawer) throw new NotFoundException('Cash drawer not found');
      await this.assertReceiptTillReady(tx, original.branchId, drawer, original.currencyCode);

      // R-09: eski customer hareketlerini ters çevir
      await this.reverseCustomerMovementsForReceipt(
        tx,
        original,
        user,
        'DÜZELTME',
      );
      // R-09 + R-06/R-07: R-06 kur farkı ve R-07 vergi voucher'larını ters çevir
      await this.reverseAccountingForReceipt(tx, original, user, 'DÜZELTME');

      const reverseReceiptNo = await this.allocateReceiptNo(
        tx,
        original.branchId,
        new Date(),
      );
      const reverseType =
        original.receiptType === 'BUY' ? 'SELL' : ('BUY' as ReceiptType);
      const reverse = await tx.vezneReceipt.create({
        data: {
          branchId: original.branchId,
          cashDrawerId: original.cashDrawerId,
          userId: user.id,
          receiptNo: reverseReceiptNo,
          receiptType: reverseType,
          currencyCode: original.currencyCode,
          foreignAmount: original.foreignAmount,
          rate: original.rate,
          tryAmount: original.tryAmount,
          customerId: original.customerId,
          customerName: original.customerName,
          customerPhone: original.customerPhone,
          idType: original.idType,
          idNumber: original.idNumber,
          originalId: original.id,
          correctionReason: input.reason,
          description: `Düzeltme (ters): ${input.reason}`,
        },
      });
      // R-03: ters fiş için de cari hareket oluştur (ters yön)
      await this.createCustomerMovementsForReceipt(tx, reverse, user);

      const updatedOriginal = await tx.vezneReceipt.update({
        where: { id: original.id },
        data: { status: 'CORRECTED', correctionReason: input.reason },
      });

      if (input.foreignAmount || input.rate || input.tryAmount) {
        const correctedNo = await this.allocateReceiptNo(
          tx,
          original.branchId,
          new Date(),
        );
        const corrected = await tx.vezneReceipt.create({
          data: {
            branchId: original.branchId,
            cashDrawerId: original.cashDrawerId,
            userId: user.id,
            receiptNo: correctedNo,
            receiptType: original.receiptType,
            currencyCode: original.currencyCode,
            foreignAmount: input.foreignAmount ?? Number(original.foreignAmount),
            rate: input.rate ?? Number(original.rate),
            tryAmount: input.tryAmount ?? Number(original.tryAmount),
            customerId: original.customerId,
            customerName: original.customerName,
            customerPhone: original.customerPhone,
            idType: original.idType,
            idNumber: original.idNumber,
            originalId: original.id,
            correctionReason: input.reason,
            description: `Düzeltilmiş: ${input.reason}`,
          },
        });
        // R-03: düzeltilmiş fiş için yeni cari hareket
        await this.createCustomerMovementsForReceipt(tx, corrected, user);

        // R-06 + R-07 + ana muhasebe: düzeltilmiş fiş de yeni bir işlem olduğu
        // için vergi, kur farkı ve ana kasa/voucher yansımaları gerekli.
        // (Reversed/reverse fiş zaten ters customerMovement + ters voucher üretmişti.)
        await this.taxProfile.computeAndPost(
          tx,
          {
            id: corrected.id,
            branchId: corrected.branchId,
            currencyCode: corrected.currencyCode,
            tryAmount: Number(corrected.tryAmount),
          },
          user,
        );
        await this.applyRateDifference(tx, corrected, user);
        await this.postMainVoucherAndCash(
          tx,
          corrected,
          user,
          Number(corrected.tryAmount),
          Number(corrected.foreignAmount),
        );
        return { reversed: reverse, original: updatedOriginal, corrected };
      }
      return { reversed: reverse, original: updatedOriginal };
    });
  }

  // ============================================================
  //  R-11 — void (ters cash + ters customer)
  // ============================================================

  async voidReceipt(input: VoidVezneReceiptInput, user: AuthUser) {
    if (!input.reason || input.reason.trim().length < 3) {
      throw new BadRequestException('Void reason is required (min 3 chars)');
    }
    return this.prisma.$transaction(async (tx) => {
      const original = await tx.vezneReceipt.findFirst({
        where: { id: input.receiptId, deletedAt: null },
      });
      if (!original) throw new NotFoundException('Receipt not found');
      if (original.status === 'VOIDED') {
        throw new BadRequestException('Already voided');
      }
      if (original.status === 'CORRECTED') {
        throw new BadRequestException(
          'Cannot void a corrected receipt — its reverse already exists',
        );
      }
      const drawer = await tx.cashDrawer.findFirst({
        where: { id: original.cashDrawerId, deletedAt: null },
      });
      if (!drawer) throw new NotFoundException('Cash drawer not found');
      await this.assertReceiptTillReady(tx, original.branchId, drawer, original.currencyCode);

      // R-09: eski customer hareketlerini ters çevir
      await this.reverseCustomerMovementsForReceipt(tx, original, user, 'İPTAL');
      // R-09 + R-06/R-07: R-06 kur farkı ve R-07 vergi voucher'larını ters çevir
      await this.reverseAccountingForReceipt(tx, original, user, 'İPTAL');

      const reverseReceiptNo = await this.allocateReceiptNo(
        tx,
        original.branchId,
        new Date(),
      );
      const reverseType =
        original.receiptType === 'BUY' ? 'SELL' : ('BUY' as ReceiptType);
      const reverse = await tx.vezneReceipt.create({
        data: {
          branchId: original.branchId,
          cashDrawerId: original.cashDrawerId,
          userId: user.id,
          receiptNo: reverseReceiptNo,
          receiptType: reverseType,
          currencyCode: original.currencyCode,
          foreignAmount: original.foreignAmount,
          rate: original.rate,
          tryAmount: original.tryAmount,
          customerId: original.customerId,
          customerName: original.customerName,
          customerPhone: original.customerPhone,
          idType: original.idType,
          idNumber: original.idNumber,
          originalId: original.id,
          correctionReason: `VOID: ${input.reason}`,
          description: `İptal fişi: ${input.reason}`,
        },
      });
      // R-03: ters fişin de cari hareketi oluşur (ters yön)
      await this.createCustomerMovementsForReceipt(tx, reverse, user);

      const voided = await tx.vezneReceipt.update({
        where: { id: original.id },
        data: { status: 'VOIDED', voidReason: input.reason },
      });
      return voided;
    });
  }

  // ============================================================
  //                       List receipts
  // ============================================================

  async listReceipts(params: {
    branchId?: string;
    userId?: string;
    currencyCode?: string;
    receiptType?: ReceiptType;
    status?: string;
    startDate?: Date;
    endDate?: Date;
    page?: number;
    pageSize?: number;
  }) {
    const {
      branchId,
      userId,
      currencyCode,
      receiptType,
      status,
      startDate,
      endDate,
      page = 1,
      pageSize = 50,
    } = params;
    const where: Prisma.VezneReceiptWhereInput = {
      deletedAt: null,
      ...(branchId ? { branchId } : {}),
      ...(userId ? { userId } : {}),
      ...(currencyCode ? { currencyCode } : {}),
      ...(receiptType ? { receiptType } : {}),
      ...(status ? { status: status as Prisma.EnumReceiptStatusFilter['equals'] } : {}),
      ...(startDate || endDate
        ? {
            receiptDate: {
              ...(startDate ? { gte: startDate } : {}),
              ...(endDate ? { lte: endDate } : {}),
            },
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.vezneReceipt.findMany({
        where,
        include: {
          user: { select: { id: true, username: true, fullName: true } },
          cashDrawer: { select: { id: true, code: true, name: true } },
          currency: true,
          customer: { select: { id: true, fullName: true } },
        },
        orderBy: { receiptDate: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.vezneReceipt.count({ where }),
    ]);
    return { items, total, page, pageSize };
  }

  // ============================================================
  //                       Transfers (R-02)
  // ============================================================

  async createTransfer(input: CreateVezneTransferInput, user: AuthUser) {
    if (!input.toCashDrawerId) {
      throw new BadRequestException('Hedef çekmece zorunludur');
    }
    if (input.fromCashDrawerId === input.toCashDrawerId) {
      throw new BadRequestException(
        'Source and target drawers cannot be the same',
      );
    }
    return this.prisma.$transaction(async (tx) => {
      await assertBusinessDayOpen(tx as never, input.branchId);
      const fromDrawer = await requireOpenDrawer(tx as never, input.fromCashDrawerId, input.branchId);
      const toDrawer = await requireOpenDrawer(tx as never, input.toCashDrawerId, input.branchId);
      const amount = Number(input.amount);
      await assertDrawerCanPay(tx as never, {
        branchId: input.branchId,
        drawerId: fromDrawer.id,
        currencyCode: input.currencyCode,
        amount,
      });
      const cashAccount = await tx.cashAccount.findFirst({
        where: {
          branchId: input.branchId,
          currencyCode: input.currencyCode,
          deletedAt: null,
        },
      });
      if (!cashAccount) {
        throw new BadRequestException(`${input.currencyCode} kasa hesabı tanımlı değil`);
      }
      await assertBranchCurrencyCanPay(tx, {
        branchId: input.branchId,
        currencyCode: input.currencyCode,
        amount,
      });

      const transfer = await tx.vezneTransfer.create({
        data: {
          branchId: input.branchId,
          fromDrawerId: fromDrawer.id,
          toDrawerId: toDrawer.id,
          currencyCode: input.currencyCode,
          amount: input.amount,
          description: input.description,
          userId: user.id,
        },
      });

      const label = input.description?.trim()
        ? `Çekmece transferi: ${input.description.trim()}`
        : `Çekmece transferi ${fromDrawer.code} → ${toDrawer.code}`;
      await tx.cashTransaction.create({
        data: {
          branchId: input.branchId,
          cashAccountId: cashAccount.id,
          cashDrawerId: fromDrawer.id,
          currencyCode: input.currencyCode,
          debit: 0,
          credit: amount,
          description: label,
          refType: 'VEZNE_TRANSFER',
          refId: transfer.id,
        },
      });
      await tx.cashTransaction.create({
        data: {
          branchId: input.branchId,
          cashAccountId: cashAccount.id,
          cashDrawerId: toDrawer.id,
          currencyCode: input.currencyCode,
          debit: amount,
          credit: 0,
          description: label,
          refType: 'VEZNE_TRANSFER',
          refId: transfer.id,
        },
      });
      return transfer;
    });
  }

  async correctTransfer(id: string, reason: string, user: AuthUser) {
    return this.prisma.$transaction(async (tx) => {
      const t = await tx.vezneTransfer.findFirst({
        where: { id, deletedAt: null },
      });
      if (!t) throw new NotFoundException('Transfer not found');
      if (t.status === 'CANCELLED') return t;
      await assertBusinessDayOpen(tx as never, t.branchId);
      if (t.toDrawerId) {
        await requireOpenDrawer(tx as never, t.toDrawerId, t.branchId);
      }
      await requireOpenDrawer(tx as never, t.fromDrawerId, t.branchId);

      await tx.vezneTransfer.update({
        where: { id },
        data: {
          status: 'CANCELLED',
          description: `${t.description ?? ''} | Düzeltme: ${reason}`,
        },
      });
      const reverse = await tx.vezneTransfer.create({
        data: {
          branchId: t.branchId,
          fromDrawerId: t.toDrawerId ?? t.fromDrawerId,
          toDrawerId: t.fromDrawerId,
          currencyCode: t.currencyCode,
          amount: t.amount,
          status: 'COMPLETED',
          description: `Ters kayıt (düzeltme): ${reason} | ref=${t.id}`,
          userId: user.id,
        },
      });

      const originalCash = await tx.cashTransaction.findMany({
        where: { refType: 'VEZNE_TRANSFER', refId: t.id, deletedAt: null },
      });
      if (originalCash.length && t.toDrawerId) {
        const amount = Number(t.amount);
        await assertDrawerCanPay(tx as never, {
          branchId: t.branchId,
          drawerId: t.toDrawerId,
          currencyCode: t.currencyCode,
          amount,
        });
        const cashAccount = await tx.cashAccount.findFirst({
          where: { branchId: t.branchId, currencyCode: t.currencyCode, deletedAt: null },
        });
        if (cashAccount) {
          await tx.cashTransaction.create({
            data: {
              branchId: t.branchId,
              cashAccountId: cashAccount.id,
              cashDrawerId: t.toDrawerId,
              currencyCode: t.currencyCode,
              debit: 0,
              credit: amount,
              description: `Ters çekmece transferi: ${reason}`,
              refType: 'VEZNE_TRANSFER',
              refId: reverse.id,
            },
          });
          await tx.cashTransaction.create({
            data: {
              branchId: t.branchId,
              cashAccountId: cashAccount.id,
              cashDrawerId: t.fromDrawerId,
              currencyCode: t.currencyCode,
              debit: amount,
              credit: 0,
              description: `Ters çekmece transferi: ${reason}`,
              refType: 'VEZNE_TRANSFER',
              refId: reverse.id,
            },
          });
        }
      }
      return reverse;
    });
  }

  async bulkTransferToMain(input: BulkTransferToMainInput, user: AuthUser) {
    return this.prisma.$transaction(async (tx) => {
      await assertBusinessDayOpen(tx as never, input.branchId);
      await requireOpenDrawer(tx as never, input.fromCashDrawerId, input.branchId);
      const transfers = await Promise.all(
        input.items.map((item) =>
          tx.vezneTransfer.create({
            data: {
              branchId: input.branchId,
              fromDrawerId: input.fromCashDrawerId,
              currencyCode: item.currencyCode,
              amount: item.amount,
              description: input.description ?? 'Toplu transfer',
              userId: user.id,
              status: 'COMPLETED',
            },
          }),
        ),
      );
      // R-21: Eski implementasyon her dövizi tek bir IQD cashTransaction'da
      // topluyordu → çoklu döviz transferinde bakiye yanlış dövizde birikir.
      // Yeni davranış: her döviz için ayrı cashTransaction (debit veya credit
      // yönü, drawer'dan çıkışı yansıtacak şekilde).
      const cashAccount = await tx.cashAccount.findFirst({
        where: { id: input.toCashAccountId, deletedAt: null },
      });
      if (cashAccount) {
        for (const item of input.items) {
          await assertDrawerCanPay(tx as never, {
            branchId: input.branchId,
            drawerId: input.fromCashDrawerId,
            currencyCode: item.currencyCode,
            amount: Number(item.amount),
          });
          await tx.cashTransaction.create({
            data: {
              branchId: input.branchId,
              cashAccountId: input.toCashAccountId,
              cashDrawerId: input.fromCashDrawerId,
              currencyCode: item.currencyCode,
              debit: 0,
              credit: Number(item.amount),
              description: input.description ?? `Toplu transfer (${item.currencyCode})`,
              refType: 'BULK_TRANSFER',
              refId: transfers.find((t) => t.currencyCode === item.currencyCode)?.id,
            },
          });
          await tx.cashTransaction.create({
            data: {
              branchId: input.branchId,
              cashAccountId: input.toCashAccountId,
              currencyCode: item.currencyCode,
              debit: Number(item.amount),
              credit: 0,
              description: input.description ?? `Toplu transfer (${item.currencyCode})`,
              refType: 'BULK_TRANSFER',
              refId: transfers.find((t) => t.currencyCode === item.currencyCode)?.id,
            },
          });
        }
      }
      return transfers;
    });
  }

  // ============================================================
  //    R-08 — banknote count + auto ADJUSTMENT receipt
  // ============================================================

  async banknoteCount(input: BanknoteCountInput, user: AuthUser) {
    const total = input.denominations.reduce(
      (s, d) => s + d.denomValue * d.count,
      0,
    );
    return this.prisma.$transaction(async (tx) => {
      const drawer = await tx.cashDrawer.findUnique({
        where: { id: input.cashDrawerId },
      });
      if (!drawer) throw new NotFoundException('Cash drawer not found');

      // 1) Banknote count kaydı
      const branch = await tx.branch.findUnique({
        where: { id: drawer.branchId },
        select: { country: true, timezone: true },
      });
      const count = await tx.vezneBanknoteCount.create({
        data: {
          branchId: drawer.branchId,
          cashDrawerId: input.cashDrawerId,
          userId: user.id,
          currencyCode: input.currencyCode,
          totalAmount: total,
          breakdown: input.denominations as never,
          note: input.note,
        },
      });

      // 2) Sistem bakiyesi (POSTED + CORRECTED, drawer için, bu döviz)
      const sums = await tx.vezneReceipt.groupBy({
        by: ['receiptType'],
        where: {
          cashDrawerId: input.cashDrawerId,
          currencyCode: input.currencyCode,
          deletedAt: null,
          status: { in: ['POSTED', 'CORRECTED'] },
        },
        _sum: { foreignAmount: true },
      });

      let systemBalance = 0;
      for (const r of sums) {
        const amt = Number(r._sum.foreignAmount ?? 0);
        // BUY: büro yabancı aldı (+)  SELL: büro yabancı sattı (-)
        systemBalance += (r.receiptType === 'BUY' ? 1 : -1) * amt;
      }

      const diff = total - systemBalance; // +: fazla, -: eksik

      if (Math.abs(diff) < 0.0001) {
        // Tam tutuyor — adjustment yok
        return { count, adjustment: null, diff: 0 };
      }

      // 3) Adjustment fişi (R-08) — receiptType=ADJUSTMENT, status=POSTED.
      const absDiff = Math.abs(diff);
      const adjReceiptNo = await this.allocateReceiptNo(
        tx,
        drawer.branchId,
        new Date(),
      );
      const isExcess = diff > 0;
      const adjDescription = isExcess
        ? `Sayım farkı: ${absDiff.toFixed(2)} ${input.currencyCode} fazla`
        : `Sayım farkı: ${absDiff.toFixed(2)} ${input.currencyCode} eksik`;

      const adj = await tx.vezneReceipt.create({
        data: {
          branchId: drawer.branchId,
          cashDrawerId: input.cashDrawerId,
          userId: user.id,
          receiptNo: adjReceiptNo,
          receiptType: 'ADJUSTMENT',
          currencyCode: input.currencyCode,
          foreignAmount: absDiff,
          // 1:1 TRY değer (kasaya sayım fazlası/eksikliği etkisi TRY kısmı için bağımsız muhasebeleşir)
          rate: 1,
          tryAmount: absDiff, // 397 SAYIM FARKı hesabına TRY olarak
          description: adjDescription,
          status: 'POSTED',
          postedAt: new Date(),
        },
      });

      // 4) Accounting voucher (R-08)
      const cashAcc = await tx.accountingAccount.findUnique({
        where: { code: '100' },
      });
      const sayimFarkiAcc = await tx.accountingAccount.findUnique({
        where: { code: '397' },
      });
      if (cashAcc && sayimFarkiAcc) {
        // Voucher No: tek sequence gibi davran
        const count2 = await tx.accountingVoucher.count({});
        const voucherNo = `V-${formatYmd(branch, new Date())}-${String(count2 + 1).padStart(5, '0')}`;
        const voucher = await tx.accountingVoucher.create({
          data: {
            branchId: drawer.branchId,
            voucherNo,
            voucherType: 'NORMAL',
            voucherDate: new Date(),
            description: adjDescription,
            totalDebit: absDiff,
            totalCredit: absDiff,
            userId: user.id,
            postedAt: new Date(),
            lines: {
              create: [
                // Eksik (gider): 100 KASA borç / 397 alacak
                // Fazla (gelir): 397 borç / 100 alacak
                isExcess
                  ? {
                      accountId: sayimFarkiAcc.id,
                      currencyCode: 'IQD',
                      debit: absDiff,
                      credit: 0,
                      description: adjDescription,
                    }
                  : {
                      accountId: cashAcc.id,
                      currencyCode: 'IQD',
                      debit: absDiff,
                      credit: 0,
                      description: adjDescription,
                    },
                isExcess
                  ? {
                      accountId: cashAcc.id,
                      currencyCode: 'IQD',
                      debit: 0,
                      credit: absDiff,
                      description: adjDescription,
                    }
                  : {
                      accountId: sayimFarkiAcc.id,
                      currencyCode: 'IQD',
                      debit: 0,
                      credit: absDiff,
                      description: adjDescription,
                    },
              ],
            },
          },
        });

        return { count, adjustment: adj, diff, voucher };
      }

      return { count, adjustment: adj, diff };
    });
  }

  // ============================================================
  //                Monitor / balances (R-02 + R-08)
  // ============================================================

  /**
   * Monitor bakiye hesabı — R-08 fix:
   *
   * Önceki implementasyon `receiptType in (BUY, SELL)` filtresi nedeniyle
   * ADJUSTMENT (sayım farkı) receipt'lerini bakiyeden dışlıyordu; bu da
   * banknote-count sonrası kasa bakiyesinin güncellenmemesine yol açıyordu.
   *
   * Yeni yaklaşım: bakiye artık VezneReceipt satırlarından değil,
   * ADJUSTMENT dahil tüm receipt'lerden elde edilen CashTransaction
   * debit/credit toplamlarından okunur. Bu hem tek bir doğruluk kaynağı
   * sağlar hem de ADJUSTMENT'in pozitif/negatif etkisini (fazla/eksik)
   * doğru yansıtır.
   */
  async monitor(branchId: string) {
    const drawers = await this.prisma.cashDrawer.findMany({
      where: { branchId, deletedAt: null },
      orderBy: { code: 'asc' },
    });
    const drawerBalances = await computeDrawerBalances(this.prisma as never, branchId);
    const currencies = await this.prisma.currency.findMany({
      where: { active: true },
      select: { code: true },
    });
    const rateByCurrency: Record<string, number> = { IQD: 1 };
    for (const c of currencies) {
      if (c.code === 'IQD') continue;
      const rate = await this.prisma.exchangeRate.findFirst({
        where: { branchId, currencyCode: c.code, rateType: 'FREE', deletedAt: null },
        orderBy: { effectiveAt: 'desc' },
      });
      rateByCurrency[c.code] = rate ? Number(rate.buyRate) : 0;
    }

    const result = [];
    for (const d of drawers) {
      const currencyCode = drawerCurrencyFromCode(d.code);
      const own = drawerBalances.get(d.id) ?? {};
      const codes = new Set<string>([
        ...(currencyCode ? [currencyCode] : []),
        ...Object.keys(own),
      ]);
      const balances = [...codes]
        .filter((code) => code)
        .filter((code) => code === currencyCode || Math.abs(Number(own[code] ?? 0)) > 0.00005)
        .map((code) => {
          const foreignBalance = round4(Number(own[code] ?? 0));
          const mark = rateByCurrency[code] ?? 0;
          const tryBalance = code === 'IQD' ? foreignBalance : round4(foreignBalance * mark);
          return { currencyCode: code, foreignBalance, tryBalance };
        });
      const receiptCount = await this.prisma.vezneReceipt.count({
        where: {
          cashDrawerId: d.id,
          deletedAt: null,
          status: { in: ['POSTED', 'CORRECTED'] },
        },
      });
      const goldCount = await this.prisma.cashTransaction.count({
        where: {
          cashDrawerId: d.id,
          deletedAt: null,
          refType: { in: ['GOLD_COUNTER', 'GOLD_COUNTER_VOID'] },
        },
      });
      const transactionCount = receiptCount + goldCount;
      result.push({
        drawerId: d.id,
        code: d.code,
        name: d.name,
        status: d.status,
        userName: null,
        transactionCount,
        balances,
      });
    }
    return result;
  }

  async balances(branchId: string, currencyCode?: string, date?: string) {
    const dayStart = date ? new Date(`${date}T00:00:00.000Z`) : undefined;
    const dayEnd = date ? new Date(`${date}T23:59:59.999Z`) : undefined;

    const cashRows = await this.prisma.cashTransaction.groupBy({
      by: ['currencyCode'],
      where: {
        branchId,
        deletedAt: null,
        ...(currencyCode ? { currencyCode } : {}),
        ...(dayEnd ? { txnDate: { lte: dayEnd } } : {}),
      },
      _sum: { debit: true, credit: true },
    });

    const receipts = await this.prisma.vezneReceipt.findMany({
      where: {
        branchId,
        deletedAt: null,
        status: { in: ['POSTED', 'CORRECTED'] },
        receiptType: { in: ['BUY', 'SELL'] },
        ...(currencyCode ? { currencyCode } : {}),
        ...(dayStart && dayEnd ? { receiptDate: { gte: dayStart, lte: dayEnd } } : {}),
      },
      select: {
        currencyCode: true,
        receiptType: true,
        foreignAmount: true,
        rate: true,
        feeTotal: true,
      },
    });

    const transfers = await this.prisma.moneyTransfer.findMany({
      where: {
        branchId,
        deletedAt: null,
        status: { in: ['POSTED', 'PAID_OUT'] },
        feeTotal: { gt: 0 },
        ...(dayStart && dayEnd ? { createdAt: { gte: dayStart, lte: dayEnd } } : {}),
      },
      select: { feeTotal: true, currencyCode: true, appliedRate: true },
    });

    const marks = await this.markRates(branchId);
    const byCurrency = new Map<
      string,
      { feeTotal: number; spreadProfit: number }
    >();
    const bucket = (code: string) => {
      const current = byCurrency.get(code) ?? { feeTotal: 0, spreadProfit: 0 };
      byCurrency.set(code, current);
      return current;
    };

    for (const receipt of receipts) {
      const row = bucket(receipt.currencyCode);
      row.feeTotal += Number(receipt.feeTotal ?? 0);
      const amount = Number(receipt.foreignAmount);
      const rate = Number(receipt.rate);
      if (receipt.receiptType === 'BUY') {
        const markSell = marks[receipt.currencyCode]?.sellRate || rate;
        row.spreadProfit += (markSell - rate) * amount;
      } else {
        const markBuy = marks[receipt.currencyCode]?.buyRate || rate;
        row.spreadProfit += (rate - markBuy) * amount;
      }
    }

    let transferFee = 0;
    if (!currencyCode || currencyCode === 'IQD') {
      for (const transfer of transfers) {
        const rate = transfer.currencyCode === 'IQD' ? 1 : Number(transfer.appliedRate ?? 1);
        transferFee += Number(transfer.feeTotal ?? 0) * rate;
      }
      if (transferFee > 0) bucket('IQD').feeTotal += transferFee;
    }

    const codes = new Set<string>([
      ...cashRows.map((row) => row.currencyCode),
      ...byCurrency.keys(),
    ]);
    if (currencyCode) {
      for (const code of [...codes]) {
        if (code !== currencyCode) codes.delete(code);
      }
    }

    const items = [...codes]
      .sort((a, b) => a.localeCompare(b))
      .map((code) => {
        const cash = cashRows.find((row) => row.currencyCode === code);
        const balance = Number(cash?._sum.debit ?? 0) - Number(cash?._sum.credit ?? 0);
        const mark = marks[code];
        const unit = code === 'IQD' ? 1 : mark?.sellRate || mark?.buyRate || 0;
        const profitRow = byCurrency.get(code) ?? { feeTotal: 0, spreadProfit: 0 };
        const feeTotal = round4(profitRow.feeTotal);
        const spreadProfit = round4(profitRow.spreadProfit);
        return {
          currencyCode: code,
          totalForeign: round4(balance),
          totalTry: round4(balance * unit),
          feeTotal,
          spreadProfit,
          profit: round4(feeTotal + spreadProfit),
        };
      })
      .filter((row) => row.totalForeign !== 0 || row.feeTotal !== 0 || row.spreadProfit !== 0);

    const feeTotal = round4(items.reduce((sum, row) => sum + row.feeTotal, 0));
    const spreadProfit = round4(items.reduce((sum, row) => sum + row.spreadProfit, 0));
    return {
      items,
      feeTotal,
      spreadProfit,
      profit: round4(feeTotal + spreadProfit),
    };
  }

  private async markRates(branchId: string) {
    const out: Record<string, { buyRate: number; sellRate: number }> = {};
    const currencies = await this.prisma.currency.findMany({ where: { active: true } });
    for (const currency of currencies) {
      const closing = await this.prisma.exchangeRate.findFirst({
        where: { branchId, currencyCode: currency.code, rateType: 'CLOSING', deletedAt: null },
        orderBy: { effectiveAt: 'desc' },
      });
      const free =
        closing && Number(closing.buyRate) > 0 && Number(closing.sellRate) > 0
          ? null
          : await this.prisma.exchangeRate.findFirst({
              where: { branchId, currencyCode: currency.code, rateType: 'FREE', deletedAt: null },
              orderBy: { effectiveAt: 'desc' },
            });
      const source =
        closing && Number(closing.buyRate) > 0 && Number(closing.sellRate) > 0 ? closing : free;
      out[currency.code] = source
        ? { buyRate: Number(source.buyRate), sellRate: Number(source.sellRate) }
        : { buyRate: 0, sellRate: 0 };
    }
    return out;
  }

  async listDrawers(branchId: string) {
    const drawers = await this.prisma.cashDrawer.findMany({
      where: { branchId, deletedAt: null },
      orderBy: { code: 'asc' },
    });
    const drawerBalances = await computeDrawerBalances(this.prisma as never, branchId);
    return drawers.map((drawer) => {
      const currencyCode = drawerCurrencyFromCode(drawer.code);
      const balances = drawerBalances.get(drawer.id) ?? {};
      return {
        ...drawer,
        currencyCode,
        balances,
        balance: currencyCode ? round4(Number(balances[currencyCode] ?? 0)) : 0,
      };
    });
  }

  async openDrawer(id: string, branchId: string) {
    const drawer = await this.prisma.cashDrawer.findFirst({
      where: { id, branchId, deletedAt: null },
    });
    if (!drawer) throw new NotFoundException('Cash drawer not found');
    await assertBusinessDayOpen(this.prisma as never, branchId);
    if (drawer.status === 'OPEN') return drawer;
    const balances = await computeDrawerBalances(this.prisma as never, branchId);
    const currencyCode = drawerCurrencyFromCode(drawer.code);
    const openingBalance = currencyCode ? Number(balances.get(drawer.id)?.[currencyCode] ?? 0) : 0;
    return this.prisma.cashDrawer.update({
      where: { id },
      data: {
        status: 'OPEN',
        openedAt: new Date(),
        closedAt: null,
        openingBalance,
      },
    });
  }

  async closeDrawer(id: string, branchId: string) {
    const drawer = await this.prisma.cashDrawer.findFirst({
      where: { id, branchId, deletedAt: null },
    });
    if (!drawer) throw new NotFoundException('Cash drawer not found');
    if (drawer.status === 'CLOSED') return drawer;
    const balances = await computeDrawerBalances(this.prisma as never, branchId);
    const currencyCode = drawerCurrencyFromCode(drawer.code);
    const closingBalance = currencyCode ? Number(balances.get(drawer.id)?.[currencyCode] ?? 0) : 0;
    return this.prisma.cashDrawer.update({
      where: { id },
      data: {
        status: 'CLOSED',
        closedAt: new Date(),
        closingBalance,
      },
    });
  }
}

// ---------------------------------------------------------------------------
// helpers — date fonksiyonları artık ../../common/utils/date.util'dan geliyor
// ---------------------------------------------------------------------------

function round4(v: number): number {
  return Math.round(v * 10000) / 10000;
}

export type { VezneReceipt };
