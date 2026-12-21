-- Çekmece bakiyesi kendi kasa hareketinden okunur.
ALTER TABLE "CashTransaction" ADD COLUMN IF NOT EXISTS "cashDrawerId" TEXT;

CREATE INDEX IF NOT EXISTS "CashTransaction_cashDrawerId_currencyCode_idx"
  ON "CashTransaction" ("cashDrawerId", "currencyCode");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'CashTransaction_cashDrawerId_fkey'
  ) THEN
    ALTER TABLE "CashTransaction"
      ADD CONSTRAINT "CashTransaction_cashDrawerId_fkey"
      FOREIGN KEY ("cashDrawerId") REFERENCES "CashDrawer"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "DayEndCount" (
  "id" TEXT NOT NULL,
  "dayEndId" TEXT NOT NULL,
  "cashDrawerId" TEXT NOT NULL,
  "currencyCode" VARCHAR(8) NOT NULL,
  "systemAmount" DECIMAL(20,4) NOT NULL,
  "countedAmount" DECIMAL(20,4) NOT NULL,
  "difference" DECIMAL(20,4) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DayEndCount_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "DayEndCount_dayEndId_cashDrawerId_currencyCode_key"
  ON "DayEndCount" ("dayEndId", "cashDrawerId", "currencyCode");

CREATE INDEX IF NOT EXISTS "DayEndCount_cashDrawerId_idx"
  ON "DayEndCount" ("cashDrawerId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'DayEndCount_dayEndId_fkey'
  ) THEN
    ALTER TABLE "DayEndCount"
      ADD CONSTRAINT "DayEndCount_dayEndId_fkey"
      FOREIGN KEY ("dayEndId") REFERENCES "DayEnd"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'DayEndCount_cashDrawerId_fkey'
  ) THEN
    ALTER TABLE "DayEndCount"
      ADD CONSTRAINT "DayEndCount_cashDrawerId_fkey"
      FOREIGN KEY ("cashDrawerId") REFERENCES "CashDrawer"("id")
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
