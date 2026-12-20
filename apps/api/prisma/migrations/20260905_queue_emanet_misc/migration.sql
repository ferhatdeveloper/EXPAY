-- VezneTransfer.status -> TEXT (artik enum kullanmiyor)
ALTER TABLE "VezneTransfer" DROP COLUMN "status",
ADD COLUMN     "status" TEXT NOT NULL DEFAULT 'COMPLETED';

-- DropTransferFeeRule ve TransferSequence indexleri (kullanilmiyor)
DROP INDEX IF EXISTS "TransferFeeRule_branchId_currencyCode_channel_idx";
DROP INDEX IF EXISTS "TransferSequence_branchId_businessDate_idx";

-- QueueTicket tablosu
CREATE TABLE "QueueTicket" (
    "id" TEXT NOT NULL,
    "branchId" VARCHAR(36) NOT NULL,
    "code" VARCHAR(10) NOT NULL,
    "serviceType" VARCHAR(20) NOT NULL,
    "priority" VARCHAR(10) NOT NULL,
    "customerName" VARCHAR(80),
    "phone" VARCHAR(20),
    "status" VARCHAR(20) NOT NULL DEFAULT 'WAITING',
    "counterId" VARCHAR(20),
    "calledAt" TIMESTAMP(3),
    "servedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QueueTicket_pkey" PRIMARY KEY ("id")
);

-- CustomerEmanet tablosu
CREATE TABLE "CustomerEmanet" (
    "id" TEXT NOT NULL,
    "branchId" VARCHAR(36) NOT NULL,
    "customerId" VARCHAR(36) NOT NULL,
    "currency" VARCHAR(10) NOT NULL,
    "kind" VARCHAR(20) NOT NULL,
    "metalType" VARCHAR(20),
    "weightGrams" DECIMAL(18,4),
    "purity" DECIMAL(8,4),
    "initialAmount" DECIMAL(20,4) NOT NULL,
    "currentAmount" DECIMAL(20,4) NOT NULL,
    "unit" VARCHAR(10) NOT NULL,
    "entryRate" DECIMAL(20,8) NOT NULL,
    "entryTRYEquivalent" DECIMAL(20,4) NOT NULL,
    "currentTRYEquivalent" DECIMAL(20,4),
    "storageLocation" VARCHAR(80),
    "vaultNumber" VARCHAR(40),
    "referenceNo" VARCHAR(40) NOT NULL,
    "description" VARCHAR(500),
    "openedBy" VARCHAR(36) NOT NULL,
    "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),
    "closedBy" VARCHAR(36),
    "closedReason" VARCHAR(120),
    "status" VARCHAR(20) NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "CustomerEmanet_pkey" PRIMARY KEY ("id")
);

-- CustomerEmanetTransaction tablosu
CREATE TABLE "CustomerEmanetTransaction" (
    "id" TEXT NOT NULL,
    "emanetId" VARCHAR(36) NOT NULL,
    "type" VARCHAR(20) NOT NULL,
    "currency" VARCHAR(10) NOT NULL,
    "amount" DECIMAL(20,4) NOT NULL,
    "rateTRY" DECIMAL(20,8) NOT NULL,
    "tryEquivalent" DECIMAL(20,4) NOT NULL,
    "receiptId" VARCHAR(36),
    "cashAccountId" VARCHAR(36),
    "customerId" VARCHAR(36) NOT NULL,
    "description" VARCHAR(500),
    "createdBy" VARCHAR(36) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerEmanetTransaction_pkey" PRIMARY KEY ("id")
);

-- QueueTicket indexleri
CREATE INDEX "QueueTicket_branchId_status_createdAt_idx" ON "QueueTicket"("branchId", "status", "createdAt");
CREATE INDEX "QueueTicket_branchId_status_priority_createdAt_idx" ON "QueueTicket"("branchId", "status", "priority", "createdAt");
CREATE UNIQUE INDEX "QueueTicket_branchId_code_createdAt_key" ON "QueueTicket"("branchId", "code", "createdAt");

-- CustomerEmanet indexleri
CREATE UNIQUE INDEX "CustomerEmanet_referenceNo_key" ON "CustomerEmanet"("referenceNo");
CREATE INDEX "CustomerEmanet_branchId_status_openedAt_idx" ON "CustomerEmanet"("branchId", "status", "openedAt");
CREATE INDEX "CustomerEmanet_customerId_status_openedAt_idx" ON "CustomerEmanet"("customerId", "status", "openedAt");
CREATE INDEX "CustomerEmanet_referenceNo_idx" ON "CustomerEmanet"("referenceNo");
CREATE INDEX "CustomerEmanet_branchId_currency_status_idx" ON "CustomerEmanet"("branchId", "currency", "status");

-- CustomerEmanetTransaction indexleri
CREATE INDEX "CustomerEmanetTransaction_emanetId_createdAt_idx" ON "CustomerEmanetTransaction"("emanetId", "createdAt");
CREATE INDEX "CustomerEmanetTransaction_customerId_createdAt_idx" ON "CustomerEmanetTransaction"("customerId", "createdAt");

-- Foreign keys
ALTER TABLE "QueueTicket" ADD CONSTRAINT "QueueTicket_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CustomerEmanet" ADD CONSTRAINT "CustomerEmanet_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CustomerEmanet" ADD CONSTRAINT "CustomerEmanet_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CustomerEmanet" ADD CONSTRAINT "CustomerEmanet_openedBy_fkey" FOREIGN KEY ("openedBy") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CustomerEmanet" ADD CONSTRAINT "CustomerEmanet_closedBy_fkey" FOREIGN KEY ("closedBy") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "CustomerEmanetTransaction" ADD CONSTRAINT "CustomerEmanetTransaction_emanetId_fkey" FOREIGN KEY ("emanetId") REFERENCES "CustomerEmanet"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CustomerEmanetTransaction" ADD CONSTRAINT "CustomerEmanetTransaction_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
