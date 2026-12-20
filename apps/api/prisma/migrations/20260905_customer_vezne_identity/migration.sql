-- Customer tablosuna kimlik alanları (Vezne fiş müşteri seçimi için)
ALTER TABLE "Customer"
  ADD COLUMN IF NOT EXISTS "idType" VARCHAR(20),
  ADD COLUMN IF NOT EXISTS "idNumber" VARCHAR(40);

-- VezneReceipt tablosuna snapshot alanları (fiş oluşturma anındaki müşteri kimliği)
ALTER TABLE "VezneReceipt"
  ADD COLUMN IF NOT EXISTS "customerPhone" VARCHAR(30),
  ADD COLUMN IF NOT EXISTS "idType" VARCHAR(20),
  ADD COLUMN IF NOT EXISTS "idNumber" VARCHAR(40);

-- Raporlama için indexler
CREATE INDEX IF NOT EXISTS "Customer_idNumber_idx" ON "Customer"("idNumber");
CREATE INDEX IF NOT EXISTS "VezneReceipt_idNumber_idx" ON "VezneReceipt"("idNumber");
