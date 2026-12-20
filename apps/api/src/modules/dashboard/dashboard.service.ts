import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CurrencyCode } from '@doviz/shared';
import { SettingsService } from '../settings/settings.service';
import { ProjectSettings } from '../settings/settings.schema';

interface DashboardSummary {
  baseCurrency: string;
  defaultPair: {
    base: string;
    quote: string;
    spread: number | null;
    buyRate: number | null;
    sellRate: number | null;
  };
  todayRevenue: { value: number; currency: string; delta: number };
  todayFeeProfit: { value: number; currency: string; delta: number };
  todayTransactions: { value: number; delta: number };
  activeBranches: number;
  avgTicket: { value: number; currency: string; delta: number };
  openAlerts: number;
  topBranches: Array<{ code: string; name: string; revenue: number }>;
  bottomBranches: Array<{ code: string; name: string; revenue: number }>;
  topCurrencies: Array<{ currency: string; count: number }>;
  recentRates: Array<{ currency: string; buy: number | null; sell: number | null }>;
  marketDistribution: { TR: number; IQ: number };
}

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settingsService: SettingsService,
  ) {}

  async summary(tenantId = 'default', branchId?: string): Promise<DashboardSummary> {
    const settings = await this.settingsService.get(tenantId);
    const baseCurrency = settings.reportCurrency ?? settings.baseCurrency;

    const today = this.startOfDay(new Date());
    const yesterday = new Date(today.getTime() - 24 * 60 * 60 * 1000);

    // Bugünkü fişler (tenant'a ait şubeler)
    const accessibleBranches = await this.resolveBranches(tenantId, branchId);
    const branchFilter = accessibleBranches.length
      ? { branchId: { in: accessibleBranches.map((b) => b.id) } }
      : {};

    const todaysReceipts = await this.prisma.vezneReceipt.findMany({
      where: {
        ...branchFilter,
        deletedAt: null,
        status: 'POSTED',
        receiptDate: { gte: today },
      },
      select: {
        id: true,
        tryAmount: true,
        foreignAmount: true,
        currencyCode: true,
        branchId: true,
        receiptType: true,
        feeTotal: true,
      },
    });

    const yesterdaysReceipts = await this.prisma.vezneReceipt.findMany({
      where: {
        ...branchFilter,
        deletedAt: null,
        status: 'POSTED',
        receiptDate: { gte: yesterday, lt: today },
      },
      select: { tryAmount: true, foreignAmount: true, currencyCode: true, feeTotal: true },
    });

    const todayRevenueTry = todaysReceipts.reduce(
      (sum, r) => sum + Number(r.tryAmount ?? 0),
      0,
    );
    const yesterdayRevenueTry = yesterdaysReceipts.reduce(
      (sum, r) => sum + Number(r.tryAmount ?? 0),
      0,
    );
    const revenueDelta = this.computeDelta(todayRevenueTry, yesterdayRevenueTry);

    const todayFeeProfit = await this.collectedFees(branchFilter, today, null);
    const yesterdayFeeProfit = await this.collectedFees(branchFilter, yesterday, today);
    const feeDelta = this.computeDelta(todayFeeProfit, yesterdayFeeProfit);

    const todayTransactionsCount = todaysReceipts.length;
    const yesterdayTransactionsCount = yesterdaysReceipts.length;
    const transactionsDelta = this.computeDelta(
      todayTransactionsCount,
      yesterdayTransactionsCount,
    );

    const avgTicketToday =
      todayTransactionsCount > 0 ? todayRevenueTry / todayTransactionsCount : 0;
    const avgTicketYesterday =
      yesterdayTransactionsCount > 0
        ? yesterdayRevenueTry / yesterdayTransactionsCount
        : 0;
    const avgTicketDelta = this.computeDelta(avgTicketToday, avgTicketYesterday);

    // Şube bazında bugünkü ciro (top 3 + bottom 1)
    const branchRevenue = new Map<string, number>();
    for (const r of todaysReceipts) {
      branchRevenue.set(
        r.branchId,
        (branchRevenue.get(r.branchId) ?? 0) + Number(r.tryAmount ?? 0),
      );
    }
    const allBranches = await this.prisma.branch.findMany({
      where: {
        deletedAt: null,
        active: true,
        ...(accessibleBranches.length
          ? { id: { in: accessibleBranches.map((b) => b.id) } }
          : {}),
      },
      select: { id: true, code: true, name: true, country: true },
    });
    const branchRevenueList = allBranches
      .map((b) => ({
        code: b.code,
        name: b.name,
        country: b.country,
        revenue: branchRevenue.get(b.id) ?? 0,
      }))
      .sort((a, b) => b.revenue - a.revenue);

    const topBranches = branchRevenueList.slice(0, 3).map(({ code, name, revenue }) => ({
      code,
      name,
      revenue: Number(revenue.toFixed(2)),
    }));
    const bottomBranches = branchRevenueList
      .slice(-2)
      .reverse()
      .filter((b) => b.revenue > 0)
      .map(({ code, name, revenue }) => ({
        code,
        name,
        revenue: Number(revenue.toFixed(2)),
      }));

    // En çok işlem gören para birimleri
    const currencyCount = new Map<string, number>();
    for (const r of todaysReceipts) {
      currencyCount.set(r.currencyCode, (currencyCount.get(r.currencyCode) ?? 0) + 1);
    }
    const topCurrencies = [...currencyCount.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([currency, count]) => ({ currency, count }));

    // Default pair için aktif kur
    const defaultRate = await this.latestRate(
      settings.defaultPairBase,
      branchId ?? accessibleBranches[0]?.id,
    );

    // Recent rates (default pair + birkaç ana döviz)
    const rateCurrencies = [
      settings.defaultPairBase,
      CurrencyCode.USD,
      CurrencyCode.EUR,
      CurrencyCode.GBP,
    ].filter((v, i, arr) => arr.indexOf(v) === i);
    const recentRates = await Promise.all(
      rateCurrencies.map(async (code) => {
        const rate = await this.latestRate(
          code,
          branchId ?? accessibleBranches[0]?.id,
        );
        return {
          currency: code,
          buy: rate?.buyRate ?? null,
          sell: rate?.sellRate ?? null,
        };
      }),
    );

    // Açık alarm sayısı (kilitli oranlar + kritik sapmalar)
    const [lockedRates, deviationCount] = await Promise.all([
      this.prisma.exchangeRate.count({
        where: {
          ...branchFilter,
          isLocked: true,
          deletedAt: null,
        },
      }),
      this.prisma.rateDeviationLog.count({
        where: {
          ...branchFilter,
          createdAt: { gte: today },
        },
      }),
    ]);
    const openAlerts = lockedRates + deviationCount;

    // Piyasa dağılımı (TR/IQ ciroları)
    const marketDistribution = branchRevenueList.reduce(
      (acc, b) => {
        acc[b.country] = (acc[b.country] ?? 0) + b.revenue;
        return acc;
      },
      { TR: 0, IQ: 0 } as Record<'TR' | 'IQ', number>,
    );

    return {
      baseCurrency,
      defaultPair: {
        base: settings.defaultPairBase,
        quote: settings.defaultPairQuote,
        spread: defaultRate
          ? Number(
              (Number(defaultRate.sellRate) - Number(defaultRate.buyRate)).toFixed(4),
            )
          : null,
        buyRate: defaultRate ? Number(defaultRate.buyRate) : null,
        sellRate: defaultRate ? Number(defaultRate.sellRate) : null,
      },
      todayRevenue: {
        value: Number(todayRevenueTry.toFixed(2)),
        currency: baseCurrency,
        delta: revenueDelta,
      },
      todayFeeProfit: {
        value: Number(todayFeeProfit.toFixed(2)),
        currency: baseCurrency,
        delta: feeDelta,
      },
      todayTransactions: {
        value: todayTransactionsCount,
        delta: transactionsDelta,
      },
      activeBranches: allBranches.length,
      avgTicket: {
        value: Number(avgTicketToday.toFixed(2)),
        currency: baseCurrency,
        delta: avgTicketDelta,
      },
      openAlerts,
      topBranches,
      bottomBranches,
      topCurrencies,
      recentRates: recentRates.map((r) => ({
        currency: r.currency,
        buy: r.buy === null ? null : Number(r.buy),
        sell: r.sell === null ? null : Number(r.sell),
      })),
      marketDistribution: {
        TR: Number((marketDistribution.TR ?? 0).toFixed(2)),
        IQ: Number((marketDistribution.IQ ?? 0).toFixed(2)),
      },
    };
  }

  private async collectedFees(
    branchFilter: { branchId?: { in: string[] } },
    from: Date,
    to: Date | null,
  ): Promise<number> {
    const dateFilter = to ? { gte: from, lt: to } : { gte: from };
    const receipts = await this.prisma.vezneReceipt.findMany({
      where: {
        ...branchFilter,
        deletedAt: null,
        status: { in: ['POSTED', 'CORRECTED'] },
        receiptDate: dateFilter,
        feeTotal: { gt: 0 },
      },
      select: { feeTotal: true },
    });
    const transfers = await this.prisma.moneyTransfer.findMany({
      where: {
        ...branchFilter,
        deletedAt: null,
        status: { in: ['POSTED', 'PAID_OUT'] },
        createdAt: dateFilter,
        feeTotal: { gt: 0 },
      },
      select: { feeTotal: true, currencyCode: true, appliedRate: true },
    });
    const receiptFees = receipts.reduce((sum, r) => sum + Number(r.feeTotal ?? 0), 0);
    const transferFees = transfers.reduce((sum, t) => {
      const rate = t.currencyCode === 'IQD' ? 1 : Number(t.appliedRate ?? 1);
      return sum + Number(t.feeTotal ?? 0) * rate;
    }, 0);
    return receiptFees + transferFees;
  }

  private startOfDay(d: Date): Date {
    const out = new Date(d);
    out.setHours(0, 0, 0, 0);
    return out;
  }

  private computeDelta(current: number, previous: number): number {
    if (previous === 0) {
      return current === 0 ? 0 : 100;
    }
    return Number((((current - previous) / previous) * 100).toFixed(2));
  }

  private async resolveBranches(tenantId: string, branchId?: string) {
    if (branchId) {
      return this.prisma.branch.findMany({
        where: { id: branchId, deletedAt: null },
        select: { id: true, code: true, name: true, country: true },
      });
    }
    const isIQ = tenantId.toLowerCase().startsWith('iq');
    return this.prisma.branch.findMany({
      where: {
        deletedAt: null,
        active: true,
        ...(isIQ ? { country: 'IQ' } : {}),
      },
      select: { id: true, code: true, name: true, country: true },
    });
  }

  private async latestRate(currencyCode: string, branchId?: string) {
    if (!branchId) {
      // Tenant için herhangi bir aktif şubeden ilk oranı çek
      const firstBranch = await this.prisma.branch.findFirst({
        where: { deletedAt: null, active: true },
        orderBy: { code: 'asc' },
        select: { id: true },
      });
      branchId = firstBranch?.id;
    }
    if (!branchId) return null;
    return this.prisma.exchangeRate.findFirst({
      where: {
        branchId,
        currencyCode,
        rateType: 'FREE',
        deletedAt: null,
      },
      orderBy: { effectiveAt: 'desc' },
    });
  }
}
