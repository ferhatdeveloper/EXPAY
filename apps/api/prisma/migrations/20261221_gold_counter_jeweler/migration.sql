-- Kuyumcu tezgâhı: ürün türü, hurda, fire, işçilik ve cari bağlantısı.
ALTER TABLE "GoldCounterDeal" ADD COLUMN IF NOT EXISTS "customerId" TEXT;
ALTER TABLE "GoldCounterDeal" ADD COLUMN IF NOT EXISTS "dealKind" VARCHAR(12) NOT NULL DEFAULT 'TRADE';
ALTER TABLE "GoldCounterDeal" ADD COLUMN IF NOT EXISTS "productKind" VARCHAR(16) NOT NULL DEFAULT 'GRAM';
ALTER TABLE "GoldCounterDeal" ADD COLUMN IF NOT EXISTS "quantity" DECIMAL(20,4) NOT NULL DEFAULT 1;
ALTER TABLE "GoldCounterDeal" ADD COLUMN IF NOT EXISTS "fireGrams" DECIMAL(20,4) NOT NULL DEFAULT 0;
ALTER TABLE "GoldCounterDeal" ADD COLUMN IF NOT EXISTS "firePercent" DECIMAL(8,4) NOT NULL DEFAULT 0;
ALTER TABLE "GoldCounterDeal" ADD COLUMN IF NOT EXISTS "fineGrams" DECIMAL(20,4) NOT NULL DEFAULT 0;
ALTER TABLE "GoldCounterDeal" ADD COLUMN IF NOT EXISTS "metalIqd" DECIMAL(20,4) NOT NULL DEFAULT 0;
ALTER TABLE "GoldCounterDeal" ADD COLUMN IF NOT EXISTS "laborIqd" DECIMAL(20,4) NOT NULL DEFAULT 0;
ALTER TABLE "GoldCounterDeal" ADD COLUMN IF NOT EXISTS "laborMode" VARCHAR(12) NOT NULL DEFAULT 'NONE';

UPDATE "GoldCounterDeal"
SET
  "fineGrams" = ROUND(("grams" * "purity")::numeric, 4),
  "metalIqd" = "iqdAmount"
WHERE "fineGrams" = 0;

CREATE INDEX IF NOT EXISTS "GoldCounterDeal_customerId_idx" ON "GoldCounterDeal"("customerId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'GoldCounterDeal_customerId_fkey'
  ) THEN
    ALTER TABLE "GoldCounterDeal"
      ADD CONSTRAINT "GoldCounterDeal_customerId_fkey"
      FOREIGN KEY ("customerId") REFERENCES "Customer"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
