CREATE TABLE "SellerReturnNote" (
  "id" TEXT NOT NULL,
  "returnRequestId" TEXT NOT NULL,
  "sellerId" TEXT NOT NULL,
  "note" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SellerReturnNote_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SellerReturnNote_returnRequestId_sellerId_key"
ON "SellerReturnNote"("returnRequestId", "sellerId");

CREATE INDEX "SellerReturnNote_sellerId_updatedAt_idx"
ON "SellerReturnNote"("sellerId", "updatedAt");

ALTER TABLE "SellerReturnNote"
ADD CONSTRAINT "SellerReturnNote_returnRequestId_fkey"
FOREIGN KEY ("returnRequestId") REFERENCES "ReturnRequest"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SellerReturnNote"
ADD CONSTRAINT "SellerReturnNote_sellerId_fkey"
FOREIGN KEY ("sellerId") REFERENCES "SellerProfile"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
