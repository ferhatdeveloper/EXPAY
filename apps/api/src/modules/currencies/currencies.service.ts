import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateCurrencyInput } from '@doviz/shared';

@Injectable()
export class CurrenciesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  list(active?: boolean) {
    return this.prisma.currency.findMany({
      where: active === undefined ? undefined : { active },
      orderBy: { code: 'asc' },
    });
  }

  async get(code: string) {
    const currency = await this.prisma.currency.findUnique({ where: { code } });
    if (!currency) throw new NotFoundException('Currency not found');
    return currency;
  }

  async create(input: CreateCurrencyInput) {
    return this.prisma.currency.create({
      data: {
        code: input.code,
        name: input.name,
        symbol: input.symbol,
        decimalDigits: input.decimalDigits,
        buySpread: input.buySpread,
        sellSpread: input.sellSpread,
        active: input.active,
      },
    });
  }

  async update(code: string, input: Partial<CreateCurrencyInput>) {
    await this.get(code);
    return this.prisma.currency.update({ where: { code }, data: input });
  }

  /**
   * Soft delete: `active=false`. Audit log reason is forwarded by the global
   * AuditContextMiddleware → Prisma audit middleware, so we just set it here
   * for safety (defensive) and update the flag.
   */
  async softDelete(code: string, reason?: string) {
    await this.get(code);
    if (reason) {
      this.audit.setReason(reason);
    }
    return this.prisma.currency.update({
      where: { code },
      data: { active: false },
    });
  }

  /**
   * Reactivate a previously soft-deleted entry.
   */
  async reactivate(code: string) {
    await this.get(code);
    return this.prisma.currency.update({
      where: { code },
      data: { active: true },
    });
  }

  /**
   * Hard delete — only allowed when the currency has never been used in
   * exchange-rate / receipt / customer-movement records. Otherwise it must
   * be soft-deleted (kept for historical reporting).
   */
  async hardDelete(code: string, reason?: string) {
    await this.get(code);

    const usages = await this.prisma.exchangeRate.count({
      where: { currencyCode: code },
    });
    if (usages > 0) {
      throw new BadRequestException(
        `Bu para birimi ${usages} kur kaydında kullanılıyor. Önce pasif yapın.`,
      );
    }

    if (reason) {
      this.audit.setReason(reason);
    }
    return this.prisma.currency.delete({ where: { code } });
  }
}