-- Gönderim masrafı: "olması gereken" (feeExpected) vs "alınan" (feeTotal) ayrımı.
-- Vezne fişine de aynı masraf alanları eklenir (içinden / haricen).

-- MoneyTransfer.feeExpected
ALTER TABLE "MoneyTransfer"
  ADD COLUMN IF NOT EXISTS "feeExpected" DECIMAL(20,4) NOT NULL DEFAULT 0;

-- Mevcut kayıtlarda feeExpected = feeTotal (geriye uyumluluk)
UPDATE "MoneyTransfer"
SET "feeExpected" = "feeTotal"
WHERE "feeExpected" = 0 AND "feeTotal" > 0;

-- VezneReceipt fee alanları
ALTER TABLE "VezneReceipt"
  ADD COLUMN IF NOT EXISTS "feeIncluded" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "feePercent" DECIMAL(8,4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "feeFixed" DECIMAL(20,4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "feeExpected" DECIMAL(20,4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "feeTotal" DECIMAL(20,4) NOT NULL DEFAULT 0;
