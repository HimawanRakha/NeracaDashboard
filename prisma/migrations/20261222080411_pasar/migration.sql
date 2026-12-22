-- CreateEnum
CREATE TYPE "SaleState" AS ENUM ('TERSEDIA', 'DIPESAN', 'TERJUAL', 'DITARIK');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('MENUNGGU', 'DISIAPKAN', 'SELESAI', 'DIBATALKAN');

-- AlterEnum
ALTER TYPE "Role" ADD VALUE 'BUYER';

-- AlterTable
ALTER TABLE "Batch" ADD COLUMN     "listedAt" TIMESTAMP(3),
ADD COLUMN     "priceRpPerKg" INTEGER,
ADD COLUMN     "saleState" "SaleState";

-- AlterTable
ALTER TABLE "MaterialCategory" ADD COLUMN     "priceRpPerKg" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Unit" ADD COLUMN     "address" TEXT,
ADD COLUMN     "openHours" TEXT,
ADD COLUMN     "phone" TEXT,
ADD COLUMN     "photoUrl" TEXT;

-- CreateTable
CREATE TABLE "CartItem" (
    "userId" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CartItem_pkey" PRIMARY KEY ("userId","batchId")
);

-- CreateTable
CREATE TABLE "Order" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "pickupCode" TEXT NOT NULL,
    "sellerUnitId" TEXT NOT NULL,
    "buyerUnitId" TEXT NOT NULL,
    "buyerUserId" TEXT NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'MENUNGGU',
    "pickupDate" TIMESTAMP(3),
    "note" TEXT,
    "cancelReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "acceptedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),

    CONSTRAINT "Order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderItem" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "priceRpPerKg" INTEGER NOT NULL,
    "listedWeightG" INTEGER NOT NULL,
    "finalWeightG" INTEGER,
    "weighedAt" TIMESTAMP(3),
    "handoffId" TEXT,

    CONSTRAINT "OrderItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Order_code_key" ON "Order"("code");

-- CreateIndex
CREATE INDEX "Order_sellerUnitId_status_idx" ON "Order"("sellerUnitId", "status");

-- CreateIndex
CREATE INDEX "Order_buyerUnitId_status_idx" ON "Order"("buyerUnitId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "OrderItem_handoffId_key" ON "OrderItem"("handoffId");

-- CreateIndex
CREATE UNIQUE INDEX "OrderItem_orderId_batchId_key" ON "OrderItem"("orderId", "batchId");

-- CreateIndex
CREATE INDEX "Batch_saleState_currentUnitId_idx" ON "Batch"("saleState", "currentUnitId");

-- AddForeignKey
ALTER TABLE "CartItem" ADD CONSTRAINT "CartItem_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CartItem" ADD CONSTRAINT "CartItem_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "Batch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_sellerUnitId_fkey" FOREIGN KEY ("sellerUnitId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_buyerUnitId_fkey" FOREIGN KEY ("buyerUnitId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_buyerUserId_fkey" FOREIGN KEY ("buyerUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "Batch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_handoffId_fkey" FOREIGN KEY ("handoffId") REFERENCES "Handoff"("id") ON DELETE SET NULL ON UPDATE CASCADE;
