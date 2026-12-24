-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UnitType" AS ENUM ('BANK_SAMPAH', 'TPS3R', 'PENGEPUL', 'RECYCLER', 'PEMERINTAH');

-- CreateEnum
CREATE TYPE "UnitStatus" AS ENUM ('MENUNGGU', 'AKTIF', 'DITOLAK', 'NONAKTIF');

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('PEMASOK', 'PENGEPUL', 'RECYCLER', 'PEMERINTAH', 'ADMIN');

-- CreateEnum
CREATE TYPE "WeightSource" AS ENUM ('TIMBANGAN', 'DIKETIK');

-- CreateEnum
CREATE TYPE "DepositSource" AS ENUM ('NASABAH', 'HASIL_PILAH', 'BELI_LUAR');

-- CreateEnum
CREATE TYPE "PayMode" AS ENUM ('TABUNGAN', 'TUNAI', 'TANPA');

-- CreateEnum
CREATE TYPE "StockMoveKind" AS ENUM ('SETORAN', 'TERIMA', 'KIRIM', 'OPNAME', 'KOREKSI');

-- CreateEnum
CREATE TYPE "OpnameReason" AS ENUM ('SUSUT', 'MENGERING', 'SALAH_CATAT', 'LAINNYA');

-- CreateEnum
CREATE TYPE "SavingsKind" AS ENUM ('SETOR', 'TARIK', 'KOREKSI');

-- CreateEnum
CREATE TYPE "QualityTier" AS ENUM ('BERSIH', 'CUKUP', 'CAMPUR');

-- CreateEnum
CREATE TYPE "QualityEngine" AS ENUM ('GEMINI', 'LOKAL', 'MANUAL');

-- CreateEnum
CREATE TYPE "QualityStatus" AS ENUM ('BERJALAN', 'SELESAI', 'DIBATALKAN');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('MENUNGGU', 'DISETUJUI', 'DIKIRIM', 'SELESAI', 'DITOLAK', 'DIBATALKAN');

-- CreateEnum
CREATE TYPE "ShipmentStatus" AS ENUM ('SIAP', 'DIKIRIM', 'DITERIMA');

-- CreateEnum
CREATE TYPE "FlagKind" AS ENUM ('SELISIH_BERAT', 'OPNAME_BESAR', 'KELUHAN_MUTU');

-- CreateEnum
CREATE TYPE "FlagStatus" AS ENUM ('BARU', 'DITINJAU', 'SELESAI');

-- CreateEnum
CREATE TYPE "ReadingKind" AS ENUM ('BERAT', 'KADAR_AIR');

-- CreateEnum
CREATE TYPE "UsedBy" AS ENUM ('SETORAN', 'OPNAME', 'KIRIM', 'TERIMA', 'KUALITAS', 'UJI');

-- CreateEnum
CREATE TYPE "ActorType" AS ENUM ('USER', 'STATION', 'SYSTEM');

-- CreateEnum
CREATE TYPE "TestKind" AS ENUM ('NERACA_STOK', 'SELISIH_RESI', 'AKURASI_AI', 'KALIBRASI_TIMBANGAN', 'REKOMENDASI');

-- CreateEnum
CREATE TYPE "TestState" AS ENUM ('BERJALAN', 'SELESAI');

-- CreateTable
CREATE TABLE "Unit" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "type" "UnitType" NOT NULL,
    "name" TEXT NOT NULL,
    "region" TEXT NOT NULL,
    "district" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "phone" TEXT,
    "openHours" TEXT,
    "about" TEXT,
    "status" "UnitStatus" NOT NULL DEFAULT 'MENUNGGU',
    "verifiedAt" TIMESTAMP(3),
    "verifiedById" TEXT,
    "verifyNote" TEXT,
    "isSample" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Unit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "phone" TEXT,
    "role" "Role" NOT NULL,
    "unitId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastLoginAt" TIMESTAMP(3),

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Material" (
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "group" TEXT NOT NULL,
    "sort" INTEGER NOT NULL,
    "refPriceRp" INTEGER NOT NULL,
    "toleranceBp" INTEGER NOT NULL,
    "needsMoisture" BOOLEAN NOT NULL DEFAULT false,
    "sipsnCode" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Material_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "Stock" (
    "id" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "materialCode" TEXT NOT NULL,
    "buyPriceRp" INTEGER,
    "sellPriceRp" INTEGER,
    "listed" BOOLEAN NOT NULL DEFAULT false,
    "minOrderG" INTEGER NOT NULL DEFAULT 10000,
    "stockG" INTEGER NOT NULL DEFAULT 0,
    "reservedG" INTEGER NOT NULL DEFAULT 0,
    "tier" "QualityTier",
    "cleanPct" INTEGER,
    "moisturePct" DOUBLE PRECISION,
    "brands" JSONB,
    "colors" JSONB,
    "qualityAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Stock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockMove" (
    "id" BIGSERIAL NOT NULL,
    "unitId" TEXT NOT NULL,
    "materialCode" TEXT NOT NULL,
    "kind" "StockMoveKind" NOT NULL,
    "deltaG" INTEGER NOT NULL,
    "balanceG" INTEGER NOT NULL,
    "weightSource" "WeightSource" NOT NULL,
    "refType" TEXT NOT NULL,
    "refId" TEXT NOT NULL,
    "refCode" TEXT,
    "note" TEXT,
    "actorId" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StockMove_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockLot" (
    "id" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "materialCode" TEXT NOT NULL,
    "initialG" INTEGER NOT NULL,
    "remainingG" INTEGER NOT NULL,
    "weightSource" "WeightSource" NOT NULL,
    "depositLineId" TEXT,
    "parentItemId" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StockLot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LotUse" (
    "id" TEXT NOT NULL,
    "lotId" TEXT NOT NULL,
    "grams" INTEGER NOT NULL,
    "shipmentItemId" TEXT,
    "opnameId" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LotUse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Customer" (
    "id" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "savingsRp" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Customer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SavingsMove" (
    "id" BIGSERIAL NOT NULL,
    "customerId" TEXT NOT NULL,
    "kind" "SavingsKind" NOT NULL,
    "deltaRp" INTEGER NOT NULL,
    "balanceRp" INTEGER NOT NULL,
    "depositId" TEXT,
    "note" TEXT,
    "actorId" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SavingsMove_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Deposit" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "source" "DepositSource" NOT NULL,
    "sourceLabel" TEXT,
    "customerId" TEXT,
    "payMode" "PayMode" NOT NULL DEFAULT 'TANPA',
    "totalG" INTEGER NOT NULL,
    "totalRp" INTEGER NOT NULL,
    "actorId" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "voidedAt" TIMESTAMP(3),
    "voidedById" TEXT,
    "voidReason" TEXT,

    CONSTRAINT "Deposit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DepositLine" (
    "id" TEXT NOT NULL,
    "depositId" TEXT NOT NULL,
    "materialCode" TEXT NOT NULL,
    "weightG" INTEGER NOT NULL,
    "weightSource" "WeightSource" NOT NULL,
    "readingId" BIGINT,
    "priceRp" INTEGER NOT NULL,
    "valueRp" INTEGER NOT NULL,

    CONSTRAINT "DepositLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Opname" (
    "id" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "materialCode" TEXT NOT NULL,
    "beforeG" INTEGER NOT NULL,
    "countedG" INTEGER NOT NULL,
    "deltaG" INTEGER NOT NULL,
    "weightSource" "WeightSource" NOT NULL,
    "readingId" BIGINT,
    "reason" "OpnameReason" NOT NULL,
    "note" TEXT,
    "actorId" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Opname_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QualityCheck" (
    "id" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "materialCode" TEXT NOT NULL,
    "status" "QualityStatus" NOT NULL DEFAULT 'BERJALAN',
    "engine" "QualityEngine",
    "model" TEXT,
    "tier" "QualityTier",
    "cleanPct" INTEGER,
    "moisturePct" DOUBLE PRECISION,
    "moistureSource" "WeightSource",
    "moistureReadingId" BIGINT,
    "brands" JSONB,
    "colors" JSONB,
    "itemCount" INTEGER,
    "note" TEXT,
    "aiResult" JSONB,
    "corrected" BOOLEAN NOT NULL DEFAULT false,
    "stockG" INTEGER NOT NULL DEFAULT 0,
    "latencyMs" INTEGER,
    "actorId" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "QualityCheck_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Photo" (
    "id" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "checkId" TEXT,
    "path" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "sharpness" DOUBLE PRECISION,
    "result" JSONB,
    "actorId" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Photo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CartItem" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sellerId" TEXT NOT NULL,
    "materialCode" TEXT NOT NULL,
    "weightG" INTEGER NOT NULL,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CartItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderPlan" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "buyerId" TEXT NOT NULL,
    "materialCode" TEXT NOT NULL,
    "needG" INTEGER NOT NULL,
    "strategy" TEXT NOT NULL,
    "goodsRp" INTEGER NOT NULL,
    "transportRp" INTEGER NOT NULL,
    "distanceM" INTEGER NOT NULL,
    "snapshot" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Order" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "buyerId" TEXT NOT NULL,
    "sellerId" TEXT NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'MENUNGGU',
    "planId" TEXT,
    "planSeq" INTEGER,
    "preorderFor" TIMESTAMP(3),
    "goodsRp" INTEGER NOT NULL,
    "feeRp" INTEGER NOT NULL,
    "finalRp" INTEGER,
    "note" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMP(3),
    "decidedById" TEXT,
    "closedAt" TIMESTAMP(3),
    "closeReason" TEXT,

    CONSTRAINT "Order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderItem" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "materialCode" TEXT NOT NULL,
    "weightG" INTEGER NOT NULL,
    "reservedG" INTEGER NOT NULL DEFAULT 0,
    "priceRp" INTEGER NOT NULL,

    CONSTRAINT "OrderItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Shipment" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "status" "ShipmentStatus" NOT NULL DEFAULT 'SIAP',
    "vehicle" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMP(3),
    "sentById" TEXT,
    "receivedAt" TIMESTAMP(3),
    "receivedById" TEXT,

    CONSTRAINT "Shipment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShipmentItem" (
    "id" TEXT NOT NULL,
    "shipmentId" TEXT NOT NULL,
    "materialCode" TEXT NOT NULL,
    "orderedG" INTEGER NOT NULL,
    "sentG" INTEGER,
    "sentSource" "WeightSource",
    "sentReadingId" BIGINT,
    "receivedG" INTEGER,
    "receivedSource" "WeightSource",
    "receivedReadingId" BIGINT,
    "gapBp" INTEGER,
    "flagged" BOOLEAN NOT NULL DEFAULT false,
    "complaint" TEXT,

    CONSTRAINT "ShipmentItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Flag" (
    "id" TEXT NOT NULL,
    "kind" "FlagKind" NOT NULL,
    "status" "FlagStatus" NOT NULL DEFAULT 'BARU',
    "unitId" TEXT NOT NULL,
    "materialCode" TEXT,
    "shipmentItemId" TEXT,
    "opnameId" TEXT,
    "message" TEXT NOT NULL,
    "valueBp" INTEGER,
    "limitBp" INTEGER,
    "note" TEXT,
    "handledById" TEXT,
    "handledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Flag_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Station" (
    "id" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "capacityG" INTEGER NOT NULL DEFAULT 150000,
    "apiKeyHash" TEXT NOT NULL,
    "firmware" TEXT,
    "hasMoisture" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "lastSeenAt" TIMESTAMP(3),
    "calibratedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Station_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Reading" (
    "id" BIGSERIAL NOT NULL,
    "stationId" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "kind" "ReadingKind" NOT NULL DEFAULT 'BERAT',
    "value" INTEGER NOT NULL,
    "stable" BOOLEAN NOT NULL DEFAULT true,
    "measuredAt" TIMESTAMP(3),
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "usedBy" "UsedBy",
    "usedAt" TIMESTAMP(3),

    CONSTRAINT "Reading_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RuleConfig" (
    "id" SERIAL NOT NULL,
    "params" JSONB NOT NULL,
    "note" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "actorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RuleConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" BIGSERIAL NOT NULL,
    "actorType" "ActorType" NOT NULL,
    "actorId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "objectType" TEXT NOT NULL,
    "objectId" TEXT NOT NULL,
    "before" JSONB,
    "after" JSONB,
    "at" TIMESTAMP(3) NOT NULL,
    "prevHash" TEXT NOT NULL,
    "hash" TEXT NOT NULL,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TestRun" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "kind" "TestKind" NOT NULL,
    "state" "TestState" NOT NULL DEFAULT 'BERJALAN',
    "stationId" TEXT,
    "params" JSONB,
    "summary" JSONB,
    "passed" BOOLEAN,
    "actorId" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),

    CONSTRAINT "TestRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TestRecord" (
    "id" BIGSERIAL NOT NULL,
    "runId" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "expected" JSONB,
    "actual" JSONB,
    "pass" BOOLEAN,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TestRecord_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Unit_code_key" ON "Unit"("code");

-- CreateIndex
CREATE INDEX "Unit_type_status_idx" ON "Unit"("type", "status");

-- CreateIndex
CREATE INDEX "Unit_region_district_idx" ON "Unit"("region", "district");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "Stock_materialCode_listed_idx" ON "Stock"("materialCode", "listed");

-- CreateIndex
CREATE UNIQUE INDEX "Stock_unitId_materialCode_key" ON "Stock"("unitId", "materialCode");

-- CreateIndex
CREATE INDEX "StockMove_unitId_materialCode_at_idx" ON "StockMove"("unitId", "materialCode", "at");

-- CreateIndex
CREATE INDEX "StockMove_kind_at_idx" ON "StockMove"("kind", "at");

-- CreateIndex
CREATE INDEX "StockMove_refType_refId_idx" ON "StockMove"("refType", "refId");

-- CreateIndex
CREATE UNIQUE INDEX "StockLot_depositLineId_key" ON "StockLot"("depositLineId");

-- CreateIndex
CREATE UNIQUE INDEX "StockLot_parentItemId_key" ON "StockLot"("parentItemId");

-- CreateIndex
CREATE INDEX "StockLot_unitId_materialCode_remainingG_idx" ON "StockLot"("unitId", "materialCode", "remainingG");

-- CreateIndex
CREATE INDEX "LotUse_shipmentItemId_idx" ON "LotUse"("shipmentItemId");

-- CreateIndex
CREATE INDEX "LotUse_lotId_idx" ON "LotUse"("lotId");

-- CreateIndex
CREATE UNIQUE INDEX "Customer_unitId_number_key" ON "Customer"("unitId", "number");

-- CreateIndex
CREATE INDEX "SavingsMove_customerId_at_idx" ON "SavingsMove"("customerId", "at");

-- CreateIndex
CREATE UNIQUE INDEX "Deposit_code_key" ON "Deposit"("code");

-- CreateIndex
CREATE INDEX "Deposit_unitId_at_idx" ON "Deposit"("unitId", "at");

-- CreateIndex
CREATE INDEX "Deposit_customerId_idx" ON "Deposit"("customerId");

-- CreateIndex
CREATE UNIQUE INDEX "DepositLine_readingId_key" ON "DepositLine"("readingId");

-- CreateIndex
CREATE INDEX "DepositLine_materialCode_idx" ON "DepositLine"("materialCode");

-- CreateIndex
CREATE INDEX "DepositLine_depositId_idx" ON "DepositLine"("depositId");

-- CreateIndex
CREATE UNIQUE INDEX "Opname_readingId_key" ON "Opname"("readingId");

-- CreateIndex
CREATE INDEX "Opname_unitId_materialCode_at_idx" ON "Opname"("unitId", "materialCode", "at");

-- CreateIndex
CREATE UNIQUE INDEX "QualityCheck_moistureReadingId_key" ON "QualityCheck"("moistureReadingId");

-- CreateIndex
CREATE INDEX "QualityCheck_unitId_materialCode_finishedAt_idx" ON "QualityCheck"("unitId", "materialCode", "finishedAt");

-- CreateIndex
CREATE INDEX "QualityCheck_status_idx" ON "QualityCheck"("status");

-- CreateIndex
CREATE INDEX "Photo_checkId_idx" ON "Photo"("checkId");

-- CreateIndex
CREATE UNIQUE INDEX "CartItem_userId_sellerId_materialCode_key" ON "CartItem"("userId", "sellerId", "materialCode");

-- CreateIndex
CREATE UNIQUE INDEX "OrderPlan_code_key" ON "OrderPlan"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Order_code_key" ON "Order"("code");

-- CreateIndex
CREATE INDEX "Order_buyerId_createdAt_idx" ON "Order"("buyerId", "createdAt");

-- CreateIndex
CREATE INDEX "Order_sellerId_status_idx" ON "Order"("sellerId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "OrderItem_orderId_materialCode_key" ON "OrderItem"("orderId", "materialCode");

-- CreateIndex
CREATE UNIQUE INDEX "Shipment_code_key" ON "Shipment"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Shipment_orderId_key" ON "Shipment"("orderId");

-- CreateIndex
CREATE INDEX "Shipment_status_sentAt_idx" ON "Shipment"("status", "sentAt");

-- CreateIndex
CREATE UNIQUE INDEX "ShipmentItem_sentReadingId_key" ON "ShipmentItem"("sentReadingId");

-- CreateIndex
CREATE UNIQUE INDEX "ShipmentItem_receivedReadingId_key" ON "ShipmentItem"("receivedReadingId");

-- CreateIndex
CREATE UNIQUE INDEX "ShipmentItem_shipmentId_materialCode_key" ON "ShipmentItem"("shipmentId", "materialCode");

-- CreateIndex
CREATE INDEX "Flag_status_createdAt_idx" ON "Flag"("status", "createdAt");

-- CreateIndex
CREATE INDEX "Flag_unitId_idx" ON "Flag"("unitId");

-- CreateIndex
CREATE INDEX "Reading_stationId_receivedAt_idx" ON "Reading"("stationId", "receivedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Reading_stationId_seq_key" ON "Reading"("stationId", "seq");

-- CreateIndex
CREATE UNIQUE INDEX "AuditLog_hash_key" ON "AuditLog"("hash");

-- CreateIndex
CREATE INDEX "AuditLog_objectType_objectId_idx" ON "AuditLog"("objectType", "objectId");

-- CreateIndex
CREATE INDEX "AuditLog_at_idx" ON "AuditLog"("at");

-- CreateIndex
CREATE UNIQUE INDEX "TestRun_code_key" ON "TestRun"("code");

-- CreateIndex
CREATE INDEX "TestRun_kind_startedAt_idx" ON "TestRun"("kind", "startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "TestRecord_runId_seq_key" ON "TestRecord"("runId", "seq");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Stock" ADD CONSTRAINT "Stock_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Stock" ADD CONSTRAINT "Stock_materialCode_fkey" FOREIGN KEY ("materialCode") REFERENCES "Material"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMove" ADD CONSTRAINT "StockMove_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMove" ADD CONSTRAINT "StockMove_materialCode_fkey" FOREIGN KEY ("materialCode") REFERENCES "Material"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockLot" ADD CONSTRAINT "StockLot_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockLot" ADD CONSTRAINT "StockLot_materialCode_fkey" FOREIGN KEY ("materialCode") REFERENCES "Material"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockLot" ADD CONSTRAINT "StockLot_depositLineId_fkey" FOREIGN KEY ("depositLineId") REFERENCES "DepositLine"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockLot" ADD CONSTRAINT "StockLot_parentItemId_fkey" FOREIGN KEY ("parentItemId") REFERENCES "ShipmentItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LotUse" ADD CONSTRAINT "LotUse_lotId_fkey" FOREIGN KEY ("lotId") REFERENCES "StockLot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LotUse" ADD CONSTRAINT "LotUse_shipmentItemId_fkey" FOREIGN KEY ("shipmentItemId") REFERENCES "ShipmentItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LotUse" ADD CONSTRAINT "LotUse_opnameId_fkey" FOREIGN KEY ("opnameId") REFERENCES "Opname"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SavingsMove" ADD CONSTRAINT "SavingsMove_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Deposit" ADD CONSTRAINT "Deposit_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Deposit" ADD CONSTRAINT "Deposit_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DepositLine" ADD CONSTRAINT "DepositLine_depositId_fkey" FOREIGN KEY ("depositId") REFERENCES "Deposit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DepositLine" ADD CONSTRAINT "DepositLine_materialCode_fkey" FOREIGN KEY ("materialCode") REFERENCES "Material"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DepositLine" ADD CONSTRAINT "DepositLine_readingId_fkey" FOREIGN KEY ("readingId") REFERENCES "Reading"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Opname" ADD CONSTRAINT "Opname_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Opname" ADD CONSTRAINT "Opname_materialCode_fkey" FOREIGN KEY ("materialCode") REFERENCES "Material"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Opname" ADD CONSTRAINT "Opname_readingId_fkey" FOREIGN KEY ("readingId") REFERENCES "Reading"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QualityCheck" ADD CONSTRAINT "QualityCheck_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QualityCheck" ADD CONSTRAINT "QualityCheck_materialCode_fkey" FOREIGN KEY ("materialCode") REFERENCES "Material"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QualityCheck" ADD CONSTRAINT "QualityCheck_moistureReadingId_fkey" FOREIGN KEY ("moistureReadingId") REFERENCES "Reading"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Photo" ADD CONSTRAINT "Photo_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Photo" ADD CONSTRAINT "Photo_checkId_fkey" FOREIGN KEY ("checkId") REFERENCES "QualityCheck"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CartItem" ADD CONSTRAINT "CartItem_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CartItem" ADD CONSTRAINT "CartItem_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CartItem" ADD CONSTRAINT "CartItem_materialCode_fkey" FOREIGN KEY ("materialCode") REFERENCES "Material"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderPlan" ADD CONSTRAINT "OrderPlan_buyerId_fkey" FOREIGN KEY ("buyerId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderPlan" ADD CONSTRAINT "OrderPlan_materialCode_fkey" FOREIGN KEY ("materialCode") REFERENCES "Material"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_buyerId_fkey" FOREIGN KEY ("buyerId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_planId_fkey" FOREIGN KEY ("planId") REFERENCES "OrderPlan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_materialCode_fkey" FOREIGN KEY ("materialCode") REFERENCES "Material"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Shipment" ADD CONSTRAINT "Shipment_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShipmentItem" ADD CONSTRAINT "ShipmentItem_shipmentId_fkey" FOREIGN KEY ("shipmentId") REFERENCES "Shipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShipmentItem" ADD CONSTRAINT "ShipmentItem_materialCode_fkey" FOREIGN KEY ("materialCode") REFERENCES "Material"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShipmentItem" ADD CONSTRAINT "ShipmentItem_sentReadingId_fkey" FOREIGN KEY ("sentReadingId") REFERENCES "Reading"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShipmentItem" ADD CONSTRAINT "ShipmentItem_receivedReadingId_fkey" FOREIGN KEY ("receivedReadingId") REFERENCES "Reading"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Flag" ADD CONSTRAINT "Flag_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Flag" ADD CONSTRAINT "Flag_materialCode_fkey" FOREIGN KEY ("materialCode") REFERENCES "Material"("code") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Flag" ADD CONSTRAINT "Flag_shipmentItemId_fkey" FOREIGN KEY ("shipmentItemId") REFERENCES "ShipmentItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Flag" ADD CONSTRAINT "Flag_opnameId_fkey" FOREIGN KEY ("opnameId") REFERENCES "Opname"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Station" ADD CONSTRAINT "Station_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reading" ADD CONSTRAINT "Reading_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "Station"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TestRun" ADD CONSTRAINT "TestRun_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "Station"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TestRecord" ADD CONSTRAINT "TestRecord_runId_fkey" FOREIGN KEY ("runId") REFERENCES "TestRun"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

