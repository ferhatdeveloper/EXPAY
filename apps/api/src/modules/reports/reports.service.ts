import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { computeFifoProfit, type FifoEvent } from './fifo-profit';
import { ExchangeXmlService } from './exchange-xml.service';

interface RangeParams {
  branchId?: string;
  startDate?: Date;
  endDate?: Date;
  // Yeni kısa isimler — `from` ve `to` takma adları.
  from?: Date;
  to?: Date;
  userId?: string;
  currencyCode?: string;
}

/** RangeParams içinden etkin start/end çıkar — `from`/`to` takma adlarını da kabul eder. */
function pickRange(p: RangeParams): { startDate?: Date; endDate?: Date } {
  return {
    startDate: p.startDate ?? p.from,
    endDate: p.endDate ?? p.to,
  };
}

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly exchangeXml: ExchangeXmlService,
  ) {}

  // R-10: branchId zorunlu kontrolü
  private requireBranchId(branchId: string | undefined | null, op: string): string {
    if (!branchId) {
      throw new BadRequestException(
        `branchId is required for ${op} (R-10: branch isolation)`,
      );
    }
    return branchId;
  }

  // ===== Fiş Listeleme =====
  receiptList(p: RangeParams) {
    const { startDate, endDate } = pickRange(p);
    return this.prisma.vezneReceipt.findMany({
      where: {
        deletedAt: null,
        ...(p.branchId ? { branchId: p.branchId } : {}),
        ...(p.userId ? { userId: p.userId } : {}),
        ...(p.currencyCode ? { currencyCode: p.currencyCode } : {}),
        ...(startDate || endDate
          ? { receiptDate: { ...(startDate ? { gte: startDate } : {}), ...(endDate ? { lte: endDate } : {}) } }
          : {}),
      },
      include: { user: { select: { id: true, username: true, fullName: true } }, currency: true, cashDrawer: true },
      orderBy: { receiptDate: 'desc' },
    });
  }

  // ===== Günlük Fiş Detay =====
  async dailyDetail(p: RangeParams) {
    const receipts = await this.receiptList(p);
    const grouped: Record<string, typeof receipts> = {};
    for (const r of receipts) {
      const key = new Date(r.receiptDate).toISOString().slice(0, 10);
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(r);
    }
    return Object.entries(grouped).map(([date, items]) => ({
      date,
      count: items.length,
      totalTry: items.reduce((s, i) => s + Number(i.tryAmount), 0),
      totalForeign: items.reduce((s, i) => s + Number(i.foreignAmount), 0),
      items,
    }));
  }

  // ===== Karlılık Raporu — branchId ZORUNLU (R-10) =====
  async profitability(p: RangeParams) {
    const branchId = this.requireBranchId(p.branchId, 'profitability');
    const receipts = (await this.receiptList({ ...p, branchId })).filter(
      (r) => r.status === 'POSTED' || r.status === 'CORRECTED',
    );
    const marks = await this.markRatesByBranchCurrency(branchId);
    const by: Record<
      string,
      {
        buyCount: number;
        sellCount: number;
        totalBuyTry: number;
        totalSellTry: number;
        spreadProfit: number;
        feeProfit: number;
        profit: number;
        grossProfitTry: number;
      }
    > = {};
    const bucket = (key: string) => {
      if (!by[key]) {
        by[key] = {
          buyCount: 0,
          sellCount: 0,
          totalBuyTry: 0,
          totalSellTry: 0,
          spreadProfit: 0,
          feeProfit: 0,
          profit: 0,
          grossProfitTry: 0,
        };
      }
      return by[key];
    };
    for (const r of receipts) {
      const row = bucket(r.currencyCode);
      const fee = Number(r.feeTotal ?? 0);
      row.feeProfit += fee;
      if (r.receiptType === 'BUY') {
        row.buyCount += 1;
        row.totalBuyTry += Number(r.tryAmount);
        const markSell = marks[r.currencyCode]?.sellRate || Number(r.rate);
        row.spreadProfit += (markSell - Number(r.rate)) * Number(r.foreignAmount);
      } else if (r.receiptType === 'SELL') {
        row.sellCount += 1;
        row.totalSellTry += Number(r.tryAmount);
        const markBuy = marks[r.currencyCode]?.buyRate || Number(r.rate);
        row.spreadProfit += (Number(r.rate) - markBuy) * Number(r.foreignAmount);
      }
      row.profit = row.spreadProfit + row.feeProfit;
      row.grossProfitTry = row.profit;
    }

    const { startDate, endDate } = pickRange(p);
    const transfers = await this.prisma.moneyTransfer.findMany({
      where: {
        branchId,
        deletedAt: null,
        status: { in: ['POSTED', 'PAID_OUT'] },
        feeTotal: { gt: 0 },
        ...(startDate || endDate
          ? {
              createdAt: {
                ...(startDate ? { gte: startDate } : {}),
                ...(endDate ? { lte: endDate } : {}),
              },
            }
          : {}),
      },
    });
    for (const transfer of transfers) {
      const row = bucket(transfer.currencyCode);
      const rate = transfer.currencyCode === 'IQD' ? 1 : Number(transfer.appliedRate ?? 1);
      row.feeProfit += Number(transfer.feeTotal ?? 0) * rate;
      row.profit = row.spreadProfit + row.feeProfit;
      row.grossProfitTry = row.profit;
    }

    return Object.entries(by).map(([currency, v]) => ({
      currency,
      ...v,
      grossProfitTry: v.grossProfitTry,
    }));
  }

  async fifoProfit(p: RangeParams) {
    const branchId = this.requireBranchId(p.branchId, 'fifoProfit');
    const { startDate, endDate } = pickRange(p);
    const inRange = (at: Date) => {
      if (startDate && at < startDate) return false;
      if (endDate && at > endDate) return false;
      return true;
    };

    const receipts = await this.prisma.vezneReceipt.findMany({
      where: {
        branchId,
        deletedAt: null,
        status: { in: ['POSTED', 'CORRECTED'] },
        receiptType: { in: ['BUY', 'SELL'] },
        ...(endDate ? { receiptDate: { lte: endDate } } : {}),
      },
      orderBy: { receiptDate: 'asc' },
    });
    const arbitrage = await this.prisma.arbitrageDeal.findMany({
      where: {
        branchId,
        deletedAt: null,
        status: 'POSTED',
        ...(endDate ? { dealDate: { lte: endDate } } : {}),
      },
    });
    const gold = await this.prisma.goldCounterDeal.findMany({
      where: {
        branchId,
        deletedAt: null,
        status: 'POSTED',
        ...(endDate ? { dealDate: { lte: endDate } } : {}),
      },
    });

    const events: FifoEvent[] = [];
    for (const r of receipts) {
      events.push({
        currencyCode: r.currencyCode,
        kind: r.receiptType === 'BUY' ? 'IN' : 'OUT',
        qty: Number(r.foreignAmount),
        iqdAmount: Number(r.tryAmount),
        at: r.receiptDate,
        ref: r.receiptNo,
        countProfit: r.receiptType === 'SELL' ? inRange(r.receiptDate) : true,
      });
    }
    for (const d of arbitrage) {
      events.push({
        currencyCode: d.fromCurrency,
        kind: 'IN',
        qty: Number(d.fromAmount),
        iqdAmount: Number(d.iqdEquivalent),
        at: d.dealDate,
        ref: d.dealNo,
      });
      events.push({
        currencyCode: d.toCurrency,
        kind: 'OUT',
        qty: Number(d.toAmount),
        iqdAmount: Number(d.iqdEquivalent),
        at: d.dealDate,
        ref: d.dealNo,
        countProfit: inRange(d.dealDate),
      });
    }
    for (const d of gold) {
      const storedFine = Number(d.fineGrams);
      const qty =
        storedFine > 0
          ? storedFine
          : (Number(d.grams) - Number(d.fireGrams ?? 0)) * Number(d.purity);
      const metalIqd = Number(d.metalIqd);
      events.push({
        currencyCode: d.metalCode,
        kind: d.dealType === 'BUY' ? 'IN' : 'OUT',
        qty,
        iqdAmount: metalIqd > 0 ? metalIqd : Number(d.iqdAmount),
        at: d.dealDate,
        ref: d.dealNo,
        countProfit: d.dealType === 'SELL' ? inRange(d.dealDate) : true,
      });
    }
    return computeFifoProfit(events);
  }

  dailyExchangeXml(branchId: string, date: string) {
    return this.exchangeXml.dailyXml(branchId, date);
  }

  receiptExchangeXml(receiptId: string) {
    return this.exchangeXml.receiptXml(receiptId);
  }

  // ===== Personel Değerlendirme =====
  async personnel(p: RangeParams) {
    const receipts = await this.receiptList(p);
    const by: Record<
      string,
      {
        id: string;
        userId: string;
        fullName: string;
        username: string;
        vezneCode: string | null;
        transactionCount: number;
        count: number;
        totalVolume: number;
        totalTry: number;
        totalForeign: number;
        grossProfit: number;
      }
    > = {};
    for (const r of receipts) {
      const uid = r.userId;
      if (!by[uid]) {
        by[uid] = {
          id: r.user.id,
          userId: uid,
          fullName: r.user.fullName,
          username: r.user.username,
          vezneCode: r.cashDrawer?.code ?? null,
          transactionCount: 0,
          count: 0,
          totalVolume: 0,
          totalTry: 0,
          totalForeign: 0,
          grossProfit: 0,
        };
      }
      by[uid].transactionCount += 1;
      by[uid].count += 1;
      by[uid].totalVolume += Number(r.tryAmount);
      by[uid].totalTry += Number(r.tryAmount);
      by[uid].totalForeign += Number(r.foreignAmount);
      // Basit brüt kâr tahmini: spread (BUY/SELL farkı) yerine sabit %0.5 yayılım kârı
      by[uid].grossProfit += Number(r.tryAmount) * 0.005;
    }
    return Object.values(by);
  }

  // ===== Kasa Defteri =====
  cashLedger(p: RangeParams & { cashAccountId?: string }) {
    const { startDate, endDate } = pickRange(p);
    return this.prisma.cashTransaction.findMany({
      where: {
        deletedAt: null,
        ...(p.branchId ? { branchId: p.branchId } : {}),
        ...(p.cashAccountId ? { cashAccountId: p.cashAccountId } : {}),
        ...(startDate || endDate
          ? { txnDate: { ...(startDate ? { gte: startDate } : {}), ...(endDate ? { lte: endDate } : {}) } }
          : {}),
      },
      include: { cashAccount: true, currency: true },
      orderBy: { txnDate: 'asc' },
    });
  }

  /**
   * Komisyon Gelir Raporu — Vezne fiş masrafları + Para transferi komisyonları.
   * feeExpected = olması gereken, feeTotal = alınan.
   * Kaynak filtresi: ALL | VEZNE | TRANSFER
   */
  async commissionIncome(
    p: RangeParams & { source?: 'ALL' | 'VEZNE' | 'TRANSFER' },
  ) {
    const branchId = this.requireBranchId(p.branchId, 'commissionIncome');
    const { startDate, endDate } = pickRange(p);
    const source = p.source ?? 'ALL';

    type Row = {
      id: string;
      source: 'VEZNE' | 'TRANSFER';
      refNo: string;
      date: Date;
      currencyCode: string;
      amount: number;
      feeIncluded: boolean;
      feePercent: number;
      feeFixed: number;
      feeExpected: number;
      feeCollected: number;
      variance: number;
      userId: string;
      userName: string;
      description: string | null;
    };

    const rows: Row[] = [];

    if (source === 'ALL' || source === 'VEZNE') {
      const receipts = await this.prisma.vezneReceipt.findMany({
        where: {
          branchId,
          deletedAt: null,
          status: { in: ['POSTED', 'CORRECTED'] },
          feeTotal: { gt: 0 },
          ...(startDate || endDate
            ? {
                receiptDate: {
                  ...(startDate ? { gte: startDate } : {}),
                  ...(endDate ? { lte: endDate } : {}),
                },
              }
            : {}),
        },
        include: {
          user: { select: { id: true, fullName: true, username: true } },
        },
        orderBy: { receiptDate: 'desc' },
      });

      for (const r of receipts) {
        const expected = Number(r.feeExpected ?? 0);
        const collected = Number(r.feeTotal ?? 0);
        rows.push({
          id: r.id,
          source: 'VEZNE',
          refNo: r.receiptNo,
          date: r.receiptDate,
          currencyCode: 'IQD',
          amount: Number(r.tryAmount),
          feeIncluded: Boolean(r.feeIncluded),
          feePercent: Number(r.feePercent ?? 0),
          feeFixed: Number(r.feeFixed ?? 0),
          feeExpected: expected,
          feeCollected: collected,
          variance: collected - expected,
          userId: r.userId,
          userName: r.user?.fullName ?? r.user?.username ?? '—',
          description: r.description,
        });
      }
    }

    if (source === 'ALL' || source === 'TRANSFER') {
      const transfers = await this.prisma.moneyTransfer.findMany({
        where: {
          branchId,
          deletedAt: null,
          status: { in: ['POSTED', 'PAID_OUT'] },
          feeTotal: { gt: 0 },
          ...(startDate || endDate
            ? {
                createdAt: {
                  ...(startDate ? { gte: startDate } : {}),
                  ...(endDate ? { lte: endDate } : {}),
                },
              }
            : {}),
        },
        include: {
          user: { select: { id: true, fullName: true, username: true } },
        },
        orderBy: { createdAt: 'desc' },
      });

      for (const t of transfers) {
        const expected = Number(t.feeExpected ?? 0);
        const collected = Number(t.feeTotal ?? 0);
        // Transfer fee genelde işlem dövizinde; IQD karşılığı için appliedRate kullan
        const rate = Number(t.appliedRate ?? 1);
        const collectedIqd = +(collected * rate).toFixed(4);
        const expectedIqd = +(expected * rate).toFixed(4);
        rows.push({
          id: t.id,
          source: 'TRANSFER',
          refNo: t.transferNo,
          date: t.postedAt ?? t.createdAt,
          currencyCode: t.currencyCode,
          amount: Number(t.amount),
          feeIncluded: Boolean(t.feeIncluded),
          feePercent: Number(t.feePercent ?? 0),
          feeFixed: Number(t.feeFixed ?? 0),
          feeExpected: expectedIqd,
          feeCollected: collectedIqd,
          variance: collectedIqd - expectedIqd,
          userId: t.userId,
          userName: t.user?.fullName ?? t.user?.username ?? '—',
          description: t.notes,
        });
      }
    }

    rows.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    const summary = {
      totalCollected: rows.reduce((s, r) => s + r.feeCollected, 0),
      totalExpected: rows.reduce((s, r) => s + r.feeExpected, 0),
      totalVariance: rows.reduce((s, r) => s + r.variance, 0),
      count: rows.length,
      vezneCount: rows.filter((r) => r.source === 'VEZNE').length,
      transferCount: rows.filter((r) => r.source === 'TRANSFER').length,
      vezneCollected: rows
        .filter((r) => r.source === 'VEZNE')
        .reduce((s, r) => s + r.feeCollected, 0),
      transferCollected: rows
        .filter((r) => r.source === 'TRANSFER')
        .reduce((s, r) => s + r.feeCollected, 0),
      includedCount: rows.filter((r) => r.feeIncluded).length,
      excludedCount: rows.filter((r) => !r.feeIncluded).length,
    };

    return { summary, items: rows };
  }

  /** Kapanış yoksa serbest kuru kullan; ikisi de yoksa 0 döner ve çağıran fiş kuruna düşer. */
  private async markRatesByBranchCurrency(branchId?: string): Promise<Record<string, { buyRate: number; sellRate: number }>> {
    if (!branchId) return {};
    const out: Record<string, { buyRate: number; sellRate: number }> = {};
    const currencies = await this.prisma.currency.findMany({ where: { active: true } });
    for (const c of currencies) {
      const closing = await this.prisma.exchangeRate.findFirst({
        where: { branchId, currencyCode: c.code, rateType: 'CLOSING', deletedAt: null },
        orderBy: { effectiveAt: 'desc' },
      });
      const free =
        closing && Number(closing.buyRate) > 0 && Number(closing.sellRate) > 0
          ? null
          : await this.prisma.exchangeRate.findFirst({
              where: { branchId, currencyCode: c.code, rateType: 'FREE', deletedAt: null },
              orderBy: { effectiveAt: 'desc' },
            });
      const source = closing && Number(closing.buyRate) > 0 && Number(closing.sellRate) > 0 ? closing : free;
      out[c.code] = source
        ? { buyRate: Number(source.buyRate), sellRate: Number(source.sellRate) }
        : { buyRate: 0, sellRate: 0 };
    }
    return out;
  }
}