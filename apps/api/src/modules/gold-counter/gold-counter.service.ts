import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthUser } from '@doviz/shared';
import {
  assertBranchCurrencyCanPay,
  assertCashAccountCanPay,
  getBranchCurrencyCashBalance,
  getCashAccountBalance,
} from '../cash/cash-balance.guard';
import {
  assertBusinessDayOpen,
  assertDrawerCanPay,
  computeDrawerBalances,
  requireOpenCurrencyDrawer,
} from '../cash/drawer-ops.guard';
import { ensureCurrencyTill } from '../cash/till-provision';
import { ComplianceService } from '../compliance/compliance.service';
import {
  GOLD_PRODUCTS,
  METAL_CODES,
  computeGoldDeal,
  gramQuoteFromBoard,
  isGoldProductKind,
  normalizePurity,
  productBoardPrice,
  stockFineGramsOf,
  type GoldProductKind,
} from './gold-pricing';
import { goldImageContentType, goldImagePath, storeGoldImage } from './gold-image';
import {
  applyCatalogStockAdjust,
  applyCatalogStockIn,
  applyCatalogStockOut,
  applyCatalogStockRestore,
  assertCatalogStockAvailable,
} from './gold-stock';
import { createReadStream, existsSync } from 'fs';
import { resolveQuoteCurrency, type QuoteCurrency } from './gold-quote';

const DEAL_INCLUDE = {
  user: { select: { id: true, username: true, fullName: true } },
  customer: { select: { id: true, code: true, fullName: true, idType: true, idNumber: true } },
} as const;

@Injectable()
export class GoldCounterService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly compliance: ComplianceService,
  ) {}

  list(branchId: string) {
    return this.prisma.goldCounterDeal.findMany({
      where: { branchId, deletedAt: null },
      include: DEAL_INCLUDE,
      orderBy: { dealDate: 'desc' },
      take: 100,
    });
  }

  async quoteCurrency(branchId: string): Promise<QuoteCurrency> {
    const [branch, setting] = await Promise.all([
      this.prisma.branch.findUnique({
        where: { id: branchId },
        select: { country: true },
      }),
      this.prisma.systemSetting.findUnique({ where: { key: 'tenant_settings:default' } }),
    ]);
    const stored = (setting?.value ?? {}) as { baseCurrency?: string };
    return resolveQuoteCurrency({ country: branch?.country, baseCurrency: stored.baseCurrency });
  }

  async quote(branchId: string, metalCode: string) {
    this.assertMetal(metalCode);
    const quoteCurrency = await this.quoteCurrency(branchId);
    const [metal, usd] = await Promise.all([
      this.latestFreeRate(branchId, metalCode),
      this.latestFreeRate(branchId, 'USD'),
    ]);
    const grams = gramQuoteFromBoard({
      metalCode,
      buyRate: metal.buyRate,
      sellRate: metal.sellRate,
      usdBuyRate: usd.buyRate,
      usdSellRate: usd.sellRate,
      quoteCurrency,
    });
    const kinds = (Object.keys(GOLD_PRODUCTS) as GoldProductKind[]).filter((kind) =>
      GOLD_PRODUCTS[kind].metals.includes(metalCode as 'XAU' | 'XAG'),
    );
    return {
      metalCode,
      quoteCurrency,
      boardBuyRate: metal.buyRate,
      boardSellRate: metal.sellRate,
      buyRatePerGram: grams.buyRatePerGram,
      sellRatePerGram: grams.sellRatePerGram,
      products: kinds.map((kind) => ({
        productKind: kind,
        unitGrams: GOLD_PRODUCTS[kind].unitGrams,
        defaultPurity: GOLD_PRODUCTS[kind].defaultPurity,
        piece: GOLD_PRODUCTS[kind].piece,
        buyPrice: productBoardPrice({ productKind: kind, ratePerGram: grams.buyRatePerGram, quoteCurrency }),
        sellPrice: productBoardPrice({ productKind: kind, ratePerGram: grams.sellRatePerGram, quoteCurrency }),
      })),
    };
  }

  async stock(branchId: string) {
    const quoteCurrency = await this.quoteCurrency(branchId);
    await this.prisma.$transaction(async (tx) => {
      await ensureCurrencyTill(tx as never, branchId, quoteCurrency);
    });
    const drawerBalances = await computeDrawerBalances(this.prisma as never, branchId);
    const iqdCash = await getBranchCurrencyCashBalance(this.prisma, branchId, quoteCurrency);
    const metals = [];
    for (const metalCode of ['XAU', 'XAG'] as const) {
      const account = await this.prisma.cashAccount.findFirst({
        where: { branchId, currencyCode: metalCode, deletedAt: null },
      });
      const drawer = await this.prisma.cashDrawer.findFirst({
        where: { branchId, code: `D-${metalCode}`, deletedAt: null },
      });
      const cashGrams = account
        ? await getCashAccountBalance(this.prisma, account.id, metalCode)
        : 0;
      const drawerGrams = drawer ? Number(drawerBalances.get(drawer.id)?.[metalCode] ?? 0) : 0;
      metals.push({
        metalCode,
        cashGrams: +cashGrams.toFixed(4),
        drawerGrams: +drawerGrams.toFixed(4),
        drawerId: drawer?.id ?? null,
        drawerStatus: drawer?.status ?? null,
        tillReady: Boolean(account && drawer),
      });
    }
    const quoteDrawer = await this.prisma.cashDrawer.findFirst({
      where: { branchId, code: `D-${quoteCurrency}`, deletedAt: null },
    });
    return {
      quoteCurrency,
      quoteCash: +iqdCash.toFixed(4),
      iqdCash: +iqdCash.toFixed(4),
      quoteDrawerCash: quoteDrawer
        ? Number(drawerBalances.get(quoteDrawer.id)?.[quoteCurrency] ?? 0)
        : 0,
      iqdDrawerGramsOrCash: quoteDrawer
        ? Number(drawerBalances.get(quoteDrawer.id)?.[quoteCurrency] ?? 0)
        : 0,
      quoteDrawerStatus: quoteDrawer?.status ?? null,
      iqdDrawerStatus: quoteDrawer?.status ?? null,
      metals,
    };
  }

  async ensureTill(branchId: string, metalCode: string) {
    this.assertMetal(metalCode);
    return this.prisma.$transaction(async (tx) => ensureCurrencyTill(tx as never, branchId, metalCode));
  }

  async create(
    input: {
      branchId: string;
      dealType: 'BUY' | 'SELL';
      dealKind?: string;
      productKind?: string;
      metalCode: string;
      quantity?: number;
      grams?: number;
      purity?: number;
      ratePerGram?: number;
      fireGrams?: number;
      firePercent?: number;
      laborIqd?: number;
      laborMode?: string;
      quoteCurrency?: string;
      customerId?: string;
      customerName?: string;
      idType?: string;
      idNumber?: string;
      description?: string;
      catalogProductId?: string;
    },
    user: AuthUser,
  ) {
    this.assertMetal(input.metalCode);
    if (input.dealType !== 'BUY' && input.dealType !== 'SELL') {
      throw new BadRequestException('İşlem tipi BUY veya SELL olmalıdır');
    }

    let ratePerGram = Number(input.ratePerGram);
    if (!(ratePerGram > 0)) {
      const quoted = await this.quote(input.branchId, input.metalCode);
      ratePerGram = input.dealType === 'BUY' ? quoted.buyRatePerGram : quoted.sellRatePerGram;
    }

    const quoteCurrency = await this.quoteCurrency(input.branchId);
    let calc;
    try {
      calc = computeGoldDeal({
        dealType: input.dealType,
        dealKind: input.dealKind,
        metalCode: input.metalCode,
        productKind: input.productKind,
        quantity: input.quantity,
        grams: input.grams,
        purity: input.purity,
        ratePerGram,
        fireGrams: input.fireGrams,
        firePercent: input.firePercent,
        laborIqd: input.laborIqd,
        laborMode: input.laborMode,
        quoteCurrency,
      });
    } catch (err) {
      throw new BadRequestException(err instanceof Error ? err.message : 'Gram, kur ve milyem geçerli olmalıdır');
    }

    let customerName = input.customerName;
    let idType = input.idType;
    let idNumber = input.idNumber;
    if (input.customerId) {
      const customer = await this.prisma.customer.findFirst({
        where: { id: input.customerId, deletedAt: null },
      });
      if (!customer) throw new BadRequestException('Müşteri bulunamadı');
      customerName = customerName || customer.fullName;
      idType = idType || customer.idType || undefined;
      idNumber = idNumber || customer.idNumber || undefined;
    }

    await this.compliance.assertPartyAllowed({
      names: [customerName],
      iqdAmount: calc.iqdAmount,
      idType,
      idNumber,
      customerId: input.customerId,
    });

    const catalogProduct = input.catalogProductId
      ? await this.prisma.goldCatalogProduct.findFirst({
          where: { id: input.catalogProductId, branchId: input.branchId, deletedAt: null, active: true },
        })
      : null;
    if (input.catalogProductId && !catalogProduct) {
      throw new BadRequestException('Vitrin ürünü bulunamadı');
    }
    if (catalogProduct && calc.dealType !== 'SELL') {
      throw new BadRequestException('Vitrin ürünü yalnızca satışta kullanılır');
    }
    if (catalogProduct) {
      try {
        assertCatalogStockAvailable(
          {
            piece: catalogProduct.piece,
            unitGrams: catalogProduct.unitGrams == null ? null : Number(catalogProduct.unitGrams),
            stockQty: Number(catalogProduct.stockQty),
            stockGrams: Number(catalogProduct.stockGrams),
            purity: Number(catalogProduct.purity),
          },
          calc.quantity,
          calc.grams,
        );
      } catch (err) {
        throw new BadRequestException(err instanceof Error ? err.message : 'Ürün stoğu yetersiz');
      }
    }

    return this.prisma.$transaction(async (tx) => {
      await assertBusinessDayOpen(tx, input.branchId);
      await ensureCurrencyTill(tx as never, input.branchId, quoteCurrency);
      await requireOpenCurrencyDrawer(tx, input.branchId, quoteCurrency);

      const metalDrawer = await tx.cashDrawer.findFirst({
        where: { branchId: input.branchId, code: `D-${input.metalCode}`, deletedAt: null },
      });
      if (!metalDrawer) {
        throw new BadRequestException(
          `${input.metalCode} çekmecesi yok. Önce sıfır bakiyeli maden kasasını hazırlayın.`,
        );
      }
      if (metalDrawer.status !== 'OPEN') {
        throw new BadRequestException(
          `${metalDrawer.name} kapalı. Kapalı çekmecede fiş veya kasa işlemi yapılamaz. Önce çekmeceyi açın.`,
        );
      }

      const iqdDrawer = await requireOpenCurrencyDrawer(tx, input.branchId, quoteCurrency);
      const iqdAccount = await tx.cashAccount.findFirst({
        where: { branchId: input.branchId, currencyCode: quoteCurrency, deletedAt: null },
      });
      const metalAccount = await tx.cashAccount.findFirst({
        where: { branchId: input.branchId, currencyCode: input.metalCode, deletedAt: null },
      });
      if (!iqdAccount || !metalAccount) {
        throw new BadRequestException(`${quoteCurrency} veya maden kasası tanımlı değil`);
      }

      if (calc.dealType === 'BUY') {
        await assertBranchCurrencyCanPay(tx, {
          branchId: input.branchId,
          currencyCode: quoteCurrency,
          amount: calc.iqdAmount,
        });
        await assertDrawerCanPay(tx as never, {
          branchId: input.branchId,
          drawerId: iqdDrawer.id,
          currencyCode: quoteCurrency,
          amount: calc.iqdAmount,
        });
      } else {
        await assertCashAccountCanPay(tx, {
          cashAccountId: metalAccount.id,
          currencyCode: input.metalCode,
          amount: calc.fineGrams,
        });
        await assertDrawerCanPay(tx as never, {
          branchId: input.branchId,
          drawerId: metalDrawer.id,
          currencyCode: input.metalCode,
          amount: calc.fineGrams,
        });
      }

      const count = await tx.goldCounterDeal.count({ where: { branchId: input.branchId } });
      const dealNo = `M-${input.metalCode}-${String(count + 1).padStart(5, '0')}`;
      const deal = await tx.goldCounterDeal.create({
        data: {
          branchId: input.branchId,
          userId: user.id,
          customerId: input.customerId,
          dealNo,
          dealType: calc.dealType,
          dealKind: calc.dealKind,
          productKind: calc.productKind,
          metalCode: calc.metalCode,
          quantity: calc.quantity,
          grams: calc.grams,
          purity: calc.purity,
          fireGrams: calc.fireGrams,
          firePercent: calc.firePercent,
          fineGrams: calc.fineGrams,
          ratePerGram: calc.ratePerGram,
          metalIqd: calc.metalIqd,
          laborIqd: calc.laborIqd,
          laborMode: calc.laborMode,
          iqdAmount: calc.iqdAmount,
          currencyCode: quoteCurrency,
          customerName,
          idType,
          idNumber,
          description: input.description,
          catalogProductId: catalogProduct?.id,
          status: 'POSTED',
        },
        include: DEAL_INCLUDE,
      });

      const buy = calc.dealType === 'BUY';
      const label = calc.dealKind === 'SCRAP' ? 'hurda alış' : buy ? 'alış' : 'satış';
      await tx.cashTransaction.create({
        data: {
          branchId: input.branchId,
          cashAccountId: metalAccount.id,
          cashDrawerId: metalDrawer.id,
          currencyCode: input.metalCode,
          debit: buy ? calc.fineGrams : 0,
          credit: buy ? 0 : calc.fineGrams,
          description: `Tezgâh ${label} ${dealNo}`,
          refType: 'GOLD_COUNTER',
          refId: deal.id,
        },
      });
      await tx.cashTransaction.create({
        data: {
          branchId: input.branchId,
          cashAccountId: iqdAccount.id,
          cashDrawerId: iqdDrawer.id,
          currencyCode: quoteCurrency,
          debit: buy ? 0 : calc.iqdAmount,
          credit: buy ? calc.iqdAmount : 0,
          description: `Tezgâh ${label} ${dealNo}`,
          refType: 'GOLD_COUNTER',
          refId: deal.id,
        },
      });
      if (catalogProduct) {
        const fresh = await tx.goldCatalogProduct.findFirst({
          where: { id: catalogProduct.id, branchId: input.branchId, deletedAt: null, active: true },
        });
        if (!fresh) throw new BadRequestException('Vitrin ürünü bulunamadı');
        let next;
        try {
          next = applyCatalogStockOut(
            {
              piece: fresh.piece,
              unitGrams: fresh.unitGrams == null ? null : Number(fresh.unitGrams),
              stockQty: Number(fresh.stockQty),
              stockGrams: Number(fresh.stockGrams),
              purity: Number(fresh.purity),
            },
            calc.quantity,
            calc.grams,
          );
        } catch (err) {
          throw new BadRequestException(err instanceof Error ? err.message : 'Ürün stoğu yetersiz');
        }
        await tx.goldCatalogProduct.update({
          where: { id: catalogProduct.id },
          data: { stockQty: next.stockQty, stockGrams: next.stockGrams },
        });
        await tx.goldCatalogStockMove.create({
          data: {
            branchId: input.branchId,
            productId: catalogProduct.id,
            userId: user.id,
            dealId: deal.id,
            direction: 'OUT',
            quantity: next.quantity,
            grams: next.grams,
            fineGrams: next.fineGrams,
            note: `Satış ${dealNo}`,
          },
        });
      }
      return deal;
    });
  }

  async voidDeal(id: string, branchId: string, user: AuthUser) {
    const deal = await this.prisma.goldCounterDeal.findFirst({
      where: { id, branchId, deletedAt: null },
    });
    if (!deal) throw new NotFoundException('Tezgâh işlemi bulunamadı');
    if (deal.status !== 'POSTED') {
      throw new BadRequestException('Yalnızca işlenmiş tezgâh işlemi iptal edilebilir');
    }

    const fineGrams = stockFineGramsOf(deal);
    const iqdAmount = Number(deal.iqdAmount);
    const buy = deal.dealType === 'BUY';
    const quoteCurrency = (deal as { currencyCode?: string }).currencyCode || (await this.quoteCurrency(branchId));

    return this.prisma.$transaction(async (tx) => {
      await assertBusinessDayOpen(tx, branchId);
      const iqdDrawer = await requireOpenCurrencyDrawer(tx, branchId, quoteCurrency);
      const metalDrawer = await tx.cashDrawer.findFirst({
        where: { branchId, code: `D-${deal.metalCode}`, deletedAt: null },
      });
      if (!metalDrawer) throw new BadRequestException(`${deal.metalCode} çekmecesi yok`);
      if (metalDrawer.status !== 'OPEN') {
        throw new BadRequestException(
          `${metalDrawer.name} kapalı. Kapalı çekmecede fiş veya kasa işlemi yapılamaz. Önce çekmeceyi açın.`,
        );
      }
      const iqdAccount = await tx.cashAccount.findFirst({
        where: { branchId, currencyCode: quoteCurrency, deletedAt: null },
      });
      const metalAccount = await tx.cashAccount.findFirst({
        where: { branchId, currencyCode: deal.metalCode, deletedAt: null },
      });
      if (!iqdAccount || !metalAccount) {
        throw new BadRequestException(`${quoteCurrency} veya maden kasası tanımlı değil`);
      }

      if (buy) {
        await assertCashAccountCanPay(tx, {
          cashAccountId: metalAccount.id,
          currencyCode: deal.metalCode,
          amount: fineGrams,
        });
        await assertDrawerCanPay(tx as never, {
          branchId,
          drawerId: metalDrawer.id,
          currencyCode: deal.metalCode,
          amount: fineGrams,
        });
      } else {
        await assertBranchCurrencyCanPay(tx, {
          branchId,
          currencyCode: quoteCurrency,
          amount: iqdAmount,
        });
        await assertDrawerCanPay(tx as never, {
          branchId,
          drawerId: iqdDrawer.id,
          currencyCode: quoteCurrency,
          amount: iqdAmount,
        });
      }

      await tx.cashTransaction.create({
        data: {
          branchId,
          cashAccountId: metalAccount.id,
          cashDrawerId: metalDrawer.id,
          currencyCode: deal.metalCode,
          debit: buy ? 0 : fineGrams,
          credit: buy ? fineGrams : 0,
          description: `Tezgâh iptal ${deal.dealNo}`,
          refType: 'GOLD_COUNTER_VOID',
          refId: deal.id,
        },
      });
      await tx.cashTransaction.create({
        data: {
          branchId,
          cashAccountId: iqdAccount.id,
          cashDrawerId: iqdDrawer.id,
          currencyCode: quoteCurrency,
          debit: buy ? iqdAmount : 0,
          credit: buy ? 0 : iqdAmount,
          description: `Tezgâh iptal ${deal.dealNo}`,
          refType: 'GOLD_COUNTER_VOID',
          refId: deal.id,
        },
      });

      if (deal.catalogProductId) {
        const product = await tx.goldCatalogProduct.findFirst({
          where: { id: deal.catalogProductId, branchId, deletedAt: null },
        });
        if (product) {
          const restored = applyCatalogStockRestore(
            {
              piece: product.piece,
              unitGrams: product.unitGrams == null ? null : Number(product.unitGrams),
              stockQty: Number(product.stockQty),
              stockGrams: Number(product.stockGrams),
              purity: Number(product.purity),
            },
            Number(deal.quantity),
            Number(deal.grams),
          );
          await tx.goldCatalogProduct.update({
            where: { id: product.id },
            data: { stockQty: restored.stockQty, stockGrams: restored.stockGrams },
          });
          await tx.goldCatalogStockMove.create({
            data: {
              branchId,
              productId: product.id,
              userId: user.id,
              dealId: deal.id,
              direction: 'IN',
              quantity: restored.quantity,
              grams: restored.grams,
              fineGrams: restored.fineGrams,
              note: `Satış iptal ${deal.dealNo}`,
            },
          });
        }
      }

      return tx.goldCounterDeal.update({
        where: { id: deal.id },
        data: { status: 'VOIDED', description: deal.description ?? `İptal: ${user.username}` },
        include: DEAL_INCLUDE,
      });
    });
  }

  async listProducts(branchId: string) {
    const quoteCurrency = await this.quoteCurrency(branchId);
    const quoteXau = await this.quote(branchId, 'XAU').catch(() => null);
    const quoteXag = await this.quote(branchId, 'XAG').catch(() => null);
    const rows = await this.prisma.goldCatalogProduct.findMany({
      where: { branchId, deletedAt: null, active: true },
      orderBy: { name: 'asc' },
    });
    return rows.map((row) => {
      const quote = row.metalCode === 'XAG' ? quoteXag : quoteXau;
      const grams = row.piece ? Number(row.unitGrams ?? 0) : 1;
      const sellRate = quote?.sellRatePerGram ?? 0;
      const sellPrice = grams * Number(row.purity) * sellRate;
      return {
        id: row.id,
        name: row.name,
        productKind: row.productKind,
        metalCode: row.metalCode,
        purity: Number(row.purity),
        piece: row.piece,
        unitGrams: row.unitGrams == null ? null : Number(row.unitGrams),
        stockQty: Number(row.stockQty),
        stockGrams: Number(row.stockGrams),
        imageUrl: row.imageUrl
          ? `${row.imageUrl}?v=${encodeURIComponent(row.updatedAt.toISOString())}`
          : row.imageUrl,
        barcode: row.barcode,
        modelCode: row.modelCode,
        laborAmount: Number(row.laborAmount),
        milyem: Math.round(Number(row.purity) * 1000),
        fineGrams: +(
          (row.piece ? Number(row.unitGrams ?? 0) * Number(row.stockQty) : Number(row.stockGrams)) *
          Number(row.purity)
        ).toFixed(4),
        sellRatePerGram: sellRate,
        sellPrice: quoteCurrency === 'TRY' ? Math.round(sellPrice * 100) / 100 : Math.round(sellPrice),
        quoteCurrency,
      };
    });
  }

  async uploadProductImage(input: { mimeType?: string; dataBase64?: string }) {
    return storeGoldImage(input);
  }

  openProductImage(fileName: string) {
    const path = goldImagePath(fileName);
    if (!existsSync(path)) throw new NotFoundException('Görsel bulunamadı');
    return { stream: createReadStream(path), contentType: goldImageContentType(fileName) };
  }

  async createProduct(
    input: {
      branchId: string;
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
    },
  ) {
    this.assertMetal(input.metalCode);
    const name = String(input.name || '').trim();
    if (name.length < 2) throw new BadRequestException('Ürün adı gerekli');
    const productKind: GoldProductKind = isGoldProductKind(input.productKind) ? input.productKind : 'GRAM';
    const preset = GOLD_PRODUCTS[productKind];
    if (!preset.metals.includes(input.metalCode as 'XAU' | 'XAG')) {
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
      purity = normalizePurity(Number(input.purity ?? (input.metalCode === 'XAG' ? 0.925 : preset.defaultPurity)));
    } catch {
      throw new BadRequestException('Milyem / ayar geçersiz');
    }
    const imageUrl = String(input.imageUrl || '').trim();
    if (!imageUrl.startsWith('/api/gold-counter/images/')) {
      throw new BadRequestException('Ürün görseli yüklenmelidir');
    }
    const barcode = String(input.barcode || '').trim() || null;
    if (barcode) {
      const clash = await this.prisma.goldCatalogProduct.findFirst({
        where: { branchId: input.branchId, barcode, deletedAt: null },
      });
      if (clash) throw new BadRequestException('Bu barkod başka bir üründe kullanılıyor');
    }
    return this.prisma.goldCatalogProduct.create({
      data: {
        branchId: input.branchId,
        name,
        productKind,
        metalCode: input.metalCode,
        purity,
        piece,
        unitGrams,
        imageUrl,
        barcode,
        modelCode: String(input.modelCode || '').trim() || null,
        laborAmount: Number(input.laborAmount) || 0,
      },
    });
  }

  async stockInProduct(
    productId: string,
    input: { branchId: string; quantity?: number; grams?: number },
    user: AuthUser,
  ) {
    const product = await this.prisma.goldCatalogProduct.findFirst({
      where: { id: productId, branchId: input.branchId, deletedAt: null, active: true },
    });
    if (!product) throw new NotFoundException('Vitrin ürünü bulunamadı');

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
        input,
      );
    } catch (err) {
      throw new BadRequestException(err instanceof Error ? err.message : 'Stok girişi geçersiz');
    }

    return this.prisma.$transaction(async (tx) => {
      await assertBusinessDayOpen(tx, input.branchId);
      await ensureCurrencyTill(tx as never, input.branchId, product.metalCode);
      const metalDrawer = await tx.cashDrawer.findFirst({
        where: { branchId: input.branchId, code: `D-${product.metalCode}`, deletedAt: null },
      });
      if (!metalDrawer) {
        throw new BadRequestException(`${product.metalCode} çekmecesi yok. Önce maden kasasını hazırlayın.`);
      }
      if (metalDrawer.status !== 'OPEN') {
        throw new BadRequestException(
          `${metalDrawer.name} kapalı. Kapalı çekmecede fiş veya kasa işlemi yapılamaz. Önce çekmeceyi açın.`,
        );
      }
      const metalAccount = await tx.cashAccount.findFirst({
        where: { branchId: input.branchId, currencyCode: product.metalCode, deletedAt: null },
      });
      if (!metalAccount) throw new BadRequestException('Maden kasası tanımlı değil');

      const updated = await tx.goldCatalogProduct.update({
        where: { id: product.id },
        data: { stockQty: delta.stockQty, stockGrams: delta.stockGrams },
      });
      await tx.goldCatalogStockMove.create({
        data: {
          branchId: input.branchId,
          productId: product.id,
          userId: user.id,
          direction: 'IN',
          quantity: delta.quantity,
          grams: delta.grams,
          fineGrams: delta.fineGrams,
          note: `Stok girişi ${product.name}`,
        },
      });
      await tx.cashTransaction.create({
        data: {
          branchId: input.branchId,
          cashAccountId: metalAccount.id,
          cashDrawerId: metalDrawer.id,
          currencyCode: product.metalCode,
          debit: delta.fineGrams,
          credit: 0,
          description: `Tezgâh stok girişi ${product.name}`,
          refType: 'GOLD_CATALOG_STOCK',
          refId: product.id,
        },
      });
      return updated;
    });
  }

  async stockAdjustProduct(
    productId: string,
    input: { branchId: string; quantity?: number; grams?: number; note?: string },
    user: AuthUser,
  ) {
    const product = await this.prisma.goldCatalogProduct.findFirst({
      where: { id: productId, branchId: input.branchId, deletedAt: null, active: true },
    });
    if (!product) throw new NotFoundException('Vitrin ürünü bulunamadı');

    let delta;
    try {
      delta = applyCatalogStockAdjust(
        {
          piece: product.piece,
          unitGrams: product.unitGrams == null ? null : Number(product.unitGrams),
          stockQty: Number(product.stockQty),
          stockGrams: Number(product.stockGrams),
          purity: Number(product.purity),
        },
        input,
      );
    } catch (err) {
      throw new BadRequestException(err instanceof Error ? err.message : 'Stok düzeltmesi geçersiz');
    }

    if (delta.direction === 'NONE') return product;

    return this.prisma.$transaction(async (tx) => {
      await assertBusinessDayOpen(tx, input.branchId);
      await ensureCurrencyTill(tx as never, input.branchId, product.metalCode);
      const metalDrawer = await tx.cashDrawer.findFirst({
        where: { branchId: input.branchId, code: `D-${product.metalCode}`, deletedAt: null },
      });
      if (!metalDrawer) {
        throw new BadRequestException(`${product.metalCode} çekmecesi yok. Önce maden kasasını hazırlayın.`);
      }
      if (metalDrawer.status !== 'OPEN') {
        throw new BadRequestException(
          `${metalDrawer.name} kapalı. Kapalı çekmecede fiş veya kasa işlemi yapılamaz. Önce çekmeceyi açın.`,
        );
      }
      const metalAccount = await tx.cashAccount.findFirst({
        where: { branchId: input.branchId, currencyCode: product.metalCode, deletedAt: null },
      });
      if (!metalAccount) throw new BadRequestException('Maden kasası tanımlı değil');

      if (delta.direction === 'OUT') {
        await assertCashAccountCanPay(tx, {
          cashAccountId: metalAccount.id,
          currencyCode: product.metalCode,
          amount: delta.fineGrams,
        });
        await assertDrawerCanPay(tx as never, {
          branchId: input.branchId,
          drawerId: metalDrawer.id,
          currencyCode: product.metalCode,
          amount: delta.fineGrams,
        });
      }

      const updated = await tx.goldCatalogProduct.update({
        where: { id: product.id },
        data: { stockQty: delta.stockQty, stockGrams: delta.stockGrams },
      });
      await tx.goldCatalogStockMove.create({
        data: {
          branchId: input.branchId,
          productId: product.id,
          userId: user.id,
          direction: delta.direction,
          quantity: delta.quantity,
          grams: delta.grams,
          fineGrams: delta.fineGrams,
          note: input.note?.trim() || `Stok düzeltme ${product.name}`,
        },
      });
      await tx.cashTransaction.create({
        data: {
          branchId: input.branchId,
          cashAccountId: metalAccount.id,
          cashDrawerId: metalDrawer.id,
          currencyCode: product.metalCode,
          debit: delta.direction === 'IN' ? delta.fineGrams : 0,
          credit: delta.direction === 'OUT' ? delta.fineGrams : 0,
          description: `Tezgâh stok düzeltme ${product.name}`,
          refType: 'GOLD_CATALOG_STOCK',
          refId: product.id,
        },
      });
      return updated;
    });
  }

  private assertMetal(metalCode: string) {
    if (!METAL_CODES.has(metalCode)) {
      throw new BadRequestException('Tezgâh işlemi yalnızca XAU veya XAG içindir');
    }
  }

  private async latestFreeRate(branchId: string, currencyCode: string) {
    const row = await this.prisma.exchangeRate.findFirst({
      where: { branchId, currencyCode, rateType: 'FREE', deletedAt: null },
      orderBy: { effectiveAt: 'desc' },
    });
    return {
      buyRate: row ? Number(row.buyRate) : 0,
      sellRate: row ? Number(row.sellRate) : 0,
    };
  }
}
