-- NERACA — aturan yang tidak dapat ditulis di Prisma.

-- Berat harus positif
ALTER TABLE "Reading" ADD CONSTRAINT reading_weight_pos CHECK ("weightG" > 0);

-- Serah terima menunjuk tepat satu objek
ALTER TABLE "Handoff" ADD CONSTRAINT handoff_one_object
  CHECK (("batchId" IS NULL) <> ("lotId" IS NULL));

-- Klaim harus positif
ALTER TABLE "Claim" ADD CONSTRAINT claim_amount_pos CHECK ("amountG" > 0);

-- Tabel hanya-tambah: log audit dan rekaman uji
CREATE FUNCTION append_only() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION '% hanya boleh ditambah', TG_TABLE_NAME; END; $$ LANGUAGE plpgsql;
CREATE TRIGGER audit_lock  BEFORE UPDATE OR DELETE ON "AuditLog"
  FOR EACH ROW EXECUTE FUNCTION append_only();
CREATE TRIGGER record_lock BEFORE UPDATE OR DELETE ON "TestRecord"
  FOR EACH ROW EXECUTE FUNCTION append_only();

-- Uji yang sudah selesai tidak boleh diubah
CREATE FUNCTION run_lock() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'TestRun tidak boleh dihapus'; END IF;
  IF OLD.state <> 'RUNNING' THEN RAISE EXCEPTION 'TestRun % sudah ditutup', OLD.code; END IF;
  RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER run_lock BEFORE UPDATE OR DELETE ON "TestRun"
  FOR EACH ROW EXECUTE FUNCTION run_lock();

-- Pembacaan timbangan tidak dapat diubah; hanya usedBy/usedAt yang boleh diisi sekali (V6).
-- Penghapusan hanya untuk data uji (testRunId terisi).
CREATE FUNCTION reading_guard() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD."testRunId" IS NULL THEN RAISE EXCEPTION 'Pembacaan timbangan tidak boleh dihapus'; END IF;
    RETURN OLD;
  END IF;
  IF NEW."stationId" <> OLD."stationId" OR NEW.seq <> OLD.seq OR NEW."weightG" <> OLD."weightG"
     OR NEW."measuredAt" IS DISTINCT FROM OLD."measuredAt" OR NEW."receivedAt" <> OLD."receivedAt"
     OR NEW.stable <> OLD.stable THEN
    RAISE EXCEPTION 'Pembacaan timbangan tidak dapat diubah';
  END IF;
  IF OLD."usedBy" IS NOT NULL AND NEW."usedBy" IS DISTINCT FROM OLD."usedBy" THEN
    RAISE EXCEPTION 'Pembacaan sudah dipakai untuk transaksi lain';
  END IF;
  RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER reading_guard BEFORE UPDATE OR DELETE ON "Reading"
  FOR EACH ROW EXECUTE FUNCTION reading_guard();

-- Klaim tidak dapat dihapus; perubahan satu-satunya adalah ACTIVE → CANCELLED.
CREATE FUNCTION claim_guard() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Klaim tidak boleh dihapus; batalkan klaim'; END IF;
  IF NEW."batchId" <> OLD."batchId" OR NEW."amountG" <> OLD."amountG" OR NEW.purpose <> OLD.purpose
     OR NEW."claimantId" <> OLD."claimantId" OR NEW.period <> OLD.period THEN
    RAISE EXCEPTION 'Isi klaim tidak dapat diubah';
  END IF;
  IF OLD.status = 'CANCELLED' AND NEW.status <> 'CANCELLED' THEN
    RAISE EXCEPTION 'Klaim yang dibatalkan tidak dapat diaktifkan lagi';
  END IF;
  RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER claim_guard BEFORE UPDATE OR DELETE ON "Claim"
  FOR EACH ROW EXECUTE FUNCTION claim_guard();
