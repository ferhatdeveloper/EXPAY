import { z } from 'zod';

export const EmanetCreateSchema = z.object({
  customerId: z.string().uuid(),
  branchId: z.string().uuid(),
  currency: z.string().min(2).max(10),
  kind: z.enum(['CURRENCY', 'PRECIOUS_METAL']).default('CURRENCY'),
  metalType: z.string().max(20).optional(),
  weightGrams: z.number().positive().optional(),
  purity: z.number().min(0).max(1).optional(),
  initialAmount: z.number().positive(),
  unit: z.enum(['PIECE', 'GRAM', 'OUNCE']).default('PIECE'),
  entryRate: z.number().positive(),
  storageLocation: z.string().max(80).optional(),
  vaultNumber: z.string().max(40).optional(),
  description: z.string().max(500).optional(),
  expiresAt: z.string().datetime().optional(),
});

// Eski rateTRY alanı geriye-uyumluluk için korunuyor — yeni isim rateIQD.
// Zod .merge ile eski + yeni alan adı aynı anda kabul edilir (client eski isimle de gönderebilir).
export const EmanetReleaseSchema = z.object({
  emanetId: z.string().uuid(),
  amount: z.number().positive(),
  rateIQD: z.number().positive().optional(),
  rateTRY: z.number().positive().optional(),
  receiptId: z.string().uuid().optional(),
  cashAccountId: z.string().uuid().optional(),
  description: z.string().max(500).optional(),
}).transform((v) => ({ ...v, rateIQD: v.rateIQD ?? v.rateTRY ?? 0 }));

export const EmanetCloseSchema = z.object({
  emanetId: z.string().uuid(),
  rateIQD: z.number().positive().optional(),
  rateTRY: z.number().positive().optional(),
  receiptId: z.string().uuid().optional(),
  cashAccountId: z.string().uuid().optional(),
  reason: z.string().max(120).optional(),
}).transform((v) => ({ ...v, rateIQD: v.rateIQD ?? v.rateTRY ?? 0 }));

export const EmanetAdjustSchema = z.object({
  emanetId: z.string().uuid(),
  amount: z.number().refine((v) => v !== 0, { message: 'Amount sıfır olamaz' }),
  rateIQD: z.number().positive().optional(),
  rateTRY: z.number().positive().optional(),
  reason: z.string().min(3).max(500),
}).transform((v) => ({ ...v, rateIQD: v.rateIQD ?? v.rateTRY ?? 0 }));

/**
 * Emanet'ten çıkış (kısmi veya tam).
 * CASH: kasadan ödeme. cashAccountId + currency zorunlu (currency = emanet.currency).
 * CUSTOMER_ACCOUNT: müşteri cari hesabına aktar. customerAccountCurrency zorunlu (default emanet.currency).
 */
export const EmanetExitSchema = z.object({
  emanetId: z.string().uuid(),
  exitMethod: z.enum(['CASH', 'CUSTOMER_ACCOUNT']),
  cashAccountId: z.string().uuid().optional(),
  customerAccountCurrency: z.string().min(2).max(8).optional(),
  amount: z.number().positive(),
  description: z.string().max(500).optional(),
});

export type EmanetCreateInput = z.infer<typeof EmanetCreateSchema>;
export type EmanetReleaseInput = z.infer<typeof EmanetReleaseSchema>;
export type EmanetCloseInput = z.infer<typeof EmanetCloseSchema>;
export type EmanetAdjustInput = z.infer<typeof EmanetAdjustSchema>;
export type EmanetExitInput = z.infer<typeof EmanetExitSchema>;
