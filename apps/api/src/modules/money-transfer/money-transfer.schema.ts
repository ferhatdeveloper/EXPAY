import { z } from 'zod';

export const TransferChannelEnum = z.enum(['CASH_PICKUP', 'BANK_ACCOUNT', 'WALLET']);
export const TransferStatusEnum = z.enum(['DRAFT', 'POSTED', 'PAID_OUT', 'CANCELLED', 'REFUNDED']);

/**
 * Para transferi oluşturma (DRAFT).
 * `amount` her zaman pozitif (Zod + service assertion).
 * `feeExpected` service tarafında kurala göre hesaplanır.
 * `feeTotal` (alınan) opsiyonel override — verilmezse feeExpected kullanılır.
 * `feeIncluded=true` → içinden, `false` → haricen.
 * `payoutAmount` service tarafında pivot kur üzerinden hesaplanır.
 */
export const MoneyTransferCreateSchema = z.object({
  branchId: z.string().uuid(),
  payoutBranchId: z.string().uuid().optional(),
  senderId: z.string().uuid(),
  currencyCode: z.string().min(2).max(8),
  amount: z.number().positive(),
  feeFixed: z.number().min(0).default(0),
  feePercent: z.number().min(0).default(0),
  /** Alınan masraf — elle override. Yoksa kural hesabı kullanılır. */
  feeTotal: z.number().min(0).optional(),
  feeIncluded: z.boolean().default(false),
  payoutCurrency: z.string().min(2).max(8),
  channel: TransferChannelEnum,
  receiverFullName: z.string().min(2).max(150),
  receiverCountry: z.string().min(2).max(8),
  receiverCity: z.string().max(80).optional(),
  receiverAddress: z.string().max(255).optional(),
  receiverPhone: z.string().max(30).optional(),
  receiverBankName: z.string().max(80).optional(),
  receiverIBAN: z.string().max(40).optional(),
  receiverWalletId: z.string().max(80).optional(),
  pickupCode: z.string().max(20).optional(),
  idDocumentType: z.string().max(20).optional(),
  idDocumentNumber: z.string().max(40).optional(),
  idDocumentImage: z.string().optional(), // base64 string
  idDocumentMime: z.string().max(40).optional(),
  notes: z.string().max(500).optional(),
});

/** DRAFT -> POSTED. */
export const MoneyTransferPostSchema = z.object({
  id: z.string().uuid().optional(),
});

/** POSTED -> PAID_OUT (sadece CASH_PICKUP için). pickupCode opsiyonel — girilmezse DB'deki kalır. */
export const MoneyTransferPayoutSchema = z.object({
  id: z.string().uuid().optional(),
  pickupCode: z.string().max(20).optional(),
});

/** DRAFT veya POSTED -> CANCELLED. */
export const MoneyTransferCancelSchema = z
  .object({
    id: z.string().uuid().optional(),
    cancellationReason: z.string().min(3).max(255).optional(),
    reason: z.string().min(3).max(255).optional(),
  })
  .refine((v) => Boolean(v.cancellationReason || v.reason), {
    message: 'cancellationReason gerekli',
  });

/** Komisyon kuralı tanımı. */
export const MoneyTransferFeeRuleSchema = z.object({
  branchId: z.string().uuid().optional(),
  currencyCode: z.string().min(2).max(8),
  channel: TransferChannelEnum,
  minAmount: z.number().positive().optional(),
  maxAmount: z.number().positive().optional(),
  feeFixed: z.number().min(0).default(0),
  feePercent: z.number().min(0).default(0),
});

/** Hesaplama endpoint'i için input. */
export const MoneyTransferCalculateFeeSchema = z.object({
  currencyCode: z.string().min(2).max(8),
  channel: TransferChannelEnum.default('CASH_PICKUP'),
  amount: z.number().positive(),
  feeIncluded: z.boolean().default(false),
});

export type MoneyTransferCreateInput = z.infer<typeof MoneyTransferCreateSchema>;
export type MoneyTransferPostInput = z.infer<typeof MoneyTransferPostSchema>;
export type MoneyTransferPayoutInput = z.infer<typeof MoneyTransferPayoutSchema>;
export type MoneyTransferCancelInput = z.infer<typeof MoneyTransferCancelSchema>;
export type MoneyTransferFeeRuleInput = z.infer<typeof MoneyTransferFeeRuleSchema>;
export type MoneyTransferCalculateFeeInput = z.infer<typeof MoneyTransferCalculateFeeSchema>;