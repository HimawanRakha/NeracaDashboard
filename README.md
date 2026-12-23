# NERACA

Pasar sampah terpilah untuk ekonomi sirkular. TPS3R dan bank sampah menjual karung material yang sudah dipilah; pengepul dan recycler mencarinya di peta, memasukkan ke keranjang, lalu memesan. Setiap karung ditimbang dua kali: saat dipasang di toko dan saat diambil di kasir. Berat selalu datang dari timbangan pintar (IoT), tidak pernah diketik, dan jenisnya dicek kamera (CV).

Di belakang layar tetap berjalan neraca massa dan paspor material: aturan V1–V7, log audit berantai hash, dan registri klaim yang memastikan tonase terverifikasi hanya diklaim sekali per tujuan pelaporan. Bagian ini ada di menu Admin.

### Tiga peran utama

Halaman login membuka tiga pintu: petugas TPS, calon pembeli, dan pemerintah daerah. Admin sistem tersedia terpisah.

| Peran | Yang dilakukan | Halaman |
| --- | --- | --- |
| Petugas TPS & bank sampah (kasir) | Timbang karung, foto, pilih jenis dan harga, terima pesanan, timbang ulang saat diambil | `/kasir`, `/kasir/pesanan`, `/kasir/stok` |
| Pembeli (pengepul, recycler) | Cari barang di beranda pasar, Belanja, atau peta; masukkan keranjang, pesan, tunjukkan kode ambil di kasir | `/pasar`, `/cari`, `/peta`, `/toko/…`, `/barang/…`, `/keranjang`, `/pesanan` |
| Pemerintah daerah (DLH) | Pantau tonase tercatat, tersalurkan, dan terverifikasi per bulan, jenis material, dan unit; unduh rekap SIPSN; klaim capaian daerah | `/dasbor/daerah`, `/dasbor/neraca`, `/dasbor/klaim`, `/dasbor/paspor` |
| Admin sistem | Ringkasan pasar dengan grafik, dasbor neraca, paspor, klaim EPR, perangkat, pusat uji, pengaturan | `/dasbor`, `/dasbor/pasar` |

Beranda profil (`/`), beranda pasar (`/pasar`), Belanja, peta, halaman toko, dan halaman barang terbuka tanpa masuk. Keranjang dan pesanan perlu akun pembeli.

Beranda `/` adalah profil NERACA untuk calon pembeli: cara kerja timbangan pintar (IoT) dan kamera pengenal jenis (CV), catatan berantai, manfaat untuk tiap pihak, harga hari ini, dan tanya jawab. Angkanya diambil langsung dari basis data. Tombol "Buka pasar" membawa ke `/pasar`, beranda belanja ala toko daring: pencarian, sorotan, jenis material, barang terdekat dan terbaru, toko, harga per kg, dan pintasan ke peta.

### Alur jual beli

1. Kasir menaruh satu karung (3–19,5 kg) di timbangan. Berat stabil muncul sendiri di layar kasir.
2. Foto & aduk: HP kamera di dudukan memotret 5 kali. Setelah tiap foto petugas mengaduk atau membalik material; foto berikutnya diambil saat timbangan stabil lagi (minimal 3 detik). Foto buram atau gelap diulang otomatis. Bila 3 foto pertama sepakat dan yakin, pengambilan berhenti lebih awal; bila 5 foto tidak sepakat, ditambah sampai 7.
3. Periksa: kamera mengusulkan jenis dari gabungan foto (mis. 4 dari 5 foto sepakat). Petugas menekan "Sesuai" atau mengganti jenis/grade dengan alasan cepat. Harga per kg terisi dari jenis dan grade, dan bisa diubah.
4. Simpan: barang tampil di peta dan Belanja dengan tanda Ditimbang, dan Dicek kamera atau Dipilih operator.
5. Pembeli memesan dari keranjang; satu pesanan per toko. Barang langsung terkunci.
6. TPS menerima pesanan dan pembeli mendapat kode ambil 6 angka.
7. Di kasir, operator mengetik kode ambil lalu menimbang ulang tiap karung. Selisih terhadap berat di toko diberi tanda Sesuai atau Berbeda sesuai toleransi jenisnya. Harga akhir mengikuti berat ini.
8. Pembeli membayar di tempat; kasir menekan Selesai dan bisa mencetak struk. Timbang ulang ini dicatat sebagai serah terima di paspor material.

Dibangun untuk pembuktian TKT 3–4 bersama ROBRIES sebagai pemilik masalah. Antarmuka berbahasa Indonesia; waktu disimpan UTC dan ditampilkan dalam WIB.

## Isi repositori

| Bagian | Lokasi |
| --- | --- |
| Beranda profil dan komponennya (demo timbangan dan kamera) | `app/(beranda)`, `components/landing/` |
| Pasar untuk pembeli: beranda pasar, Belanja, peta OSM, toko, barang, keranjang, pesanan | `app/(pasar)` |
| Layar kasir operator: timbang barang, pesanan masuk, meja ambil, stok | `app/(kasir)/kasir` |
| Logika pasar: pasang barang, keranjang, pesan, terima, timbang ulang, selesai; angka ringkasan pasar (`stats.ts`) | `lib/market/` |
| Grafik dasbor (Recharts dan batang HTML, masing-masing dengan tampilan tabel) | `components/charts/` |
| Foto contoh barang dan toko (Unsplash, kredit di `public/foto/SUMBER.md`) | `public/foto/` |
| Cetak label QR (alur operator lama dialihkan ke kasir) | `app/(operator)/operator/label` |
| Dasbor Admin: Ringkasan, Pasar, Antrean tinjauan, Paspor, Neraca unit, Registri klaim, Pencocokan, Perangkat, Pusat uji, Pengaturan | `app/(dasbor)/dasbor` |
| API `/api/v1`, termasuk kontrak stasiun `POST /api/v1/devices/readings` | `app/api/v1` |
| Logika bisnis yang dapat diuji tanpa antarmuka: aturan V1–V7, registri klaim, pencocokan, paspor, log audit berantai hash, inferensi CV, pHash | `lib/` |
| Skema, migrasi (trigger append-only dan penjaga pembacaan/klaim), seed | `prisma/` |
| Simulator timbangan dan CLI skenario uji | `tools/` |
| Notebook pelatihan model jenis material (Google Colab) | `notebooks/train_cv.ipynb` |
| Model ONNX hasil pelatihan | `models/` |
| Kontrak dan sketsa acuan firmware ESP32 + HX711 | `firmware/` |
| Tes Vitest (unit + basis data, termasuk siklus pasar) dan Playwright (kasir dan pasar) | `tests/` |

## Menjalankan di laptop

Butuh Node.js 22 dan Docker Desktop.

```powershell
Copy-Item .env.example .env
```

```powershell
npm ci
```

```powershell
npm run db:up
```

```powershell
npm run db:migrate
```

```powershell
npm run db:seed
```

```powershell
npm run dev
```

Buka http://localhost:3000. PostgreSQL dari Docker dipetakan ke port **5433**, sehingga tidak berebut dengan PostgreSQL lokal yang biasanya memakai 5432. Ubah lewat `DB_HOST_PORT` bila perlu, dan sesuaikan `DATABASE_URL`.

Seed bersifat aditif dan aman dijalankan ulang. Isinya 11 toko (TPS3R dan bank sampah) di Sidoarjo beserta timbangannya, unit uji, enam kategori material dengan harga acuan, akun per peran, versi aturan awal, nasabah pseudonim, riwayat transaksi contoh, 47 barang dijual dengan foto asli, lima pesanan contoh (selesai, siap diambil, menunggu, dibatalkan), dan riwayat pasar 8 minggu ke belakang (sekitar 50 pesanan dari lima pembeli, dengan harga yang bergerak pelan dan selisih timbang ulang) untuk mengisi grafik di `/dasbor/pasar`. Semua nama pembeli tambahan dan angkanya fiktif. Kunci API stasiun ditulis ke `tools/.station-keys.json`; berkas ini tidak dikomit.

Nama toko, alamat, dan koordinat pada data contoh bersifat rekaan atau perkiraan. Skor kamera pada barang contoh adalah ilustrasi (versi model `contoh-seed`), bukan hasil model.

### Akun contoh

Kata sandi semua akun sama dengan `SEED_PASSWORD` di `.env` (hanya untuk lab).

Halaman login juga punya **Masuk cepat**: satu klik untuk kasir TPS3R, kasir bank sampah, pembeli pengepul, pembeli recycler, DLH kabupaten, atau admin, tanpa mengetik kata sandi. Bagian ini aktif otomatis saat `npm run dev` dan mati di produksi. Atur lewat `QUICK_LOGIN=true` atau `false`. Jalur ini hanya dapat memasuki akun contoh di `lib/quick-login.ts`, dan kata sandi tidak pernah dikirim ke peramban.

| Email | Peran | Halaman awal |
| --- | --- | --- |
| `admin@neraca.lab` | Admin sistem | Ringkasan, semua halaman |
| `peninjau@neraca.lab` | Peninjau | Antrean tinjauan |
| `dlh@neraca.lab` | Pemerintah daerah (DLH) | Capaian daerah |
| `produsen@neraca.lab` | Pengklaim | Registri klaim |
| `penguji@neraca.lab` | Penguji | Pusat uji |
| `bs1@neraca.lab`, `bs2@neraca.lab`, `tps@neraca.lab`, `op-<kode toko>@neraca.lab` | Operator TPS (kasir) | Kasir |
| `pengepul@neraca.lab` | Pembeli, Pengepul Sinar Jaya | Beranda pasar, diurutkan dari yang terdekat |
| `recycler@neraca.lab` | Pembeli, ROBRIES Gedangan | Beranda pasar, diurutkan dari yang terdekat |
| `pembeli-pg-sda-02@`, `pembeli-rc-mjk@`, `pembeli-rc-psr@neraca.lab` | Pembeli fiktif untuk riwayat pasar | Beranda pasar |
| `uji-operator@neraca.lab` | Operator unit uji | Dipakai tes Playwright |

### Timbangan tanpa alat

Simulator memanggil endpoint yang sama dengan ESP32. Untuk mencoba layar kasir, kirim satu bacaan stabil dari timbangan toko yang sedang dipakai (BS-01 milik Bank Sampah Sekar Melati, akun `bs1@`):

```powershell
npm run sim -- --station BS-01 --scenario weigh --weight 9420
```

Atau kirim bacaan baru terus-menerus tiap 8 detik:

```powershell
npm run sim -- --station BS-01 --scenario live
```

Untuk alur foto & aduk, kirim satu karung yang "stabil lagi" tiap 5 detik (meniru firmware setelah material diaduk):

```powershell
npm run sim -- --station TPS-01 --scenario aduk --weight 7350
```

Stasiun lain: `BS-02` … `BS-06`, `TPS-01` … `TPS-05`. Stasiun simulator untuk data uji: `SIM-BS1` … `SIM-RC2`. Skenario lain (`offline`, `duplicate`, `out-of-range`, `stable`, `accuracy`, `manual`) tercantum di kepala `tools/simulator.ts`.

## Menjalankan dengan Docker

```powershell
docker compose up -d --build
```

Layanan `web` menjalankan `prisma migrate deploy` lalu server Next.js standalone di port 3000. Foto disimpan di volume `photo-data`, dan folder `models/` dipasang hanya-baca. Seed, simulator, dan skenario uji berjalan dari image `tools`:

```powershell
docker compose --profile tools run --rm tools npm run db:seed
```

```powershell
docker compose --profile tools run --rm tools npm run scenario -- all
```

Untuk produksi, isi `AUTH_SECRET` dan `POSTGRES_PASSWORD` lewat `.env` di samping `docker-compose.yml`.

## Aturan verifikasi

Setiap aturan menghasilkan satu `CheckResult` yang mencatat versi aturan. Status batch mengikuti hasil terburuknya. Parameter diatur di **Pengaturan** dan setiap perubahan membuat versi baru.

| Kode | Aturan | Bila terlanggar | Kode |
| --- | --- | --- | --- |
| V1 | \|kirim − terima\| ÷ kirim > toleransi susut kategori | Perlu Dicek | `lib/rules/v1.ts` |
| V2 | Keluar > masuk + stok awal + toleransi, per unit, kategori, bulan WIB | Perlu Dicek | `lib/rules/v2.ts` |
| V3 | Jarak pHash foto ≤ ambang (awal 6) terhadap foto batch lain | Perlu Dicek | `lib/rules/v3.ts`, `lib/phash.ts` |
| V4 | Lot memuat QR tak dikenal, batch dari unit lain atau belum diterima, batch yang sudah masuk lot, beda jenis, atau berstatus Ditolak | Ditolak | `lib/rules/v4.ts` |
| V5 | Berat ≤ 0, bukan gram bulat, atau di atas kapasitas stasiun | Ditolak di API | `lib/rules/v5.ts` |
| V6 | Satu pembacaan dipakai dua transaksi | Ditolak (atomik + trigger) | `lib/readings.ts`, migrasi `rules_sql` |
| V7 | Waktu terima lebih awal dari waktu kirim | Perlu Dicek | `lib/rules/v7.ts` |

Status Perlu Dicek masuk **Antrean tinjauan**. Peninjau menerima atau menolak dengan catatan minimal 10 karakter. Berat asli tidak pernah diubah.

Beberapa jaminan ditegakkan basis data, bukan hanya aplikasi: `AuditLog` dan `TestRecord` hanya boleh ditambah, berat pembacaan tidak dapat diubah, dan klaim tidak dapat dihapus (hanya dibatalkan). Log audit berantai SHA-256 dan dapat diperiksa di **Pengaturan → Periksa rantai hash sekarang**.

## Tes

```powershell
npm test
```

Vitest menjalankan tes unit (V1/V5/V7, pembagian klaim lot, pHash, periode WIB, rantai hash, metrik CV) dan tes basis data: rantai audit utuh, trigger append-only, V6, registri klaim 409, siklus pasar (pasang, pesan, barang terkunci, terima, timbang ulang sekali pakai, selesai, batal, tarik), dan kecocokan angka antargrafik di ringkasan pasar. Tes basis data memakai `DATABASE_URL` dari `.env` dan berjalan di dalam transaksi yang selalu di-rollback, sehingga tidak meninggalkan data. Tes ringkasan pasar hanya membaca.

```powershell
$env:PW_CHANNEL="msedge"; npm run test:e2e
```

Playwright menguji layar kasir di tampilan ponsel di unit uji `BS-UJI-01`: bacaan dari stasiun simulator, tidak ada kolom isian berat, foto, pilih jenis, barang masuk stok. Juga: tamu bisa membuka beranda, beranda pasar, peta, dan Belanja tetapi keranjang perlu masuk. Barang dari unit uji tidak tampil di pasar. Tes ini memakai server yang sedang berjalan atau menyalakan `npm run dev`. `PW_CHANNEL=msedge` memakai Edge bawaan Windows; tanpa itu, pasang Chromium Playwright dengan `npx playwright install chromium`.

## Pusat uji dan tabel Lampiran

Skenario otomatis berjalan di unit dan stasiun bertanda uji. Setiap data yang dibuatnya membawa `testRunId`, sehingga tidak tercampur dengan data pilot.

```powershell
npm run scenario -- all
```

| Jenis uji | Cara | Tabel |
| --- | --- | --- |
| SCALE_ACCURACY | Manual di Pusat uji, beban acuan | L1.1 |
| SCALE_STABILITY | Manual, rekam otomatis tiap menit | L1.2 |
| OFFLINE_QUEUE | Otomatis | L1.2 |
| ANOMALY_DETECTION, DOUBLE_CLAIM | Otomatis | L1.3 |
| CV_EVAL | Unggah foto uji berlabel (`LABEL__nama.jpg`) | L1.4 |
| MATCHING | Otomatis | L1.5 |
| CHAIN_TRACE, RECORDING_TIME, INTEGRATION | Otomatis / manual | Subbab 3.1 |

Hasil tersimpan sebagai `TestRun` + `TestRecord` dan dapat diekspor CSV dari halaman uji. CLI juga menulis CSV ke `out/`.

## Model computer vision

1. Jalankan `notebooks/train_cv.ipynb` di Google Colab (GPU T4). Foto diambil dari Google Drive per kelas dan per sesi, lalu dibagi 70/15/15 per sesi.
2. Salin `cv-v1.onnx` dan `labels.json` ke `models/`, lalu jalankan ulang server.
3. Unggah isi `uji_cv.zip` ke uji CV_EVAL untuk tabel L1.4.

### HP sebagai kamera timbangan

Di layar kasir ada QR menuju `/kamera?station=…`. Pindai dengan HP petugas, masuk dengan akun operator yang sama, lalu tekan "Kamera siap". HP menanyakan server tiap detik dan memotret sendiri saat timbangan stabil. Kamera langsung di peramban HP hanya jalan lewat https, jadi untuk uji di jaringan lokal jalankan:

```powershell
npm run dev:https
```

lalu buka kasir lewat `https://<IP-laptop>:3000/kasir` (bukan localhost) supaya QR-nya bisa dibuka HP. Tanpa https, HP tetap bisa memotret lewat tombol, dan kasir bisa mengunggah foto dari perangkatnya sendiri.

Setiap sesi menyimpan semua foto beserta keputusan akhir petugas. Unduh sebagai data latih (admin/penguji): `GET /api/v1/capture-sessions/export` (CSV: path foto, jenis, grade, tebakan kamera, dikoreksi atau tidak, alasan). Label model boleh berbentuk `PET_BENING` atau `PET_BENING:B`; bila model sudah menilai grade, usulan grade ikut muncul.

Tanpa model, aplikasi tetap berjalan: kasir memilih jenis sendiri, barang bertanda "Dipilih operator", dan pHash (V3) tetap dihitung sehingga foto kembar tetap diperingatkan. Rincian ada di `models/README.md`.

## Tampilan

Tema "hijau daur ulang": huruf Rubik, teks dan panel gelap hijau hutan `#0c342c`, aksi utama hijau daun `#076653`, aksen lumut `#e3ef26`, latar sage muda, kartu bersudut bulat, dan tombol pil. Token warna ada di `app/globals.css`. Ciri khas pasar adalah penanda peta berbentuk pil hijau tua berisi kg siap jual, dengan strip warna campuran material di bawah angkanya. Warna material dipakai sama di peta, kartu barang, dan kasir, dan selalu disertai nama. Layar kasir meniru mesin kasir: angka timbangan besar di panel gelap, tombol jenis besar, dan struk di sisi kanan. Peta memakai ubin OpenStreetMap. Status selalu tampil sebagai ikon + teks, tidak pernah hanya warna.

## Keputusan terbuka

Nilai di bawah ini diterapkan sementara dan dapat diubah tanpa mengubah kode.

| Keputusan | Yang diterapkan sekarang |
| --- | --- |
| Toleransi susut awal per kategori | PET dan HDPE 3%, kardus/kertas 5%, logam 2%, lainnya 5% (Pengaturan → Kategori dan toleransi susut) |
| Capaian daerah vs klaim produsen | Satu klaim per tujuan pelaporan; tonase yang sama boleh diklaim sekali untuk EPR produsen dan sekali untuk capaian daerah |
| Format rekap DLH dan padanan SIPSN | Kolom `sipsnCode` per kategori; ekspor CSV/JSON per unit di Neraca unit |
| Kelas CV final | Enam kode `MaterialCategory`; urutan label dibaca dari `labels.json` |
| Pemilik data dan lokasi server | Belum ditentukan; image Docker siap dijalankan di server mana pun |
