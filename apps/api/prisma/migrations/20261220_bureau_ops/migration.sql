-- Arbitraj, gelen havale, muhabir, altın tezgâh, yerel izleme listesi.

CREATE TABLE IF NOT EXISTS "WatchlistEntry" (
  "id" TEXT NOT NULL,
  "fullName" VARCHAR(150) NOT NULL,
  "aliases" VARCHAR(500),
  "listSource" VARCHAR(40) NOT NULL DEFAULT 'LOCAL',
  "notes" VARCHAR(255),
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deletedAt" TIMESTAMP(3),
  CONSTRAINT "WatchlistEntry_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "WatchlistEntry_fullName_idx" ON "WatchlistEntry"("fullName");
CREATE INDEX IF NOT EXISTS "WatchlistEntry_active_idx" ON "WatchlistEntry"("active");

CREATE TABLE IF NOT EXISTS "ArbitrageDeal" (
  "id" TEXT NOT NULL,
  "branchId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "dealNo" VARCHAR(40) NOT NULL,
  "fromCurrency" VARCHAR(8) NOT NULL,
  "toCurrency" VARCHAR(8) NOT NULL,
  "fromAmount" DECIMAL(20,4) NOT NULL,
  "toAmount" DECIMAL(20,4) NOT NULL,
  "fromRate" DECIMAL(20,8) NOT NULL,
  "toRate" DECIMAL(20,8) NOT NULL,
  "crossRate" DECIMAL(20,8) NOT NULL,
  "iqdEquivalent" DECIMAL(20,4) NOT NULL,
  "customerId" TEXT,
  "customerName" VARCHAR(150),
  "idType" VARCHAR(20),
  "idNumber" VARCHAR(40),
  "description" VARCHAR(255),
  "status" VARCHAR(20) NOT NULL DEFAULT 'POSTED',
  "dealDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deletedAt" TIMESTAMP(3),
  CONSTRAINT "ArbitrageDeal_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "ArbitrageDeal_branchId_dealNo_key" ON "ArbitrageDeal"("branchId", "dealNo");
CREATE INDEX IF NOT EXISTS "ArbitrageDeal_branchId_dealDate_idx" ON "ArbitrageDeal"("branchId", "dealDate");

CREATE TABLE IF NOT EXISTS "Correspondent" (
  "id" TEXT NOT NULL,
  "branchId" TEXT NOT NULL,
  "code" VARCHAR(20) NOT NULL,
  "name" VARCHAR(150) NOT NULL,
  "phone" VARCHAR(30),
  "notes" VARCHAR(255),
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deletedAt" TIMESTAMP(3),
  CONSTRAINT "Correspondent_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "Correspondent_branchId_code_key" ON "Correspondent"("branchId", "code");

CREATE TABLE IF NOT EXISTS "CorrespondentMovement" (
  "id" TEXT NOT NULL,
  "correspondentId" TEXT NOT NULL,
  "branchId" TEXT NOT NULL,
  "currencyCode" VARCHAR(8) NOT NULL,
  "debit" DECIMAL(20,4) NOT NULL DEFAULT 0,
  "credit" DECIMAL(20,4) NOT NULL DEFAULT 0,
  "refType" VARCHAR(40),
  "refId" TEXT,
  "description" VARCHAR(255),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deletedAt" TIMESTAMP(3),
  CONSTRAINT "CorrespondentMovement_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "CorrespondentMovement_correspondentId_currencyCode_idx"
  ON "CorrespondentMovement"("correspondentId", "currencyCode");

CREATE TABLE IF NOT EXISTS "IncomingRemittance" (
  "id" TEXT NOT NULL,
  "branchId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "correspondentId" TEXT NOT NULL,
  "remittanceNo" VARCHAR(40) NOT NULL,
  "currencyCode" VARCHAR(8) NOT NULL,
  "amount" DECIMAL(20,4) NOT NULL,
  "beneficiaryName" VARCHAR(150) NOT NULL,
  "beneficiaryPhone" VARCHAR(30),
  "senderName" VARCHAR(150),
  "idType" VARCHAR(20),
  "idNumber" VARCHAR(40),
  "pickupCode" VARCHAR(20) NOT NULL,
  "status" VARCHAR(20) NOT NULL DEFAULT 'RECEIVED',
  "notes" VARCHAR(255),
  "paidAt" TIMESTAMP(3),
  "cancelledAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deletedAt" TIMESTAMP(3),
  CONSTRAINT "IncomingRemittance_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "IncomingRemittance_branchId_remittanceNo_key"
  ON "IncomingRemittance"("branchId", "remittanceNo");
CREATE INDEX IF NOT EXISTS "IncomingRemittance_branchId_status_idx" ON "IncomingRemittance"("branchId", "status");
CREATE INDEX IF NOT EXISTS "IncomingRemittance_pickupCode_idx" ON "IncomingRemittance"("pickupCode");

CREATE TABLE IF NOT EXISTS "GoldCounterDeal" (
  "id" TEXT NOT NULL,
  "branchId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "dealNo" VARCHAR(40) NOT NULL,
  "dealType" VARCHAR(8) NOT NULL,
  "metalCode" VARCHAR(8) NOT NULL,
  "grams" DECIMAL(20,4) NOT NULL,
  "purity" DECIMAL(8,4) NOT NULL DEFAULT 1,
  "ratePerGram" DECIMAL(20,8) NOT NULL,
  "iqdAmount" DECIMAL(20,4) NOT NULL,
  "customerName" VARCHAR(150),
  "idType" VARCHAR(20),
  "idNumber" VARCHAR(40),
  "description" VARCHAR(255),
  "status" VARCHAR(20) NOT NULL DEFAULT 'POSTED',
  "dealDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deletedAt" TIMESTAMP(3),
  CONSTRAINT "GoldCounterDeal_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "GoldCounterDeal_branchId_dealNo_key" ON "GoldCounterDeal"("branchId", "dealNo");
CREATE INDEX IF NOT EXISTS "GoldCounterDeal_branchId_dealDate_idx" ON "GoldCounterDeal"("branchId", "dealDate");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ArbitrageDeal_branchId_fkey') THEN
    ALTER TABLE "ArbitrageDeal" ADD CONSTRAINT "ArbitrageDeal_branchId_fkey"
      FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ArbitrageDeal_userId_fkey') THEN
    ALTER TABLE "ArbitrageDeal" ADD CONSTRAINT "ArbitrageDeal_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Correspondent_branchId_fkey') THEN
    ALTER TABLE "Correspondent" ADD CONSTRAINT "Correspondent_branchId_fkey"
      FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CorrespondentMovement_correspondentId_fkey') THEN
    ALTER TABLE "CorrespondentMovement" ADD CONSTRAINT "CorrespondentMovement_correspondentId_fkey"
      FOREIGN KEY ("correspondentId") REFERENCES "Correspondent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'IncomingRemittance_branchId_fkey') THEN
    ALTER TABLE "IncomingRemittance" ADD CONSTRAINT "IncomingRemittance_branchId_fkey"
      FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'IncomingRemittance_userId_fkey') THEN
    ALTER TABLE "IncomingRemittance" ADD CONSTRAINT "IncomingRemittance_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'IncomingRemittance_correspondentId_fkey') THEN
    ALTER TABLE "IncomingRemittance" ADD CONSTRAINT "IncomingRemittance_correspondentId_fkey"
      FOREIGN KEY ("correspondentId") REFERENCES "Correspondent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GoldCounterDeal_branchId_fkey') THEN
    ALTER TABLE "GoldCounterDeal" ADD CONSTRAINT "GoldCounterDeal_branchId_fkey"
      FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GoldCounterDeal_userId_fkey') THEN
    ALTER TABLE "GoldCounterDeal" ADD CONSTRAINT "GoldCounterDeal_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
