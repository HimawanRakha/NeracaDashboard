-- CycleSale — aturan data yang tidak dapat ditulis di Prisma.

-- Neraca stok: tidak pernah negatif, dan yang dipesan tidak melebihi yang ada.
ALTER TABLE "Stock" ADD CONSTRAINT stock_tidak_negatif CHECK ("stockG" >= 0);
ALTER TABLE "Stock" ADD CONSTRAINT stock_dipesan_wajar CHECK ("reservedG" >= 0 AND "reservedG" <= "stockG");
ALTER TABLE "StockMove" ADD CONSTRAINT move_saldo_tidak_negatif CHECK ("balanceG" >= 0);
ALTER TABLE "StockLot" ADD CONSTRAINT lot_sisa_wajar CHECK ("remainingG" >= 0 AND "remainingG" <= "initialG");
ALTER TABLE "LotUse" ADD CONSTRAINT lotuse_positif CHECK (grams > 0);

-- Berat dan uang
ALTER TABLE "DepositLine" ADD CONSTRAINT setoran_positif CHECK ("weightG" > 0 AND "priceRp" >= 0 AND "valueRp" >= 0);
ALTER TABLE "OrderItem" ADD CONSTRAINT pesanan_positif CHECK ("weightG" > 0 AND "priceRp" >= 0 AND "reservedG" >= 0);
ALTER TABLE "CartItem" ADD CONSTRAINT keranjang_positif CHECK ("weightG" > 0);
ALTER TABLE "Customer" ADD CONSTRAINT tabungan_tidak_negatif CHECK ("savingsRp" >= 0);
ALTER TABLE "SavingsMove" ADD CONSTRAINT tabungan_saldo_tidak_negatif CHECK ("balanceRp" >= 0);
ALTER TABLE "Reading" ADD CONSTRAINT pembacaan_positif CHECK (value > 0);

-- Hanya satu aturan aktif
CREATE UNIQUE INDEX ruleconfig_satu_aktif ON "RuleConfig" (active) WHERE active;

-- Buku besar, jejak audit, dan catatan uji hanya bisa ditambah.
CREATE FUNCTION hanya_tambah() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION '% hanya boleh ditambah', TG_TABLE_NAME; END; $$ LANGUAGE plpgsql;
CREATE TRIGGER kunci_audit BEFORE UPDATE OR DELETE ON "AuditLog" FOR EACH ROW EXECUTE FUNCTION hanya_tambah();
CREATE TRIGGER kunci_mutasi_stok BEFORE UPDATE OR DELETE ON "StockMove" FOR EACH ROW EXECUTE FUNCTION hanya_tambah();
CREATE TRIGGER kunci_mutasi_tabungan BEFORE UPDATE OR DELETE ON "SavingsMove" FOR EACH ROW EXECUTE FUNCTION hanya_tambah();
CREATE TRIGGER kunci_catatan_uji BEFORE UPDATE OR DELETE ON "TestRecord" FOR EACH ROW EXECUTE FUNCTION hanya_tambah();
CREATE TRIGGER kunci_pemakaian_lot BEFORE UPDATE OR DELETE ON "LotUse" FOR EACH ROW EXECUTE FUNCTION hanya_tambah();

-- Uji yang sudah selesai tidak dapat diubah.
CREATE FUNCTION kunci_uji() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Hasil uji tidak boleh dihapus'; END IF;
  IF OLD.state <> 'BERJALAN' THEN RAISE EXCEPTION 'Uji % sudah selesai', OLD.code; END IF;
  RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER kunci_uji BEFORE UPDATE OR DELETE ON "TestRun" FOR EACH ROW EXECUTE FUNCTION kunci_uji();

-- Pembacaan perangkat tidak dapat diubah; hanya penanda "dipakai" yang boleh diisi, sekali saja.
CREATE FUNCTION kunci_pembacaan() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Pembacaan perangkat tidak boleh dihapus'; END IF;
  IF NEW."stationId" <> OLD."stationId" OR NEW.seq <> OLD.seq OR NEW.value <> OLD.value OR NEW.kind <> OLD.kind
     OR NEW."measuredAt" IS DISTINCT FROM OLD."measuredAt" OR NEW."receivedAt" <> OLD."receivedAt" OR NEW.stable <> OLD.stable THEN
    RAISE EXCEPTION 'Pembacaan perangkat tidak dapat diubah';
  END IF;
  IF OLD."usedBy" IS NOT NULL AND NEW."usedBy" IS DISTINCT FROM OLD."usedBy" THEN
    RAISE EXCEPTION 'Pembacaan sudah dipakai untuk catatan lain';
  END IF;
  RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER kunci_pembacaan BEFORE UPDATE OR DELETE ON "Reading" FOR EACH ROW EXECUTE FUNCTION kunci_pembacaan();

-- Setoran tidak dihapus; pembatalan ditulis sebagai penanda dengan alasan.
CREATE FUNCTION kunci_setoran() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Setoran tidak boleh dihapus; batalkan dengan alasan'; END IF;
  IF NEW."unitId" <> OLD."unitId" OR NEW."totalG" <> OLD."totalG" OR NEW."totalRp" <> OLD."totalRp" OR NEW.at <> OLD.at
     OR NEW.source <> OLD.source OR NEW."customerId" IS DISTINCT FROM OLD."customerId" THEN
    RAISE EXCEPTION 'Isi setoran tidak dapat diubah';
  END IF;
  IF OLD."voidedAt" IS NOT NULL THEN RAISE EXCEPTION 'Setoran % sudah dibatalkan', OLD.code; END IF;
  RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER kunci_setoran BEFORE UPDATE OR DELETE ON "Deposit" FOR EACH ROW EXECUTE FUNCTION kunci_setoran();
CREATE FUNCTION kunci_baris_setoran() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'Baris setoran tidak dapat diubah'; END; $$ LANGUAGE plpgsql;
CREATE TRIGGER kunci_baris_setoran BEFORE UPDATE OR DELETE ON "DepositLine" FOR EACH ROW EXECUTE FUNCTION kunci_baris_setoran();

-- Resi dua pihak: berat kirim dan berat terima masing-masing hanya diisi satu kali.
CREATE FUNCTION kunci_resi_item() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Isi resi tidak boleh dihapus'; END IF;
  IF (OLD."sentG" IS NOT NULL AND NEW."sentG" IS DISTINCT FROM OLD."sentG")
     OR (OLD."receivedG" IS NOT NULL AND NEW."receivedG" IS DISTINCT FROM OLD."receivedG")
     OR (NEW."receivedG" IS NOT NULL AND NEW."sentG" IS NULL) THEN
    RAISE EXCEPTION 'Berat pada resi tidak dapat diubah setelah dicatat';
  END IF;
  RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER kunci_resi_item BEFORE UPDATE OR DELETE ON "ShipmentItem" FOR EACH ROW EXECUTE FUNCTION kunci_resi_item();
