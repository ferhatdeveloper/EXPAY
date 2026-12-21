-- Tezgâh vitrin ürünleri, görseller ve ürün stok hareketleri.
ALTER TABLE "GoldCounterDeal" ADD COLUMN IF NOT EXISTS "catalogProductId" TEXT;

CREATE TABLE IF NOT EXISTS "GoldCatalogProduct" (
  "id" TEXT NOT NULL,
  "branchId" TEXT NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "productKind" VARCHAR(16) NOT NULL,
  "metalCode" VARCHAR(8) NOT NULL,
  "purity" DECIMAL(8,4) NOT NULL,
  "piece" BOOLEAN NOT NULL DEFAULT false,
  "unitGrams" DECIMAL(20,4),
  "stockQty" DECIMAL(20,4) NOT NULL DEFAULT 0,
  "stockGrams" DECIMAL(20,4) NOT NULL DEFAULT 0,
  "imageUrl" VARCHAR(255),
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deletedAt" TIMESTAMP(3),
  CONSTRAINT "GoldCatalogProduct_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "GoldCatalogStockMove" (
  "id" TEXT NOT NULL,
  "branchId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "dealId" TEXT,
  "direction" VARCHAR(8) NOT NULL,
  "quantity" DECIMAL(20,4) NOT NULL,
  "grams" DECIMAL(20,4) NOT NULL,
  "fineGrams" DECIMAL(20,4) NOT NULL,
  "note" VARCHAR(255),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GoldCatalogStockMove_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "GoldCatalogProduct_branchId_active_idx" ON "GoldCatalogProduct"("branchId", "active");
CREATE INDEX IF NOT EXISTS "GoldCatalogStockMove_branchId_createdAt_idx" ON "GoldCatalogStockMove"("branchId", "createdAt");
CREATE INDEX IF NOT EXISTS "GoldCatalogStockMove_productId_createdAt_idx" ON "GoldCatalogStockMove"("productId", "createdAt");
CREATE INDEX IF NOT EXISTS "GoldCounterDeal_catalogProductId_idx" ON "GoldCounterDeal"("catalogProductId");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GoldCatalogProduct_branchId_fkey') THEN
    ALTER TABLE "GoldCatalogProduct"
      ADD CONSTRAINT "GoldCatalogProduct_branchId_fkey"
      FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GoldCatalogStockMove_branchId_fkey') THEN
    ALTER TABLE "GoldCatalogStockMove"
      ADD CONSTRAINT "GoldCatalogStockMove_branchId_fkey"
      FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GoldCatalogStockMove_productId_fkey') THEN
    ALTER TABLE "GoldCatalogStockMove"
      ADD CONSTRAINT "GoldCatalogStockMove_productId_fkey"
      FOREIGN KEY ("productId") REFERENCES "GoldCatalogProduct"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GoldCatalogStockMove_userId_fkey') THEN
    ALTER TABLE "GoldCatalogStockMove"
      ADD CONSTRAINT "GoldCatalogStockMove_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GoldCounterDeal_catalogProductId_fkey') THEN
    ALTER TABLE "GoldCounterDeal"
      ADD CONSTRAINT "GoldCounterDeal_catalogProductId_fkey"
      FOREIGN KEY ("catalogProductId") REFERENCES "GoldCatalogProduct"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
