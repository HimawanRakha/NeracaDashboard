-- CreateEnum
CREATE TYPE "UnitType" AS ENUM ('BANK_SAMPAH', 'TPS3R', 'PENGEPUL', 'RECYCLER');

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('OPERATOR', 'REVIEWER', 'CLAIMANT', 'ADMIN', 'TESTER');

-- CreateEnum
CREATE TYPE "Grade" AS ENUM ('A', 'B', 'C');

-- CreateEnum
CREATE TYPE "ObjectType" AS ENUM ('BATCH', 'LOT');

-- CreateEnum
CREATE TYPE "Status" AS ENUM ('PENDING', 'VERIFIED', 'NEEDS_REVIEW', 'REJECTED');

-- CreateEnum
CREATE TYPE "CheckStatus" AS ENUM ('PASS', 'NEEDS_REVIEW', 'REJECTED');

-- CreateEnum
CREATE TYPE "UsedBy" AS ENUM ('BATCH_INITIAL', 'LOT_INITIAL', 'HANDOFF_SEND', 'HANDOFF_RECEIVE', 'TEST');

-- CreateEnum
CREATE TYPE "ClaimPurpose" AS ENUM ('EPR_PRODUSEN', 'CAPAIAN_DAERAH');

-- CreateEnum
CREATE TYPE "ClaimStatus" AS ENUM ('ACTIVE', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ActorType" AS ENUM ('USER', 'STATION', 'SYSTEM');

-- CreateEnum
CREATE TYPE "TestKind" AS ENUM ('SCALE_ACCURACY', 'SCALE_STABILITY', 'OFFLINE_QUEUE', 'CHAIN_TRACE', 'ANOMALY_DETECTION', 'DOUBLE_CLAIM', 'CV_EVAL', 'MATCHING', 'RECORDING_TIME', 'INTEGRATION');

-- CreateEnum
CREATE TYPE "TestState" AS ENUM ('RUNNING', 'FINISHED', 'ABORTED');

-- CreateTable
CREATE TABLE "Unit" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "type" "UnitType" NOT NULL,
    "name" TEXT NOT NULL,
    "region" TEXT NOT NULL,
    "lat" DECIMAL(9,6),
    "lng" DECIMAL(9,6),
    "isTest" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Unit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "unitId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Station" (
    "id" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "apiKeyHash" TEXT NOT NULL,
    "capacityG" INTEGER NOT NULL,
    "isSimulator" BOOLEAN NOT NULL DEFAULT false,
    "firmware" TEXT,
    "lastSeenAt" TIMESTAMP(3),

    CONSTRAINT "Station_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Reading" (
    "id" BIGSERIAL NOT NULL,
    "stationId" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "weightG" INTEGER NOT NULL,
    "measuredAt" TIMESTAMP(3),
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "stable" BOOLEAN NOT NULL,
    "usedBy" "UsedBy",
    "usedAt" TIMESTAMP(3),
    "testRunId" TEXT,

    CONSTRAINT "Reading_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Depositor" (
    "id" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "consent" BOOLEAN NOT NULL DEFAULT false,
    "consentAt" TIMESTAMP(3),

    CONSTRAINT "Depositor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MaterialCategory" (
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sipsnCode" TEXT,
    "localTerm" TEXT,
    "toleranceBp" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "MaterialCategory_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "Photo" (
    "id" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "phash" TEXT NOT NULL,
    "cvTop" JSONB,
    "modelVersion" TEXT,
    "cvLatencyMs" INTEGER,
    "uploadedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "testRunId" TEXT,

    CONSTRAINT "Photo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Batch" (
    "id" TEXT NOT NULL,
    "qrCode" TEXT NOT NULL,
    "originUnitId" TEXT NOT NULL,
    "currentUnitId" TEXT NOT NULL,
    "depositorId" TEXT,
    "categoryCode" TEXT NOT NULL,
    "grade" "Grade" NOT NULL,
    "initialWeightG" INTEGER NOT NULL,
    "initialReadingId" BIGINT NOT NULL,
    "photoId" TEXT,
    "cvSuggested" TEXT,
    "status" "Status" NOT NULL DEFAULT 'PENDING',
    "flowStartedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "testRunId" TEXT,

    CONSTRAINT "Batch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Lot" (
    "id" TEXT NOT NULL,
    "qrCode" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "currentUnitId" TEXT NOT NULL,
    "categoryCode" TEXT NOT NULL,
    "weightG" INTEGER NOT NULL,
    "readingId" BIGINT NOT NULL,
    "status" "Status" NOT NULL DEFAULT 'PENDING',
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "testRunId" TEXT,

    CONSTRAINT "Lot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LotMember" (
    "lotId" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,

    CONSTRAINT "LotMember_pkey" PRIMARY KEY ("lotId","batchId")
);

-- CreateTable
CREATE TABLE "Handoff" (
    "id" TEXT NOT NULL,
    "objectType" "ObjectType" NOT NULL,
    "batchId" TEXT,
    "lotId" TEXT,
    "fromUnitId" TEXT NOT NULL,
    "toUnitId" TEXT NOT NULL,
    "sendReadingId" BIGINT NOT NULL,
    "receiveReadingId" BIGINT,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "receivedAt" TIMESTAMP(3),
    "sentById" TEXT NOT NULL,
    "receivedById" TEXT,
    "testRunId" TEXT,

    CONSTRAINT "Handoff_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CheckResult" (
    "id" TEXT NOT NULL,
    "ruleCode" TEXT NOT NULL,
    "ruleVersion" INTEGER NOT NULL,
    "objectType" TEXT NOT NULL,
    "objectId" TEXT NOT NULL,
    "status" "CheckStatus" NOT NULL,
    "detail" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),
    "resolvedById" TEXT,
    "resolution" TEXT,
    "resolutionNote" TEXT,
    "testRunId" TEXT,

    CONSTRAINT "CheckResult_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Claim" (
    "id" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "lotId" TEXT,
    "amountG" INTEGER NOT NULL,
    "claimantId" TEXT NOT NULL,
    "purpose" "ClaimPurpose" NOT NULL,
    "period" TEXT NOT NULL,
    "status" "ClaimStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cancelledAt" TIMESTAMP(3),
    "testRunId" TEXT,

    CONSTRAINT "Claim_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BuyerNeed" (
    "id" TEXT NOT NULL,
    "buyerUnitId" TEXT NOT NULL,
    "categoryCode" TEXT NOT NULL,
    "minGrade" "Grade" NOT NULL,
    "minVolumeG" INTEGER NOT NULL,
    "radiusKm" INTEGER NOT NULL,
    "pricePerKg" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "BuyerNeed_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RuleConfig" (
    "version" INTEGER NOT NULL,
    "params" JSONB NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RuleConfig_pkey" PRIMARY KEY ("version")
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
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "prevHash" TEXT NOT NULL,
    "hash" TEXT NOT NULL,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TestRun" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "kind" "TestKind" NOT NULL,
    "state" "TestState" NOT NULL DEFAULT 'RUNNING',
    "title" TEXT NOT NULL,
    "config" JSONB NOT NULL,
    "ruleVersion" INTEGER,
    "modelVersion" TEXT,
    "firmware" TEXT,
    "stationId" TEXT,
    "startedById" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "summary" JSONB,
    "notes" TEXT,

    CONSTRAINT "TestRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TestRecord" (
    "id" BIGSERIAL NOT NULL,
    "runId" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "label" TEXT,
    "input" JSONB NOT NULL,
    "expected" JSONB,
    "observed" JSONB NOT NULL,
    "pass" BOOLEAN,
    "readingId" BIGINT,
    "photoId" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TestRecord_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Unit_code_key" ON "Unit"("code");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "Reading_stationId_receivedAt_idx" ON "Reading"("stationId", "receivedAt");

-- CreateIndex
CREATE INDEX "Reading_testRunId_idx" ON "Reading"("testRunId");

-- CreateIndex
CREATE UNIQUE INDEX "Reading_stationId_seq_key" ON "Reading"("stationId", "seq");

-- CreateIndex
CREATE UNIQUE INDEX "Depositor_unitId_code_key" ON "Depositor"("unitId", "code");

-- CreateIndex
CREATE INDEX "Photo_sha256_idx" ON "Photo"("sha256");

-- CreateIndex
CREATE INDEX "Photo_phash_idx" ON "Photo"("phash");

-- CreateIndex
CREATE UNIQUE INDEX "Batch_qrCode_key" ON "Batch"("qrCode");

-- CreateIndex
CREATE UNIQUE INDEX "Batch_initialReadingId_key" ON "Batch"("initialReadingId");

-- CreateIndex
CREATE UNIQUE INDEX "Batch_photoId_key" ON "Batch"("photoId");

-- CreateIndex
CREATE INDEX "Batch_originUnitId_createdAt_idx" ON "Batch"("originUnitId", "createdAt");

-- CreateIndex
CREATE INDEX "Batch_status_idx" ON "Batch"("status");

-- CreateIndex
CREATE INDEX "Batch_testRunId_idx" ON "Batch"("testRunId");

-- CreateIndex
CREATE UNIQUE INDEX "Lot_qrCode_key" ON "Lot"("qrCode");

-- CreateIndex
CREATE UNIQUE INDEX "Lot_readingId_key" ON "Lot"("readingId");

-- CreateIndex
CREATE INDEX "Lot_testRunId_idx" ON "Lot"("testRunId");

-- CreateIndex
CREATE UNIQUE INDEX "LotMember_batchId_key" ON "LotMember"("batchId");

-- CreateIndex
CREATE UNIQUE INDEX "Handoff_sendReadingId_key" ON "Handoff"("sendReadingId");

-- CreateIndex
CREATE UNIQUE INDEX "Handoff_receiveReadingId_key" ON "Handoff"("receiveReadingId");

-- CreateIndex
CREATE INDEX "Handoff_fromUnitId_sentAt_idx" ON "Handoff"("fromUnitId", "sentAt");

-- CreateIndex
CREATE INDEX "Handoff_toUnitId_receivedAt_idx" ON "Handoff"("toUnitId", "receivedAt");

-- CreateIndex
CREATE INDEX "Handoff_testRunId_idx" ON "Handoff"("testRunId");

-- CreateIndex
CREATE INDEX "CheckResult_status_createdAt_idx" ON "CheckResult"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "CheckResult_ruleCode_objectType_objectId_key" ON "CheckResult"("ruleCode", "objectType", "objectId");

-- CreateIndex
CREATE INDEX "Claim_batchId_purpose_status_idx" ON "Claim"("batchId", "purpose", "status");

-- CreateIndex
CREATE UNIQUE INDEX "AuditLog_hash_key" ON "AuditLog"("hash");

-- CreateIndex
CREATE INDEX "AuditLog_objectType_objectId_idx" ON "AuditLog"("objectType", "objectId");

-- CreateIndex
CREATE UNIQUE INDEX "TestRun_code_key" ON "TestRun"("code");

-- CreateIndex
CREATE INDEX "TestRun_kind_startedAt_idx" ON "TestRun"("kind", "startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "TestRecord_runId_seq_key" ON "TestRecord"("runId", "seq");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Station" ADD CONSTRAINT "Station_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reading" ADD CONSTRAINT "Reading_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "Station"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reading" ADD CONSTRAINT "Reading_testRunId_fkey" FOREIGN KEY ("testRunId") REFERENCES "TestRun"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Depositor" ADD CONSTRAINT "Depositor_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Photo" ADD CONSTRAINT "Photo_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Batch" ADD CONSTRAINT "Batch_originUnitId_fkey" FOREIGN KEY ("originUnitId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Batch" ADD CONSTRAINT "Batch_currentUnitId_fkey" FOREIGN KEY ("currentUnitId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Batch" ADD CONSTRAINT "Batch_depositorId_fkey" FOREIGN KEY ("depositorId") REFERENCES "Depositor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Batch" ADD CONSTRAINT "Batch_categoryCode_fkey" FOREIGN KEY ("categoryCode") REFERENCES "MaterialCategory"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Batch" ADD CONSTRAINT "Batch_initialReadingId_fkey" FOREIGN KEY ("initialReadingId") REFERENCES "Reading"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Batch" ADD CONSTRAINT "Batch_photoId_fkey" FOREIGN KEY ("photoId") REFERENCES "Photo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Batch" ADD CONSTRAINT "Batch_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Batch" ADD CONSTRAINT "Batch_testRunId_fkey" FOREIGN KEY ("testRunId") REFERENCES "TestRun"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lot" ADD CONSTRAINT "Lot_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lot" ADD CONSTRAINT "Lot_currentUnitId_fkey" FOREIGN KEY ("currentUnitId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lot" ADD CONSTRAINT "Lot_categoryCode_fkey" FOREIGN KEY ("categoryCode") REFERENCES "MaterialCategory"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lot" ADD CONSTRAINT "Lot_readingId_fkey" FOREIGN KEY ("readingId") REFERENCES "Reading"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lot" ADD CONSTRAINT "Lot_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LotMember" ADD CONSTRAINT "LotMember_lotId_fkey" FOREIGN KEY ("lotId") REFERENCES "Lot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LotMember" ADD CONSTRAINT "LotMember_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "Batch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Handoff" ADD CONSTRAINT "Handoff_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "Batch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Handoff" ADD CONSTRAINT "Handoff_lotId_fkey" FOREIGN KEY ("lotId") REFERENCES "Lot"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Handoff" ADD CONSTRAINT "Handoff_fromUnitId_fkey" FOREIGN KEY ("fromUnitId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Handoff" ADD CONSTRAINT "Handoff_toUnitId_fkey" FOREIGN KEY ("toUnitId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Handoff" ADD CONSTRAINT "Handoff_sendReadingId_fkey" FOREIGN KEY ("sendReadingId") REFERENCES "Reading"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Handoff" ADD CONSTRAINT "Handoff_receiveReadingId_fkey" FOREIGN KEY ("receiveReadingId") REFERENCES "Reading"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Handoff" ADD CONSTRAINT "Handoff_sentById_fkey" FOREIGN KEY ("sentById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Handoff" ADD CONSTRAINT "Handoff_receivedById_fkey" FOREIGN KEY ("receivedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Claim" ADD CONSTRAINT "Claim_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "Batch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Claim" ADD CONSTRAINT "Claim_claimantId_fkey" FOREIGN KEY ("claimantId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BuyerNeed" ADD CONSTRAINT "BuyerNeed_buyerUnitId_fkey" FOREIGN KEY ("buyerUnitId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BuyerNeed" ADD CONSTRAINT "BuyerNeed_categoryCode_fkey" FOREIGN KEY ("categoryCode") REFERENCES "MaterialCategory"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TestRun" ADD CONSTRAINT "TestRun_startedById_fkey" FOREIGN KEY ("startedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TestRecord" ADD CONSTRAINT "TestRecord_runId_fkey" FOREIGN KEY ("runId") REFERENCES "TestRun"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TestRecord" ADD CONSTRAINT "TestRecord_readingId_fkey" FOREIGN KEY ("readingId") REFERENCES "Reading"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TestRecord" ADD CONSTRAINT "TestRecord_photoId_fkey" FOREIGN KEY ("photoId") REFERENCES "Photo"("id") ON DELETE SET NULL ON UPDATE CASCADE;
