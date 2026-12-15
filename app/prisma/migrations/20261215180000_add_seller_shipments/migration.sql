CREATE TYPE "SellerShipmentStatus" AS ENUM ('PROCESSING', 'SHIPPED', 'DELIVERED');

CREATE TABLE "SellerShipment" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "sellerId" TEXT NOT NULL,
    "status" "SellerShipmentStatus" NOT NULL DEFAULT 'PROCESSING',
    "shippingProvider" TEXT,
    "trackingCode" TEXT,
    "shippedAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SellerShipment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SellerShipment_orderId_sellerId_key" ON "SellerShipment"("orderId", "sellerId");
CREATE INDEX "SellerShipment_sellerId_status_createdAt_idx" ON "SellerShipment"("sellerId", "status", "createdAt");

ALTER TABLE "SellerShipment" ADD CONSTRAINT "SellerShipment_orderId_fkey"
FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SellerShipment" ADD CONSTRAINT "SellerShipment_sellerId_fkey"
FOREIGN KEY ("sellerId") REFERENCES "SellerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
