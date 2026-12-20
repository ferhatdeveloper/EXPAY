-- CreateTable
CREATE TABLE "MoneyTransfer" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "transferNo" VARCHAR(40) NOT NULL,
    "currencyCode" VARCHAR(8) NOT NULL,
    "amount" DECIMAL(20,4) NOT NULL,
    "feeFixed" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "feePercent" DECIMAL(8,4) NOT NULL DEFAULT 0,
    "feeTotal" DECIMAL(20,4) NOT NULL,
    "feeIncluded" BOOLEAN NOT NULL DEFAULT false,
    "payoutAmount" DECIMAL(20,4) NOT NULL,
    "payoutCurrency" VARCHAR(8) NOT NULL,
    "appliedRate" DECIMAL(20,8) NOT NULL,
    "channel" "TransferChannel" NOT NULL,
    "status" "TransferStatus" NOT NULL DEFAULT 'DRAFT',
    "senderId" TEXT NOT NULL,
    "receiverFullName" VARCHAR(150) NOT NULL,
    "receiverPhone" VARCHAR(30),
    "receiverCountry" VARCHAR(8) NOT NULL,
    "receiverCity" VARCHAR(80),
    "receiverAddress" VARCHAR(255),
    "receiverBankName" VARCHAR(80),
    "receiverIBAN" VARCHAR(40),
    "receiverWalletId" VARCHAR(80),
    "pickupCode" VARCHAR(20),
    "idDocumentType" VARCHAR(20),
    "idDocumentNumber" VARCHAR(40),
    "idDocumentImage" TEXT,
    "idDocumentMime" VARCHAR(40),
    "idCapturedAt" TIMESTAMP(3),
    "cashAccountId" TEXT,
    "cashTxnId" TEXT,
    "customerTxnId" TEXT,
    "voucherId" TEXT,
    "receiptId" TEXT,
    "postedAt" TIMESTAMP(3),
    "paidOutAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "cancellationReason" VARCHAR(255),
    "notes" VARCHAR(500),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "MoneyTransfer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TransferSequence" (
    "branchId" TEXT NOT NULL,
    "businessDate" DATE NOT NULL,
    "lastNo" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "TransferSequence_pkey" PRIMARY KEY ("branchId","businessDate")
);

-- CreateTable
CREATE TABLE "TransferFeeRule" (
    "id" TEXT NOT NULL,
    "branchId" TEXT,
    "currencyCode" VARCHAR(8) NOT NULL,
    "channel" "TransferChannel" NOT NULL,
    "minAmount" DECIMAL(20,4),
    "maxAmount" DECIMAL(20,4),
    "feeFixed" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "feePercent" DECIMAL(8,4) NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TransferFeeRule_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MoneyTransfer_branchId_createdAt_idx" ON "MoneyTransfer"("branchId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "MoneyTransfer_transferNo_key" ON "MoneyTransfer"("transferNo");

-- CreateIndex
CREATE INDEX "MoneyTransfer_transferNo_idx" ON "MoneyTransfer"("transferNo");

-- CreateIndex
CREATE INDEX "MoneyTransfer_status_idx" ON "MoneyTransfer"("status");

-- CreateIndex
CREATE INDEX "MoneyTransfer_receiverCountry_idx" ON "MoneyTransfer"("receiverCountry");

-- CreateIndex
CREATE INDEX "TransferSequence_branchId_businessDate_idx" ON "TransferSequence"("branchId", "businessDate");

-- CreateIndex
CREATE INDEX "TransferFeeRule_branchId_currencyCode_channel_idx" ON "TransferFeeRule"("branchId", "currencyCode", "channel");

-- AddForeignKey
ALTER TABLE "MoneyTransfer" ADD CONSTRAINT "MoneyTransfer_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MoneyTransfer" ADD CONSTRAINT "MoneyTransfer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MoneyTransfer" ADD CONSTRAINT "MoneyTransfer_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MoneyTransfer" ADD CONSTRAINT "MoneyTransfer_cashAccountId_fkey" FOREIGN KEY ("cashAccountId") REFERENCES "CashAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;
