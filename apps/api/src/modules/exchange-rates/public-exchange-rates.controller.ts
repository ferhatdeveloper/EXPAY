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
 * → [{ currency, buyRate, sellRate, baseCurrency, effectiveAt }]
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
  ) {
    const rt = (rateType ?? 'FREE').toUpperCase();

    // Şubeleri listele — ilk aktif şubeyi default olarak kullan
    const branches = await this.prisma.branch.findMany({
      where: { active: true },
      orderBy: { createdAt: 'asc' },
      take: 1,
    });
    const branch = branches[0];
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
      baseCurrency: string;
      effectiveAt: string | null;
    }> = [];

    // baseCurrency sadece müşteri ekranında etiket için kullanılıyor
    const base = (baseCurrency ?? 'USD').toUpperCase();

    for (const c of currencies) {
      const last = await this.prisma.exchangeRate.findFirst({
        where: {
          branchId: branch.id,
          currencyCode: c.code,
          rateType: rt as never,
          deletedAt: null,
        },
        orderBy: { effectiveAt: 'desc' },
      });
      out.push({
        currency: c.code,
        buyRate: last ? Number(last.buyRate) : 0,
        sellRate: last ? Number(last.sellRate) : 0,
        baseCurrency: base,
        effectiveAt: last?.effectiveAt ? last.effectiveAt.toISOString() : null,
      });
    }

    return out;
  }
}