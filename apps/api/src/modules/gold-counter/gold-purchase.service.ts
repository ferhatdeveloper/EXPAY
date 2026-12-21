import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AuthUser } from '@doviz/shared';
import { PrismaService } from '../../prisma/prisma.service';
import {
  assertBranchCurrencyCanPay,
  assertCashAccountCanPay,
} from '../cash/cash-balance.guard';
import {
  assertBusinessDayOpen,
  assertDrawerCanPay,
  requireOpenCurrencyDrawer,
} from '../cash/drawer-ops.guard';
import { ensureCurrencyTill } from '../cash/till-provision';
import { GoldCounterService } from './gold-counter.service';
import { applyPurchasePayment, invoiceTotals, purchaseLineAmount } from './gold-purchase';
import { isQuoteCurrency, roundCashAmount } from './gold-quote';
import { applyCatalogStockIn } from './gold-stock';
import {
  GOLD_PRODUCTS,
  isGoldProductKind,
  normalizePurity,
  type GoldProductKind,
} from './gold-pricing';

const INVOICE_INCLUDE = {
  customer: { select: { id: true, code: true, fullName: true, partyType: true } },
  user: { select: { id: true, username: true, fullName: true } },
  lines: {
    include: {
      product: { select: { id: true, name: true, productKind: true, metalCode: true, piece: true } },
    },
  },
} as const;

type NewProductInput = {
  name: string;
  productKind?: string;
  metalCode: string;
  purity?: number;
  piece?: boolean;
  unitGrams?: number;
  imageUrl?: string;
  barcode?: string;
  modelCode?: string;
  laborAmount?: number;
};

type PurchaseLineInput = {
  productId?: string;
  newProduct?: NewProductInput;
  quantity?: number;
  grams?: number;
  unitCost: number;
};

@Injectable()
export class GoldPurchaseService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gold: GoldCounterService,
  ) {}

  list(branchId: string) {
    return this.prisma.goldPurchaseInvoice.findMany({
      where: { branchId, deletedAt: null },
      include: INVOICE_INCLUDE,
      orderBy: { invoiceDate: 'desc' },
      take: 80,
    });
  }

  async create(
    input: {
      branchId: string;
      customerId: string;
      currencyCode?: string;
      paidAmount?: number;
      note?: string;
      lines: PurchaseLineInput[];
    },
    user: AuthUser,
  ) {
    const quote = await this.gold.quoteCurrency(input.branchId);
    const currencyCode = isQuoteCurrency(input.currencyCode) ? input.currencyCode : quote;
    if (!Array.isArray(input.lines) || input.lines.length === 0) {
      throw new BadRequestException('Alış faturasında en az bir ürün satırı olmalıdır');
    }

    const wholesaler = await this.prisma.customer.findFirst({
      where: { id: input.customerId, branchId: input.branchId, deletedAt: null },
    });
    if (!wholesaler) throw new BadRequestException('Toptancı cari kartı bulunamadı');
    if (wholesaler.partyType !== 'WHOLESALER') {
      throw new BadRequestException('Alış faturası yalnızca toptancı cari kartıyla kesilir');
    }

    return this.prisma.$transaction(async (tx) => {
      await assertBusinessDayOpen(tx, input.branchId);
      await ensureCurrencyTill(tx as never, input.branchId, currencyCode);

      const prepared: Array<{
        productId: string;
        quantity: number;
        grams: number;
        fineGrams: number;
        unitCost: number;
        lineAmount: number;
        metalCode: string;
      }> = [];

      for (const line of input.lines) {
        const product = await this.resolveProduct(tx, input.branchId, line);
        let delta;
        try {
          delta = applyCatalogStockIn(
            {
              piece: product.piece,
              unitGrams: product.unitGrams == null ? null : Number(product.unitGrams),
              stockQty: Number(product.stockQty),
              stockGrams: Number(product.stockGrams),
              purity: Number(product.purity),
            },
            {
              quantity: product.piece ? Number(line.quantity) : undefined,
              grams: product.piece ? undefined : Number(line.grams),
            },
          );
        } catch (err) {
          throw new BadRequestException(err instanceof Error ? err.message : 'Fatura satırı geçersiz');
        }
        const unitCost = Number(line.unitCost);
        if (!(unitCost > 0)) throw new BadRequestException('Alış maliyeti sıfırdan büyük olmalıdır');
        const lineAmount = purchaseLineAmount(
          {
            piece: product.piece,
            quantity: delta.quantity,
            grams: delta.grams,
            unitCost,
          },
          currencyCode,
        );
        if (!(lineAmount > 0)) throw new BadRequestException('Satır tutarı sıfırdan büyük olmalıdır');
        prepared.push({
          productId: product.id,
          quantity: delta.quantity,
          grams: delta.grams,
          fineGrams: delta.fineGrams,
          unitCost: roundCashAmount(unitCost, currencyCode) || unitCost,
          lineAmount,
          metalCode: product.metalCode,
        });
      }

      let totals;
      try {
        totals = invoiceTotals(
          prepared.map((row) => row.lineAmount),
          Number(input.paidAmount) || 0,
          currencyCode,
        );
      } catch (err) {
        throw new BadRequestException(err instanceof Error ? err.message : 'Fatura tutarı geçersiz');
      }

      if (totals.paidAmount > 0) {
        await requireOpenCurrencyDrawer(tx as never, input.branchId, currencyCode);
        await assertBranchCurrencyCanPay(tx, {
          branchId: input.branchId,
          currencyCode,
          amount: totals.paidAmount,
        });
      }

      const count = await tx.goldPurchaseInvoice.count({ where: { branchId: input.branchId } });
      const invoiceNo = `AF-${String(count + 1).padStart(5, '0')}`;
      const invoice = await tx.goldPurchaseInvoice.create({
        data: {
          branchId: input.branchId,
          userId: user.id,
          customerId: wholesaler.id,
          invoiceNo,
          currencyCode,
          totalAmount: totals.totalAmount,
          paidAmount: totals.paidAmount,
          unpaidAmount: totals.unpaidAmount,
          note: input.note,
          status: 'POSTED',
        },
      });

      for (const line of prepared) {
        await ensureCurrencyTill(tx as never, input.branchId, line.metalCode);
        const metalDrawer = await tx.cashDrawer.findFirst({
          where: { branchId: input.branchId, code: `D-${line.metalCode}`, deletedAt: null },
        });
        if (!metalDrawer) {
          throw new BadRequestException(`${line.metalCode} çekmecesi yok. Önce maden kasasını hazırlayın.`);
        }
        if (metalDrawer.status !== 'OPEN') {
          throw new BadRequestException(
            `${metalDrawer.name} kapalı. Kapalı çekmecede fiş veya kasa işlemi yapılamaz. Önce çekmeceyi açın.`,
          );
        }
        const metalAccount = await tx.cashAccount.findFirst({
          where: { branchId: input.branchId, currencyCode: line.metalCode, deletedAt: null },
        });
        if (!metalAccount) throw new BadRequestException('Maden kasası tanımlı değil');

        const product = await tx.goldCatalogProduct.findFirst({
          where: { id: line.productId, branchId: input.branchId, deletedAt: null },
        });
        if (!product) throw new BadRequestException('Vitrin ürünü bulunamadı');
        const next = applyCatalogStockIn(
          {
            piece: product.piece,
            unitGrams: product.unitGrams == null ? null : Number(product.unitGrams),
            stockQty: Number(product.stockQty),
            stockGrams: Number(product.stockGrams),
            purity: Number(product.purity),
          },
          {
            quantity: product.piece ? line.quantity : undefined,
            grams: product.piece ? undefined : line.grams,
          },
        );
        await tx.goldCatalogProduct.update({
          where: { id: product.id },
          data: { stockQty: next.stockQty, stockGrams: next.stockGrams },
        });
        await tx.goldPurchaseInvoiceLine.create({
          data: {
            invoiceId: invoice.id,
            productId: product.id,
            quantity: line.quantity,
            grams: line.grams,
            fineGrams: line.fineGrams,
            unitCost: line.unitCost,
            lineAmount: line.lineAmount,
          },
        });
        await tx.goldCatalogStockMove.create({
          data: {
            branchId: input.branchId,
            productId: product.id,
            userId: user.id,
            invoiceId: invoice.id,
            direction: 'IN',
            quantity: next.quantity,
            grams: next.grams,
            fineGrams: next.fineGrams,
            note: `Alış faturası ${invoiceNo} ${product.name}`,
          },
        });
        await tx.cashTransaction.create({
          data: {
            branchId: input.branchId,
            cashAccountId: metalAccount.id,
            cashDrawerId: metalDrawer.id,
            currencyCode: line.metalCode,
            debit: line.fineGrams,
            credit: 0,
            description: `Alış faturası ${invoiceNo}`,
            refType: 'GOLD_PURCHASE',
            refId: invoice.id,
          },
        });
      }

      if (totals.paidAmount > 0) {
        const cashDrawer = await requireOpenCurrencyDrawer(tx as never, input.branchId, currencyCode);
        const cashAccount = await tx.cashAccount.findFirst({
          where: { branchId: input.branchId, currencyCode, deletedAt: null },
        });
        if (!cashAccount) throw new BadRequestException(`${currencyCode} kasası tanımlı değil`);
        await assertDrawerCanPay(tx as never, {
          branchId: input.branchId,
          drawerId: cashDrawer.id,
          currencyCode,
          amount: totals.paidAmount,
        });
        await tx.cashTransaction.create({
          data: {
            branchId: input.branchId,
            cashAccountId: cashAccount.id,
            cashDrawerId: cashDrawer.id,
            currencyCode,
            debit: 0,
            credit: totals.paidAmount,
            description: `Alış faturası ödeme ${invoiceNo}`,
            refType: 'GOLD_PURCHASE',
            refId: invoice.id,
          },
        });
      }

      if (totals.unpaidAmount > 0) {
        await tx.customerMovement.create({
          data: {
            branchId: input.branchId,
            customerId: wholesaler.id,
            userId: user.id,
            currencyCode,
            direction: 'CREDIT',
            amount: totals.unpaidAmount,
            refType: 'GOLD_PURCHASE',
            refId: invoice.id,
            description: `Alış faturası borç ${invoiceNo}`,
          },
        });
      }

      return tx.goldPurchaseInvoice.findFirst({
        where: { id: invoice.id },
        include: INVOICE_INCLUDE,
      });
    });
  }

  async pay(
    id: string,
    input: { branchId: string; amount: number },
    user: AuthUser,
  ) {
    const invoice = await this.prisma.goldPurchaseInvoice.findFirst({
      where: { id, branchId: input.branchId, deletedAt: null },
    });
    if (!invoice) throw new NotFoundException('Alış faturası bulunamadı');
    if (invoice.status !== 'POSTED') throw new BadRequestException('Yalnızca açık fatura ödenebilir');

    let next;
    try {
      next = applyPurchasePayment(Number(invoice.unpaidAmount), Number(input.amount), invoice.currencyCode);
    } catch (err) {
      throw new BadRequestException(err instanceof Error ? err.message : 'Ödeme geçersiz');
    }

    return this.prisma.$transaction(async (tx) => {
      await assertBusinessDayOpen(tx, input.branchId);
      await ensureCurrencyTill(tx as never, input.branchId, invoice.currencyCode);
      const cashDrawer = await requireOpenCurrencyDrawer(tx as never, input.branchId, invoice.currencyCode);
      const cashAccount = await tx.cashAccount.findFirst({
        where: { branchId: input.branchId, currencyCode: invoice.currencyCode, deletedAt: null },
      });
      if (!cashAccount) throw new BadRequestException(`${invoice.currencyCode} kasası tanımlı değil`);
      await assertBranchCurrencyCanPay(tx, {
        branchId: input.branchId,
        currencyCode: invoice.currencyCode,
        amount: next.paidDelta,
      });
      await assertDrawerCanPay(tx as never, {
        branchId: input.branchId,
        drawerId: cashDrawer.id,
        currencyCode: invoice.currencyCode,
        amount: next.paidDelta,
      });
      await assertCashAccountCanPay(tx, {
        cashAccountId: cashAccount.id,
        currencyCode: invoice.currencyCode,
        amount: next.paidDelta,
      });

      await tx.cashTransaction.create({
        data: {
          branchId: input.branchId,
          cashAccountId: cashAccount.id,
          cashDrawerId: cashDrawer.id,
          currencyCode: invoice.currencyCode,
          debit: 0,
          credit: next.paidDelta,
          description: `Alış faturası ödeme ${invoice.invoiceNo}`,
          refType: 'GOLD_PURCHASE_PAY',
          refId: invoice.id,
        },
      });
      await tx.customerMovement.create({
        data: {
          branchId: input.branchId,
          customerId: invoice.customerId,
          userId: user.id,
          currencyCode: invoice.currencyCode,
          direction: 'DEBIT',
          amount: next.paidDelta,
          refType: 'GOLD_PURCHASE_PAY',
          refId: invoice.id,
          description: `Alış faturası ödeme ${invoice.invoiceNo}`,
        },
      });

      return tx.goldPurchaseInvoice.update({
        where: { id: invoice.id },
        data: {
          paidAmount: roundCashAmount(Number(invoice.paidAmount) + next.paidDelta, invoice.currencyCode),
          unpaidAmount: next.unpaidAmount,
        },
        include: INVOICE_INCLUDE,
      });
    });
  }

  private async resolveProduct(
    tx: PrismaService | Parameters<Parameters<PrismaService['$transaction']>[0]>[0],
    branchId: string,
    line: PurchaseLineInput,
  ) {
    if (line.productId) {
      const product = await tx.goldCatalogProduct.findFirst({
        where: { id: line.productId, branchId, deletedAt: null, active: true },
      });
      if (!product) throw new BadRequestException('Vitrin ürünü bulunamadı');
      return product;
    }
    if (!line.newProduct) throw new BadRequestException('Ürün seçin veya yeni ürün kartı girin');
    return this.createProductTx(tx, branchId, line.newProduct);
  }

  private async createProductTx(
    tx: PrismaService | Parameters<Parameters<PrismaService['$transaction']>[0]>[0],
    branchId: string,
    input: NewProductInput,
  ) {
    const metalCode = String(input.metalCode || '');
    if (metalCode !== 'XAU' && metalCode !== 'XAG') {
      throw new BadRequestException('Tezgâh işlemi yalnızca XAU veya XAG içindir');
    }
    const name = String(input.name || '').trim();
    if (name.length < 2) throw new BadRequestException('Ürün adı gerekli');
    const productKind: GoldProductKind = isGoldProductKind(input.productKind) ? input.productKind : 'GRAM';
    const preset = GOLD_PRODUCTS[productKind];
    if (!preset.metals.includes(metalCode as 'XAU' | 'XAG')) {
      throw new BadRequestException('Bu ürün seçilen maden için geçerli değil');
    }
    if (preset.scrapOnly) throw new BadRequestException('Hurda vitrin ürünü olarak eklenmez');
    const piece = input.piece ?? preset.piece;
    const unitGrams = piece ? Number(input.unitGrams ?? preset.unitGrams) : null;
    if (piece && !(Number(unitGrams) > 0)) {
      throw new BadRequestException('Adetli ürün için birim gram gerekli');
    }
    let purity: number;
    try {
      purity = normalizePurity(Number(input.purity ?? (metalCode === 'XAG' ? 0.925 : preset.defaultPurity)));
    } catch {
      throw new BadRequestException('Milyem / ayar geçersiz');
    }
    const imageUrl = String(input.imageUrl || '').trim();
    if (!imageUrl.startsWith('/api/gold-counter/images/')) {
      throw new BadRequestException('Ürün görseli yüklenmelidir');
    }
    const barcode = String(input.barcode || '').trim() || null;
    if (barcode) {
      const clash = await tx.goldCatalogProduct.findFirst({
        where: { branchId, barcode, deletedAt: null },
      });
      if (clash) throw new BadRequestException('Bu barkod başka bir üründe kullanılıyor');
    }
    return tx.goldCatalogProduct.create({
      data: {
        branchId,
        name,
        productKind,
        metalCode,
        purity,
        piece,
        unitGrams,
        imageUrl,
        barcode: String(input.barcode || '').trim() || null,
        modelCode: String(input.modelCode || '').trim() || null,
        laborAmount: Number(input.laborAmount) || 0,
      },
    });
  }
}
