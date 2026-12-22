-- CreateEnum
CREATE TYPE "CaptureState" AS ENUM ('BERJALAN', 'SELESAI', 'DIBATALKAN');

-- AlterTable
ALTER TABLE "Photo" ADD COLUMN     "captureSessionId" TEXT,
ADD COLUMN     "readingId" BIGINT,
ADD COLUMN     "retakes" INTEGER,
ADD COLUMN     "shotIndex" INTEGER,
ADD COLUMN     "weightG" INTEGER;

-- AlterTable
ALTER TABLE "Station" ADD COLUMN     "cameraSeenAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "CaptureSession" (
    "id" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "stationId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "state" "CaptureState" NOT NULL DEFAULT 'BERJALAN',
    "manualShots" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "cvCategory" TEXT,
    "cvGrade" "Grade",
    "cvAgreement" DOUBLE PRECISION,
    "finalCategory" TEXT,
    "finalGrade" "Grade",
    "corrected" BOOLEAN,
    "reasons" TEXT[],
    "batchId" TEXT,

    CONSTRAINT "CaptureSession_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CaptureSession_batchId_key" ON "CaptureSession"("batchId");

-- CreateIndex
CREATE INDEX "CaptureSession_stationId_state_idx" ON "CaptureSession"("stationId", "state");

-- CreateIndex
CREATE INDEX "CaptureSession_unitId_createdAt_idx" ON "CaptureSession"("unitId", "createdAt");

-- CreateIndex
CREATE INDEX "Photo_captureSessionId_idx" ON "Photo"("captureSessionId");

-- AddForeignKey
ALTER TABLE "Photo" ADD CONSTRAINT "Photo_captureSessionId_fkey" FOREIGN KEY ("captureSessionId") REFERENCES "CaptureSession"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaptureSession" ADD CONSTRAINT "CaptureSession_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaptureSession" ADD CONSTRAINT "CaptureSession_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "Station"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaptureSession" ADD CONSTRAINT "CaptureSession_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CaptureSession" ADD CONSTRAINT "CaptureSession_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "Batch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

