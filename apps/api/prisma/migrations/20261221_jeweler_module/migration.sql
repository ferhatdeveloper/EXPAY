-- Kuyumcu ürün kartı alanları, tamir/atölye iş emri ve vitrin sayımı.

ALTER TABLE "GoldCatalogProduct" ADD COLUMN IF NOT EXISTS "barcode" VARCHAR(40);
ALTER TABLE "GoldCatalogProduct" ADD COLUMN IF NOT EXISTS "modelCode" VARCHAR(40);
ALTER TABLE "GoldCatalogProduct" ADD COLUMN IF NOT EXISTS "laborAmount" DECIMAL(20,4) NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX IF NOT EXISTS "GoldCatalogProduct_branchId_barcode_key"
  ON "GoldCatalogProduct"("branchId", "barcode");

CREATE TABLE IF NOT EXISTS "GoldWorkshopJob" (
  "id" TEXT NOT NULL,
  "branchId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "customerId" TEXT,
  "catalogProductId" TEXT,
  "jobNo" VARCHAR(40) NOT NULL,
  "jobKind" VARCHAR(16) NOT NULL,
  "status" VARCHAR(16) NOT NULL DEFAULT 'RECEIVED',
  "craftsmanName" VARCHAR(120),
  "productName" VARCHAR(120) NOT NULL,
  "barcode" VARCHAR(40),
  "metalCode" VARCHAR(8) NOT NULL,
  "purity" DECIMAL(8,4) NOT NULL,
  "gramsIn" DECIMAL(20,4) NOT NULL,
  "gramsOut" DECIMAL(20,4),
  "fireGrams" DECIMAL(20,4) NOT NULL DEFAULT 0,
  "laborAmount" DECIMAL(20,4) NOT NULL DEFAULT 0,
  "currencyCode" VARCHAR(8) NOT NULL DEFAULT 'IQD',
  "dueDate" TIMESTAMP(3),
  "note" VARCHAR(255),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deliveredAt" TIMESTAMP(3),
  "deletedAt" TIMESTAMP(3),
  CONSTRAINT "GoldWorkshopJob_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "GoldWorkshopJob_branchId_jobNo_key" ON "GoldWorkshopJob"("branchId", "jobNo");
CREATE INDEX IF NOT EXISTS "GoldWorkshopJob_branchId_status_createdAt_idx" ON "GoldWorkshopJob"("branchId", "status", "createdAt");
CREATE INDEX IF NOT EXISTS "GoldWorkshopJob_customerId_idx" ON "GoldWorkshopJob"("customerId");

CREATE TABLE IF NOT EXISTS "GoldInventoryCount" (
  "id" TEXT NOT NULL,
  "branchId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "countNo" VARCHAR(40) NOT NULL,
  "status" VARCHAR(16) NOT NULL DEFAULT 'OPEN',
  "note" VARCHAR(255),
  "countedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "postedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deletedAt" TIMESTAMP(3),
  CONSTRAINT "GoldInventoryCount_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "GoldInventoryCount_branchId_countNo_key" ON "GoldInventoryCount"("branchId", "countNo");
CREATE INDEX IF NOT EXISTS "GoldInventoryCount_branchId_status_countedAt_idx" ON "GoldInventoryCount"("branchId", "status", "countedAt");

CREATE TABLE IF NOT EXISTS "GoldInventoryCountLine" (
  "id" TEXT NOT NULL,
  "countId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "systemQty" DECIMAL(20,4) NOT NULL,
  "systemGrams" DECIMAL(20,4) NOT NULL,
  "countedQty" DECIMAL(20,4) NOT NULL,
  "countedGrams" DECIMAL(20,4) NOT NULL,
  CONSTRAINT "GoldInventoryCountLine_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "GoldInventoryCountLine_countId_productId_key" ON "GoldInventoryCountLine"("countId", "productId");
CREATE INDEX IF NOT EXISTS "GoldInventoryCountLine_productId_idx" ON "GoldInventoryCountLine"("productId");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GoldWorkshopJob_branchId_fkey') THEN
    ALTER TABLE "GoldWorkshopJob"
      ADD CONSTRAINT "GoldWorkshopJob_branchId_fkey"
      FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GoldWorkshopJob_userId_fkey') THEN
    ALTER TABLE "GoldWorkshopJob"
      ADD CONSTRAINT "GoldWorkshopJob_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GoldWorkshopJob_customerId_fkey') THEN
    ALTER TABLE "GoldWorkshopJob"
      ADD CONSTRAINT "GoldWorkshopJob_customerId_fkey"
      FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GoldWorkshopJob_catalogProductId_fkey') THEN
    ALTER TABLE "GoldWorkshopJob"
      ADD CONSTRAINT "GoldWorkshopJob_catalogProductId_fkey"
      FOREIGN KEY ("catalogProductId") REFERENCES "GoldCatalogProduct"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GoldInventoryCount_branchId_fkey') THEN
    ALTER TABLE "GoldInventoryCount"
      ADD CONSTRAINT "GoldInventoryCount_branchId_fkey"
      FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GoldInventoryCount_userId_fkey') THEN
    ALTER TABLE "GoldInventoryCount"
      ADD CONSTRAINT "GoldInventoryCount_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GoldInventoryCountLine_countId_fkey') THEN
    ALTER TABLE "GoldInventoryCountLine"
      ADD CONSTRAINT "GoldInventoryCountLine_countId_fkey"
      FOREIGN KEY ("countId") REFERENCES "GoldInventoryCount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GoldInventoryCountLine_productId_fkey') THEN
    ALTER TABLE "GoldInventoryCountLine"
      ADD CONSTRAINT "GoldInventoryCountLine_productId_fkey"
      FOREIGN KEY ("productId") REFERENCES "GoldCatalogProduct"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
