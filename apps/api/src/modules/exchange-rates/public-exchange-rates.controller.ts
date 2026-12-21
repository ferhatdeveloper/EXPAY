import {
  BadRequestException,
  Controller,
  Get,
  Query,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Public (JWT'siz) müşteri bilgi ekranı için kur endpoint'i.
 * /api/public/exchange-rates?rateType=FREE&baseCurrency=USD
 * → [{ currency, buyRate, sellRate, previousBuyRate, previousSellRate, baseCurrency, effectiveAt }]
 *
 * Bu controller'a JWT yok; herhangi bir guard kullanmaz.
 * Sadece okuma — müşteri ekranı için.
 */
@Controller('public/exchange-rates')
export class PublicExchangeRatesController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async publicList(
    @Query('rateType') rateType: string,
    @Query('baseCurrency') baseCurrency?: string,
    @Query('branchId') branchId?: string,
  ) {
    const rt = (rateType ?? 'FREE').toUpperCase();

    // Seçili şube varsa onu kullan; yoksa ilk aktif şube (eski TV URL'leri).
    let branch = branchId?.trim()
      ? await this.prisma.branch.findFirst({
          where: { id: branchId.trim(), active: true, deletedAt: null },
        })
      : null;
    if (!branch) {
      const branches = await this.prisma.branch.findMany({
        where: { active: true, deletedAt: null },
        orderBy: { createdAt: 'asc' },
        take: 1,
      });
      branch = branches[0] ?? null;
    }
    if (!branch) {
      throw new BadRequestException('No active branch found');
    }

    // baseCurrency verilmişse, o para birimini destekleyen aktif şubelerden birini bul;
    // aksi halde default şube.
    // Burada sade bir yaklaşım: doğrudan branchId ile FREE kayıtları çekiyoruz.
    const currencies = await this.prisma.currency.findMany({
      where: { active: true },
      orderBy: { code: 'asc' },
    });

    const out: Array<{
      currency: string;
      buyRate: number;
      sellRate: number;
      previousBuyRate: number | null;
      previousSellRate: number | null;
      baseCurrency: string;
      effectiveAt: string | null;
    }> = [];

    // baseCurrency sadece müşteri ekranında etiket için kullanılıyor
    const base = (baseCurrency ?? 'USD').toUpperCase();

    for (const c of currencies) {
      const history = await this.prisma.exchangeRate.findMany({
        where: {
          branchId: branch.id,
          currencyCode: c.code,
          rateType: rt as never,
          deletedAt: null,
        },
        orderBy: { effectiveAt: 'desc' },
        take: 16,
        select: { buyRate: true, sellRate: true, effectiveAt: true },
      });
      const last = history[0];
      const previous = pickPreviousComparable(history);
      out.push({
        currency: c.code,
        buyRate: last ? Number(last.buyRate) : 0,
        sellRate: last ? Number(last.sellRate) : 0,
        previousBuyRate: previous ? Number(previous.buyRate) : null,
        previousSellRate: previous ? Number(previous.sellRate) : null,
        baseCurrency: base,
        effectiveAt: last?.effectiveAt ? last.effectiveAt.toISOString() : null,
      });
    }

    return out;
  }
}

function sameScale(a: number, b: number): boolean {
  if (!(a > 0) || !(b > 0)) return false;
  const ratio = a / b;
  return ratio >= 0.5 && ratio <= 2;
}

/** Yinelenen aynı kur kaydını atla; birim/baz değişimini önceki kur sayma. */
function pickPreviousComparable(
  history: Array<{ buyRate: unknown; sellRate: unknown }>,
): { buyRate: unknown; sellRate: unknown } | null {
  if (history.length < 2) return null;
  const currBuy = Number(history[0].buyRate);
  const currSell = Number(history[0].sellRate);
  for (let i = 1; i < history.length; i += 1) {
    const buy = Number(history[i].buyRate);
    const sell = Number(history[i].sellRate);
    if (buy === currBuy && sell === currSell) continue;
    if (!sameScale(buy, currBuy) || !sameScale(sell, currSell)) return null;
    return history[i];
  }
  return null;
}