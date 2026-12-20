-- Yeni TransferChannel enum'unu oluştur (yoksa)
DO $$ BEGIN
  CREATE TYPE "TransferChannel" AS ENUM ('CASH_PICKUP', 'BANK_ACCOUNT', 'WALLET');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- TransferStatus enum'una yeni değerleri ekle (her birini ayrı transaction'da)
-- ALTER TYPE ADD VALUE aynı transaction'da kullanılamaz, bu yüzden her biri ayrı blok.
ALTER TYPE "TransferStatus" ADD VALUE IF NOT EXISTS 'DRAFT';
ALTER TYPE "TransferStatus" ADD VALUE IF NOT EXISTS 'POSTED';
ALTER TYPE "TransferStatus" ADD VALUE IF NOT EXISTS 'PAID_OUT';
ALTER TYPE "TransferStatus" ADD VALUE IF NOT EXISTS 'REFUNDED';

-- RateSource enum'una BULK_ADJUST ekle
ALTER TYPE "RateSource" ADD VALUE IF NOT EXISTS 'BULK_ADJUST';
