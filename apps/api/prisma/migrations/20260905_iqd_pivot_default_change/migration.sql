-- ============================================================
-- EXPAY Exchange — IQD Pivot Default Change
-- Tarih: 2026-09-05
-- Amac: Irak pazarına tam geçiş — TRY pivot'u kaldırıldı, IQD ana para birimi oldu.
--       Bu migration, ilgili tablolardaki default para birimi değerlerini günceller.
--       (TRY enum CurrencyCode'dan zaten kaldırıldı; burada yalnızca default string'ler değişiyor.)
-- ============================================================

-- Branch default country: TR → IQ (varsayılan Irak)
ALTER TABLE "Branch" ALTER COLUMN "country" SET DEFAULT 'IQ';

-- CashAccount default currencyCode: TRY → IQD
ALTER TABLE "CashAccount" ALTER COLUMN "currencyCode" SET DEFAULT 'IQD';

-- AccountingAccount default currencyCode: TRY → IQD
ALTER TABLE "AccountingAccount" ALTER COLUMN "currencyCode" SET DEFAULT 'IQD';

-- AccountingVoucherLine default currencyCode: TRY → IQD
ALTER TABLE "AccountingVoucherLine" ALTER COLUMN "currencyCode" SET DEFAULT 'IQD';
