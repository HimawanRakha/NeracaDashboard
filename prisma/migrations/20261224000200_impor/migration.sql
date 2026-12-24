-- Impor setoran dari aplikasi lain.
-- AlterTable
ALTER TABLE "Deposit" ADD COLUMN     "importId" TEXT;

-- CreateTable
CREATE TABLE "ImportBatch" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "rows" INTEGER NOT NULL,
    "skipped" INTEGER NOT NULL,
    "totalG" INTEGER NOT NULL,
    "actorId" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "voidedAt" TIMESTAMP(3),
    "voidReason" TEXT,

    CONSTRAINT "ImportBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ImportKey" (
    "unitId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,

    CONSTRAINT "ImportKey_pkey" PRIMARY KEY ("unitId","key")
);

-- CreateIndex
CREATE UNIQUE INDEX "ImportBatch_code_key" ON "ImportBatch"("code");

-- CreateIndex
CREATE INDEX "ImportBatch_unitId_at_idx" ON "ImportBatch"("unitId", "at");

-- CreateIndex
CREATE INDEX "ImportKey_batchId_idx" ON "ImportKey"("batchId");

-- CreateIndex
CREATE INDEX "Deposit_importId_idx" ON "Deposit"("importId");

-- AddForeignKey
ALTER TABLE "Deposit" ADD CONSTRAINT "Deposit_importId_fkey" FOREIGN KEY ("importId") REFERENCES "ImportBatch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImportBatch" ADD CONSTRAINT "ImportBatch_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImportKey" ADD CONSTRAINT "ImportKey_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "ImportBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Isi impor tidak dapat diubah; pembatalan ditulis sebagai penanda dengan alasan.
ALTER TABLE "ImportBatch" ADD CONSTRAINT impor_wajar CHECK ("rows" > 0 AND "skipped" >= 0 AND "totalG" > 0);
CREATE FUNCTION kunci_impor() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Impor tidak boleh dihapus; batalkan dengan alasan'; END IF;
  IF OLD."voidedAt" IS NOT NULL THEN RAISE EXCEPTION 'Impor % sudah dibatalkan', OLD.code; END IF;
  IF (to_jsonb(NEW) - 'voidedAt' - 'voidReason') <> (to_jsonb(OLD) - 'voidedAt' - 'voidReason') THEN RAISE EXCEPTION 'Isi impor tidak dapat diubah'; END IF;
  RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER kunci_impor BEFORE UPDATE OR DELETE ON "ImportBatch" FOR EACH ROW EXECUTE FUNCTION kunci_impor();
