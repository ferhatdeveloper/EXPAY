-- TRY para birimi, kuyumcu alış faturası ve toptancı cari.

INSERT INTO "Currency" ("code", "name", "symbol", "decimalDigits", "buySpread", "sellSpread", "active", "createdAt", "updatedAt")
VALUES ('TRY', 'Turkish Lira', 'TL', 2, 0.0050, 0.0075, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("code") DO NOTHING;

ALTER TABLE "Customer" ADD COLUMN IF NOT EXISTS "partyType" VARCHAR(20) NOT NULL DEFAULT 'CUSTOMER';
CREATE INDEX IF NOT EXISTS "Customer_branchId_partyType_idx" ON "Customer"("branchId", "partyType");

ALTER TABLE "GoldCounterDeal" ADD COLUMN IF NOT EXISTS "currencyCode" VARCHAR(8) NOT NULL DEFAULT 'IQD';

ALTER TABLE "GoldCatalogStockMove" ADD COLUMN IF NOT EXISTS "invoiceId" TEXT;

CREATE TABLE IF NOT EXISTS "GoldPurchaseInvoice" (
  "id" TEXT NOT NULL,
  "branchId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "customerId" TEXT NOT NULL,
  "invoiceNo" VARCHAR(40) NOT NULL,
  "currencyCode" VARCHAR(8) NOT NULL,
  "totalAmount" DECIMAL(20,4) NOT NULL,
  "paidAmount" DECIMAL(20,4) NOT NULL DEFAULT 0,
  "unpaidAmount" DECIMAL(20,4) NOT NULL DEFAULT 0,
  "note" VARCHAR(255),
  "status" VARCHAR(20) NOT NULL DEFAULT 'POSTED',
  "invoiceDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deletedAt" TIMESTAMP(3),
  CONSTRAINT "GoldPurchaseInvoice_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "GoldPurchaseInvoiceLine" (
  "id" TEXT NOT NULL,
  "invoiceId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "quantity" DECIMAL(20,4) NOT NULL,
  "grams" DECIMAL(20,4) NOT NULL,
  "fineGrams" DECIMAL(20,4) NOT NULL,
  "unitCost" DECIMAL(20,4) NOT NULL,
  "lineAmount" DECIMAL(20,4) NOT NULL,
  CONSTRAINT "GoldPurchaseInvoiceLine_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "GoldPurchaseInvoice_branchId_invoiceNo_key" ON "GoldPurchaseInvoice"("branchId", "invoiceNo");
CREATE INDEX IF NOT EXISTS "GoldPurchaseInvoice_branchId_invoiceDate_idx" ON "GoldPurchaseInvoice"("branchId", "invoiceDate");
CREATE INDEX IF NOT EXISTS "GoldPurchaseInvoice_customerId_invoiceDate_idx" ON "GoldPurchaseInvoice"("customerId", "invoiceDate");
CREATE INDEX IF NOT EXISTS "GoldPurchaseInvoiceLine_invoiceId_idx" ON "GoldPurchaseInvoiceLine"("invoiceId");
CREATE INDEX IF NOT EXISTS "GoldPurchaseInvoiceLine_productId_idx" ON "GoldPurchaseInvoiceLine"("productId");
CREATE INDEX IF NOT EXISTS "GoldCatalogStockMove_invoiceId_idx" ON "GoldCatalogStockMove"("invoiceId");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GoldPurchaseInvoice_branchId_fkey') THEN
    ALTER TABLE "GoldPurchaseInvoice"
      ADD CONSTRAINT "GoldPurchaseInvoice_branchId_fkey"
      FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GoldPurchaseInvoice_userId_fkey') THEN
    ALTER TABLE "GoldPurchaseInvoice"
      ADD CONSTRAINT "GoldPurchaseInvoice_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GoldPurchaseInvoice_customerId_fkey') THEN
    ALTER TABLE "GoldPurchaseInvoice"
      ADD CONSTRAINT "GoldPurchaseInvoice_customerId_fkey"
      FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GoldPurchaseInvoiceLine_invoiceId_fkey') THEN
    ALTER TABLE "GoldPurchaseInvoiceLine"
      ADD CONSTRAINT "GoldPurchaseInvoiceLine_invoiceId_fkey"
      FOREIGN KEY ("invoiceId") REFERENCES "GoldPurchaseInvoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GoldPurchaseInvoiceLine_productId_fkey') THEN
    ALTER TABLE "GoldPurchaseInvoiceLine"
      ADD CONSTRAINT "GoldPurchaseInvoiceLine_productId_fkey"
      FOREIGN KEY ("productId") REFERENCES "GoldCatalogProduct"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GoldCatalogStockMove_invoiceId_fkey') THEN
    ALTER TABLE "GoldCatalogStockMove"
      ADD CONSTRAINT "GoldCatalogStockMove_invoiceId_fkey"
      FOREIGN KEY ("invoiceId") REFERENCES "GoldPurchaseInvoice"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
