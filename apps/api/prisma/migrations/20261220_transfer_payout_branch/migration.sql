-- Nakit teslim şubesi: gönderen şubeden farklı olabilir.
ALTER TABLE "MoneyTransfer" ADD COLUMN IF NOT EXISTS "payoutBranchId" TEXT;

UPDATE "MoneyTransfer"
SET "payoutBranchId" = "branchId"
WHERE "payoutBranchId" IS NULL;

CREATE INDEX IF NOT EXISTS "MoneyTransfer_payoutBranchId_status_idx"
  ON "MoneyTransfer" ("payoutBranchId", "status");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'MoneyTransfer_payoutBranchId_fkey'
  ) THEN
    ALTER TABLE "MoneyTransfer"
      ADD CONSTRAINT "MoneyTransfer_payoutBranchId_fkey"
      FOREIGN KEY ("payoutBranchId") REFERENCES "Branch"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
