-- Record completed manual refunds and their seller-side accounting allocation.
ALTER TABLE "ReturnRequest"
ADD COLUMN "refundTransferReference" TEXT,
ADD COLUMN "refundPaidAt" TIMESTAMP(3),
ADD COLUMN "refundProcessedById" TEXT;

CREATE TABLE "SellerRefund" (
  "id" TEXT NOT NULL,
  "returnRequestId" TEXT NOT NULL,
  "sellerId" TEXT NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SellerRefund_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SellerRefund_returnRequestId_sellerId_key"
ON "SellerRefund"("returnRequestId", "sellerId");

CREATE INDEX "SellerRefund_sellerId_createdAt_idx"
ON "SellerRefund"("sellerId", "createdAt");

ALTER TABLE "SellerRefund"
ADD CONSTRAINT "SellerRefund_returnRequestId_fkey"
FOREIGN KEY ("returnRequestId") REFERENCES "ReturnRequest"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SellerRefund"
ADD CONSTRAINT "SellerRefund_sellerId_fkey"
FOREIGN KEY ("sellerId") REFERENCES "SellerProfile"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;
