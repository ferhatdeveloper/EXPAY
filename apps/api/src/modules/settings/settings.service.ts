import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CurrencyCode } from '@doviz/shared';
import { ProjectSettings } from './settings.schema';

const KEY = 'tenant_settings';

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async get(tenantId = 'default'): Promise<ProjectSettings> {
    const row = await this.prisma.systemSetting.findUnique({
      where: { key: `${KEY}:${tenantId}` },
    });
    const stored = (row?.value ?? {}) as Partial<ProjectSettings>;
    const fallback = this.fallback(tenantId);
    return { ...fallback, ...stored } as ProjectSettings;
  }

  async update(tenantId: string, patch: Partial<ProjectSettings>): Promise<ProjectSettings> {
    const current = await this.get(tenantId);
    const next = { ...current, ...patch, tenantId };
    const fullKey = `${KEY}:${tenantId}`;
    await this.prisma.systemSetting.upsert({
      where: { key: fullKey },
      update: { value: next as unknown as object },
      create: { key: fullKey, value: next as unknown as object },
    });
    return next;
  }

  fallback(tenantId: string): ProjectSettings {
    // Irak pazarı — pivot para birimi IQD, TRY artık kullanılmıyor.
    return {
      tenantId,
      baseCurrency: CurrencyCode.IQD,
      defaultPairBase: CurrencyCode.USD,
      defaultPairQuote: CurrencyCode.IQD,
      locale: 'ar',
      theme: 'light',
      favoritePairs: [
        { base: CurrencyCode.USD, quote: CurrencyCode.IQD },
        { base: CurrencyCode.EUR, quote: CurrencyCode.IQD },
        { base: CurrencyCode.GBP, quote: CurrencyCode.IQD },
      ],
    };
  }
}
