import { z } from 'zod';
import { CurrencyCode } from '@doviz/shared';

export const ProjectSettingsSchema = z.object({
  tenantId: z.string().min(1).max(60).default('default'),
  baseCurrency: z.nativeEnum(CurrencyCode),
  defaultPairBase: z.nativeEnum(CurrencyCode),
  defaultPairQuote: z.nativeEnum(CurrencyCode),
  locale: z.enum(['tr', 'en', 'ar', 'ku', 'ckb', 'fa']).default('ar'),
  theme: z.enum(['light', 'dark', 'system']).default('light'),
  reportCurrency: z.nativeEnum(CurrencyCode).optional(),
  favoritePairs: z
    .array(
      z.object({
        base: z.nativeEnum(CurrencyCode),
        quote: z.nativeEnum(CurrencyCode),
      }),
    )
    .max(8)
    .default([]),
  // TV/Müşteri ekranı için ofis bilgileri (opsiyonel, JSON kolonu sayesinde migration gerekmez)
  officeName: z.string().max(120).optional(),
  phone: z.string().max(40).optional(),
  phone2: z.string().max(40).optional(),
});

export type ProjectSettings = z.infer<typeof ProjectSettingsSchema>;

export const UpdateProjectSettingsSchema = ProjectSettingsSchema.partial().omit({
  tenantId: true,
});
