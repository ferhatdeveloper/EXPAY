import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AuthUser } from '@doviz/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { GoldCounterService } from '../gold-counter/gold-counter.service';
import { fineGramsOf, isMetalCode, normalizePurity } from '../gold-counter/gold-pricing';
import { resolveQuoteCurrency } from '../gold-counter/gold-quote';
import { countAdjustTarget, countHasDiff, fireGramsOfJob } from './jeweler-count';

const JOB_KINDS = new Set(['REPAIR', 'WORKSHOP']);
const JOB_STATUSES = new Set(['RECEIVED', 'IN_PROGRESS', 'READY', 'DELIVERED', 'CANCELLED']);

const JOB_INCLUDE = {
  user: { select: { id: true, username: true, fullName: true } },
  customer: { select: { id: true, code: true, fullName: true } },
  catalogProduct: { select: { id: true, name: true, barcode: true } },
} as const;

@Injectable()
export class JewelerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gold: GoldCounterService,
  ) {}

  private async nextNo(branchId: string, prefix: string, table: 'job' | 'count') {
    const count =
      table === 'job'
        ? await this.prisma.goldWorkshopJob.count({ where: { branchId } })
        : await this.prisma.goldInventoryCount.count({ where: { branchId } });
    return `${prefix}-${String(count + 1).padStart(5, '0')}`;
  }

  async listJobs(branchId: string) {
    return this.prisma.goldWorkshopJob.findMany({
      where: { branchId, deletedAt: null },
      include: JOB_INCLUDE,
      orderBy: { createdAt: 'desc' },
      take: 120,
    });
  }

  async createJob(
    input: {
      branchId: string;
      jobKind?: string;
      customerId?: string;
      catalogProductId?: string;
      craftsmanName?: string;
      productName: string;
      barcode?: string;
      metalCode?: string;
      purity?: number;
      gramsIn: number;
      laborAmount?: number;
      dueDate?: string;
      note?: string;
    },
    user: AuthUser,
  ) {
    const jobKind = JOB_KINDS.has(String(input.jobKind)) ? String(input.jobKind) : 'REPAIR';
    const productName = String(input.productName || '').trim();
    if (productName.length < 2) throw new BadRequestException('Ürün adı gerekli');
    const metalCode = input.metalCode || 'XAU';
    if (!isMetalCode(metalCode)) throw new BadRequestException('Maden kodu geçersiz');
    const gramsIn = Number(input.gramsIn);
    if (!(gramsIn > 0)) throw new BadRequestException('Giriş gramı gerekli');
    let purity: number;
    try {
      purity = normalizePurity(Number(input.purity ?? (metalCode === 'XAG' ? 0.925 : 0.916)));
    } catch {
      throw new BadRequestException('Milyem / ayar geçersiz');
    }
    if (input.customerId) {
      const customer = await this.prisma.customer.findFirst({
        where: { id: input.customerId, branchId: input.branchId, deletedAt: null },
      });
      if (!customer) throw new BadRequestException('Cari bulunamadı');
    }
    if (input.catalogProductId) {
      const product = await this.prisma.goldCatalogProduct.findFirst({
        where: { id: input.catalogProductId, branchId: input.branchId, deletedAt: null },
      });
      if (!product) throw new BadRequestException('Vitrin ürünü bulunamadı');
    }
    const branch = await this.prisma.branch.findFirst({
      where: { id: input.branchId, deletedAt: null },
      select: { country: true },
    });
    const currencyCode = resolveQuoteCurrency({ country: branch?.country });
    const jobNo = await this.nextNo(input.branchId, jobKind === 'WORKSHOP' ? 'AT' : 'TM', 'job');
    return this.prisma.goldWorkshopJob.create({
      data: {
        branchId: input.branchId,
        userId: user.id,
        customerId: input.customerId || null,
        catalogProductId: input.catalogProductId || null,
        jobNo,
        jobKind,
        craftsmanName: String(input.craftsmanName || '').trim() || null,
        productName,
        barcode: String(input.barcode || '').trim() || null,
        metalCode,
        purity,
        gramsIn,
        laborAmount: Number(input.laborAmount) || 0,
        currencyCode,
        dueDate: input.dueDate ? new Date(input.dueDate) : null,
        note: String(input.note || '').trim() || null,
      },
      include: JOB_INCLUDE,
    });
  }

  async updateJobStatus(
    id: string,
    input: {
      branchId: string;
      status: string;
      gramsOut?: number;
      laborAmount?: number;
      note?: string;
    },
  ) {
    const job = await this.prisma.goldWorkshopJob.findFirst({
      where: { id, branchId: input.branchId, deletedAt: null },
    });
    if (!job) throw new NotFoundException('İş emri bulunamadı');
    if (job.status === 'DELIVERED' || job.status === 'CANCELLED') {
      throw new BadRequestException('Kapanmış iş emri değiştirilemez');
    }
    const status = String(input.status || '');
    if (!JOB_STATUSES.has(status)) throw new BadRequestException('Durum geçersiz');
    let gramsOut = job.gramsOut == null ? null : Number(job.gramsOut);
    let fireGrams = Number(job.fireGrams);
    if (input.gramsOut != null) {
      gramsOut = Number(input.gramsOut);
      try {
        fireGrams = fireGramsOfJob(Number(job.gramsIn), gramsOut);
      } catch (err) {
        throw new BadRequestException(err instanceof Error ? err.message : 'Gram geçersiz');
      }
    }
    if ((status === 'READY' || status === 'DELIVERED') && gramsOut == null) {
      gramsOut = Number(job.gramsIn);
      fireGrams = 0;
    }
    return this.prisma.goldWorkshopJob.update({
      where: { id: job.id },
      data: {
        status,
        gramsOut,
        fireGrams,
        laborAmount: input.laborAmount == null ? job.laborAmount : Number(input.laborAmount) || 0,
        note: input.note == null ? job.note : String(input.note).trim() || null,
        deliveredAt: status === 'DELIVERED' ? new Date() : job.deliveredAt,
      },
      include: JOB_INCLUDE,
    });
  }

  async listCounts(branchId: string) {
    return this.prisma.goldInventoryCount.findMany({
      where: { branchId, deletedAt: null },
      include: {
        user: { select: { id: true, fullName: true } },
        _count: { select: { lines: true } },
      },
      orderBy: { countedAt: 'desc' },
      take: 40,
    });
  }

  async getCount(id: string, branchId: string) {
    const row = await this.prisma.goldInventoryCount.findFirst({
      where: { id, branchId, deletedAt: null },
      include: {
        user: { select: { id: true, fullName: true } },
        lines: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                barcode: true,
                piece: true,
                purity: true,
                metalCode: true,
                productKind: true,
              },
            },
          },
          orderBy: { product: { name: 'asc' } },
        },
      },
    });
    if (!row) throw new NotFoundException('Sayım fişi bulunamadı');
    return row;
  }

  async createCount(branchId: string, user: AuthUser, note?: string) {
    const open = await this.prisma.goldInventoryCount.findFirst({
      where: { branchId, status: 'OPEN', deletedAt: null },
    });
    if (open) throw new BadRequestException('Açık sayım fişi varken yenisi açılamaz');
    const products = await this.prisma.goldCatalogProduct.findMany({
      where: { branchId, deletedAt: null, active: true },
      orderBy: { name: 'asc' },
    });
    if (products.length === 0) throw new BadRequestException('Sayılacak vitrin ürünü yok');
    const countNo = await this.nextNo(branchId, 'SY', 'count');
    return this.prisma.goldInventoryCount.create({
      data: {
        branchId,
        userId: user.id,
        countNo,
        note: String(note || '').trim() || null,
        lines: {
          create: products.map((product) => ({
            productId: product.id,
            systemQty: product.stockQty,
            systemGrams: product.stockGrams,
            countedQty: product.stockQty,
            countedGrams: product.stockGrams,
          })),
        },
      },
      include: { lines: true },
    });
  }

  async updateCountLine(
    countId: string,
    lineId: string,
    input: { branchId: string; countedQty?: number; countedGrams?: number },
  ) {
    const count = await this.prisma.goldInventoryCount.findFirst({
      where: { id: countId, branchId: input.branchId, deletedAt: null },
    });
    if (!count) throw new NotFoundException('Sayım fişi bulunamadı');
    if (count.status !== 'OPEN') throw new BadRequestException('Kapanmış sayım değiştirilemez');
    const line = await this.prisma.goldInventoryCountLine.findFirst({
      where: { id: lineId, countId },
      include: { product: { select: { piece: true, unitGrams: true } } },
    });
    if (!line) throw new NotFoundException('Sayım satırı bulunamadı');
    const countedQty = input.countedQty == null ? Number(line.countedQty) : Number(input.countedQty);
    let countedGrams = input.countedGrams == null ? Number(line.countedGrams) : Number(input.countedGrams);
    if (countedQty < 0 || countedGrams < 0) throw new BadRequestException('Sayım miktarı negatif olamaz');
    if (line.product.piece && input.countedQty != null && input.countedGrams == null) {
      countedGrams = +(countedQty * Number(line.product.unitGrams || 0)).toFixed(4);
    }
    return this.prisma.goldInventoryCountLine.update({
      where: { id: line.id },
      data: { countedQty, countedGrams },
    });
  }

  async postCount(id: string, branchId: string, user: AuthUser) {
    const count = await this.getCount(id, branchId);
    if (count.status !== 'OPEN') throw new BadRequestException('Sayım zaten kapanmış');
    for (const line of count.lines) {
      const live = await this.prisma.goldCatalogProduct.findFirst({
        where: { id: line.productId, branchId, deletedAt: null },
      });
      if (!live) continue;
      const target = countAdjustTarget({
        piece: live.piece,
        countedQty: Number(line.countedQty),
        countedGrams: Number(line.countedGrams),
      });
      const differs = countHasDiff(
        live.piece,
        Number(live.stockQty),
        Number(live.stockGrams),
        Number(line.countedQty),
        Number(line.countedGrams),
      );
      if (!differs) continue;
      await this.gold.stockAdjustProduct(
        live.id,
        { branchId, ...target, note: `Sayım ${count.countNo}` },
        user,
      );
    }
    return this.prisma.goldInventoryCount.update({
      where: { id: count.id },
      data: { status: 'POSTED', postedAt: new Date() },
    });
  }

  async updateProductCard(
    id: string,
    input: { branchId: string; barcode?: string; modelCode?: string; laborAmount?: number },
  ) {
    const product = await this.prisma.goldCatalogProduct.findFirst({
      where: { id, branchId: input.branchId, deletedAt: null },
    });
    if (!product) throw new NotFoundException('Ürün kartı bulunamadı');
    const barcode = input.barcode == null ? product.barcode : String(input.barcode).trim() || null;
    if (barcode) {
      const clash = await this.prisma.goldCatalogProduct.findFirst({
        where: { branchId: input.branchId, barcode, deletedAt: null, NOT: { id } },
      });
      if (clash) throw new BadRequestException('Bu barkod başka bir üründe kullanılıyor');
    }
    return this.prisma.goldCatalogProduct.update({
      where: { id: product.id },
      data: {
        barcode,
        modelCode: input.modelCode == null ? product.modelCode : String(input.modelCode).trim() || null,
        laborAmount: input.laborAmount == null ? product.laborAmount : Number(input.laborAmount) || 0,
      },
    });
  }

  async reports(branchId: string, from?: string, to?: string) {
    const start = from ? new Date(`${from}T00:00:00`) : new Date(new Date().setHours(0, 0, 0, 0));
    const end = to ? new Date(`${to}T23:59:59.999`) : new Date();
    const [products, deals, jobs, lastCount] = await Promise.all([
      this.prisma.goldCatalogProduct.findMany({
        where: { branchId, deletedAt: null, active: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.goldCounterDeal.findMany({
        where: { branchId, deletedAt: null, status: 'POSTED', dealDate: { gte: start, lte: end } },
      }),
      this.prisma.goldWorkshopJob.findMany({
        where: { branchId, deletedAt: null, status: { notIn: ['DELIVERED', 'CANCELLED'] } },
      }),
      this.prisma.goldInventoryCount.findFirst({
        where: { branchId, deletedAt: null },
        orderBy: { countedAt: 'desc' },
        include: { lines: true },
      }),
    ]);

    const stock = products.map((row) => {
      const grams = Number(row.stockGrams);
      const purity = Number(row.purity);
      return {
        id: row.id,
        name: row.name,
        barcode: row.barcode,
        modelCode: row.modelCode,
        metalCode: row.metalCode,
        purity,
        milyem: Math.round(purity * 1000),
        piece: row.piece,
        stockQty: Number(row.stockQty),
        stockGrams: grams,
        fineGrams: fineGramsOf(grams, purity),
        laborAmount: Number(row.laborAmount),
      };
    });

    const totals = { BUY: 0, SELL: 0, SCRAP: 0, gramsBuy: 0, gramsSell: 0, gramsScrap: 0, fineBuy: 0, fineSell: 0 };
    for (const deal of deals) {
      const amount = Number(deal.iqdAmount);
      const grams = Number(deal.grams);
      const fine = Number(deal.fineGrams);
      if (deal.dealKind === 'SCRAP' || deal.dealType === 'BUY' && deal.productKind === 'HURDA') {
        totals.SCRAP += amount;
        totals.gramsScrap += grams;
      } else if (deal.dealType === 'BUY') {
        totals.BUY += amount;
        totals.gramsBuy += grams;
        totals.fineBuy += fine;
      } else {
        totals.SELL += amount;
        totals.gramsSell += grams;
        totals.fineSell += fine;
      }
    }

    const countDiffs =
      lastCount?.lines.filter(
        (line) =>
          Number(line.systemQty) !== Number(line.countedQty) ||
          Number(line.systemGrams) !== Number(line.countedGrams),
      ).length ?? 0;

    return {
      from: start.toISOString(),
      to: end.toISOString(),
      stock,
      stockFineGrams: +stock.reduce((sum, row) => sum + row.fineGrams, 0).toFixed(4),
      stockGrams: +stock.reduce((sum, row) => sum + row.stockGrams, 0).toFixed(4),
      deals: {
        count: deals.length,
        ...totals,
      },
      openJobs: jobs.length,
      lastCount: lastCount
        ? { id: lastCount.id, countNo: lastCount.countNo, status: lastCount.status, diffLines: countDiffs }
        : null,
    };
  }
}
