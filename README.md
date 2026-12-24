# CycleSale

![Ilustrasi 3D bank sampah: meja timbang, tumpukan botol dan kardus, dan truk pengangkut](public/gambar/hero.webp)

Bank sampah dan TPS3R menjual sampah yang sudah dipilah, pengepul dan recycler membelinya. CycleSale mencatat stoknya per jenis, bukan per karung. Setiap kiriman membawa satu resi QR yang bisa dilacak sampai ke setoran pertamanya, dan pemerintah daerah melihat aliran materialnya di satu dasbor.

Dibuat untuk Sustainable Industry Hack 2026, Track 3 Digital Circular Economy.

## Siapa memakai apa

| Peran | Yang dikerjakan | Halaman |
| --- | --- | --- |
| Pemasok (bank sampah, TPS3R) | Catat setoran, cek mutu dari foto, atur harga, kirim barang | `/kelola` |
| Pengepul | Cari dan pesan stok, terima barang, jual lagi dengan asal yang tetap terbaca | `/beli`, `/beli/jual-lagi` |
| Recycler | Cari dan pesan stok, terima barang, unduh bukti asal | `/beli` |
| Pemerintah daerah | Pantau aliran, stok, dan selisih, lalu unduh laporan dan format SIPSN | `/daerah` |
| Admin | Verifikasi lembaga, kelola timbangan dan aturan, jalankan pengujian, periksa jejak | `/admin` |
| Siapa saja, tanpa akun | Lihat pasar, hitung rekomendasi pemasok, lacak resi, unduh data terbuka | `/pasar`, `/rekomendasi`, `/lacak`, `/data-daerah` |

## Luaran lomba

| Luaran | Di mana |
| --- | --- |
| Dashboard | `/daerah`: aliran per jenis, pemasok dan stok, selisih, asal berat, mutu |
| Dataset | `/data-daerah` tanpa akun, dan tujuh berkas CSV di `/daerah/laporan`, termasuk format SIPSN. Tidak ada data pribadi nasabah. |
| Sistem pengujian | `/admin/uji`: neraca stok, selisih resi, rekomendasi, kalibrasi timbangan, akurasi AI |
| Rencana integrasi | Tabel [Integrasi](#integrasi) di bawah |

## Alur satu kiriman

1. **Setoran.** Petugas menaruh barang di timbangan. Beratnya muncul sendiri di layar, lalu stok jenis itu bertambah.
2. **Mutu.** Saat stok siap dijual, petugas memotret sampel di baki. AI menghitung yang bersih, agak kotor, kotor, dan salah jenis. Petugas bisa mengoreksi. Kadar air kardus dibaca dari sensor.
3. **Pasar.** Pembeli memilih sendiri, atau memasukkan kebutuhannya dan mendapat gabungan pemasok dengan total biaya terendah: harga barang, ongkos angkut, dan biaya layanan.
4. **Pesanan.** Setelah pemasok setuju, stoknya ditahan dan resi QR terbit.
5. **Kirim dan terima.** Kedua pihak menimbang. Penerima belum melihat berat pengirim sebelum memasukkan beratnya sendiri. Yang dibayar adalah berat yang diterima.
6. **Jual lagi.** Resi baru dari pengepul otomatis menunjuk resi pembeliannya, jadi asal barang tetap terbaca sampai ke pabrik.

## Menjalankan di laptop

Butuh Node.js 22 dan Docker Desktop.

```powershell
npm install
```

```powershell
Copy-Item .env.example .env
```

Buka `.env`, lalu ganti `AUTH_SECRET` dan `SEED_PASSWORD`. Isi `GEMINI_API_KEY` bila punya, dan `CONTACT_EMAIL` supaya kontak tim tampil di kaki halaman.

```powershell
npm run db:up
```

```powershell
npm run db:migrate
```

```powershell
npm run db:seed
```

Penilai foto tanpa internet (tidak wajib, 89 MB):

```powershell
npm run model:unduh
```

```powershell
npm run dev
```

Buka http://localhost:3000/masuk lalu pilih salah satu peran. Saat `npm run dev`, akun contoh bisa dimasuki satu klik. Kata sandinya ada di `SEED_PASSWORD`.

**Untuk demo dan penjurian, pakai versi produksi.** Halamannya jauh lebih cepat, dan perbaikan untuk sinyal lemah hanya ada di versi ini.

```powershell
npm run build
```

```powershell
$env:QUICK_LOGIN = "true"; npm start
```

Untuk mulai dari kosong (hanya jenis material, aturan, dan akun admin):

```powershell
npm run db:seed -- --kosong
```

> **Semua lembaga, nasabah, dan transaksi bawaan adalah data contoh** yang dibuat oleh `prisma/seed.ts`. Namanya karangan, dan layarnya diberi tanda "Data contoh".

## Urutan demo 5 menit

Pakai satu laptop dan satu HP di Wi-Fi yang sama. Siapkan simulator di terminal terpisah dengan `npm run sim -- --ketik`.

| Menit | Masuk sebagai | Yang ditunjukkan |
| --- | --- | --- |
| 0 | Tanpa akun | Beranda, lalu **Rekomendasi**: ubah jumlah kilo dan lihat rutenya berubah |
| 1 | Bank sampah | **Meja setoran**: ketik berat di simulator, angkanya muncul sendiri, simpan, buka struknya |
| 2 | Bank sampah | **Stok → satu jenis → Foto sampel**: pindai QR dengan HP, potret, lihat penilaian AI |
| 3 | Pengepul, lalu bank sampah | Pesan stok itu, setujui, timbang dan kirim, cetak resinya |
| 4 | Pengepul | **Terima barang**: pindai resi dengan HP, timbang tanpa melihat berat kirim, lalu buka jejaknya |
| 5 | Pemerintah daerah | **Ringkasan**, **Selisih**, lalu unduh berkas SIPSN di **Laporan** |

Setelah latihan, kembalikan data contohnya dengan `npm run db:seed`.

## Timbangan

Belum punya alatnya? Simulator mengirim data ke alamat yang sama dengan ESP32.

```powershell
npm run sim -- --berat 12.45
```

```powershell
npm run sim -- --air 11.2
```

Pilihan lain (`--stasiun`, `--ketik`, `--uji putus`, `--uji ganda`, `--uji batas`) dijelaskan di awal [tools/simulator.ts](tools/simulator.ts). Kontrak pengiriman data dan sketsa ESP32 ada di [firmware/README.md](firmware/README.md).

## Integrasi

| Arah | Sistem | Cara | Keadaan |
| --- | --- | --- | --- |
| Masuk | Aplikasi bank sampah yang sudah dipakai | Impor Excel, CSV, atau tempelan di `/kelola/setoran/impor` | Jalan |
| Masuk | Timbangan dan sensor kadar air | `POST /api/v1/devices/readings` | Jalan dengan simulator |
| Keluar | SIPSN | Berkas isian per fasilitas di `/daerah/laporan` | Jalan. Susunan kolomnya perlu dicocokkan dengan formulir DLH. |
| Keluar | Publik dan peneliti | `GET /api/v1/data-terbuka` | Jalan |
| Keluar | Sistem DLH kabupaten atau kota | Sambungan langsung antar server | Rencana, menunggu kesepakatan data dengan DLH |

Impor membaca tiga hal saja: tanggal, jenis, dan berat. Berkasnya dibuka di peramban, jadi nama nasabah tidak ikut dikirim. Berkas yang sama boleh dimasukkan berulang kali tanpa menggandakan stok, dan yang keliru bisa dibatalkan dalam 7 hari. Beratnya ditandai "diketik".

## Penilaian mutu dari foto

Urutannya otomatis:

1. **Gemini**, bila `GEMINI_API_KEY` terisi dan ada internet. Menghitung barang satu per satu, termasuk warna dan merek.
2. **CLIP** di server sendiri, bila tidak tersambung. Hasilnya ditandai "perkiraan kasar", tanpa merek. Lihat [models/README.md](models/README.md).
3. **Petugas**, bila keduanya tidak ada. Hitungannya diisi di layar yang sama.

Foto tersimpan bersama hasilnya. Jawaban asli AI tidak ditimpa saat petugas mengoreksi, supaya akurasinya bisa diukur.

## Kenapa angkanya bisa dipercaya

| Pengaman | Cara kerjanya |
| --- | --- |
| Neraca stok | Setiap perubahan stok ditulis di buku besar. Stok tidak bisa minus, dan basis data sendiri menolaknya. |
| Resi dua pihak | Pengirim dan penerima sama-sama menimbang. Selisih di atas batas jenisnya langsung ditandai. |
| Resi berantai | Barang yang dijual lagi tetap terhubung ke resi dan setoran asalnya. |
| Label sumber berat | Setiap angka tertulis "timbangan terhubung" atau "diketik". |
| Satu angka, satu catatan | Angka dari timbangan hanya bisa dipakai sekali dan tidak bisa diubah. |
| Opname dengan alasan | Koreksi stok wajib beralasan. Koreksi besar masuk daftar peringatan. |
| Jejak | Setiap perubahan ditulis berantai. Satu baris yang diubah diam-diam langsung ketahuan. |

Nama dan nomor HP nasabah hanya terlihat oleh bank sampahnya. Data itu tidak pernah ikut di halaman lacak, data terbuka, atau berkas laporan.

## Tes

```powershell
npm test
```

Menjalankan tes logika dan tes basis data. Basis datanya terpisah (berakhiran `_test`) dan dibuat otomatis, jadi data contoh tidak tersentuh.

```powershell
$env:PW_CHANNEL = "msedge"; npm run test:e2e
```

Membuka semua halaman utama di peramban, ukuran HP dan laptop. Aplikasi yang sedang berjalan langsung dipakai; bila belum ada, versi dev dinyalakan sendiri. Nyalakan versi produksi lebih dulu supaya tes sinyal lemah ikut dijalankan.

Pengujian untuk juri dan DLH ada di **Admin → Pusat uji**: neraca stok, selisih resi, rekomendasi, kalibrasi timbangan, dan akurasi AI. Hasilnya bisa diunduh sebagai CSV.

### Yang sudah dan belum diukur

| Hal | Keadaan |
| --- | --- |
| Neraca stok, resi, rekomendasi, jejak | Lolos di data contoh dan di tes otomatis |
| Rekomendasi dibanding mendatangi pemasok terdekat | Lebih hemat di data contoh. Angka lapangan menunggu harga dan ongkos asli. |
| Akurasi AI | Baru dicoba pada gambar buatan. **Belum diukur pada foto lapangan.** Alat ukurnya sudah ada di Pusat uji. |
| Timbangan dan sensor kadar air | Jalur datanya diuji dengan simulator. Sketsa ESP32 belum dicoba di alat. |
| Batas selisih, tarif angkut, biaya layanan | Nilai awal rancangan. Diatur di **Admin → Aturan** setelah disepakati bersama DLH. |

## Menjalankan dengan Docker

```powershell
docker compose up -d --build
```

```powershell
docker compose --profile tools run --rm tools npm run db:seed
```

Masuk satu klik mati di mode ini. Isi `QUICK_LOGIN=true` di `.env` bila dibutuhkan untuk demo. Kamera langsung untuk memindai QR hanya jalan di `localhost` atau HTTPS. Di alamat lain, QR-nya difoto atau kodenya diketik.

## Deploy gratis: Vercel dan Neon

Aplikasi di Vercel, basis data di Neon, foto sampel di Vercel Blob. Docker tidak dipakai di sini; Docker hanya untuk basis data di laptop.

Bedanya dengan versi Docker:

- Penilaian foto memakai Gemini, lalu petugas. Model lokal (CLIP) tidak ikut karena terlalu besar untuk satu fungsi Vercel.
- Foto disimpan di Vercel Blob, karena disk Vercel tidak permanen.
- Paket Hobby Vercel hanya untuk pemakaian non-komersial. Cukup untuk demo dan lomba.
- Basis data Neon gratis tidur saat sepi, jadi permintaan pertama sesudahnya sekitar satu detik lebih lambat.

**1. Basis data.** Buat proyek di [Neon](https://neon.tech) dengan region **Singapore**. Salin dua alamat dari tombol Connect: alamat langsung (tanpa `-pooler`) untuk migrasi, dan alamat pooled (dengan `-pooler`) untuk Vercel.

**2. Tabel dan akun contoh.** Jalankan dari laptop dengan alamat langsung. Kata sandi akun contoh mengikuti `SEED_PASSWORD` di `.env` laptop.

```powershell
$env:DATABASE_URL = "alamat-langsung-dari-neon"; npm run db:migrate; npm run db:seed; Remove-Item Env:DATABASE_URL
```

**3. Proyek Vercel.** Masuk [Vercel](https://vercel.com) dengan akun GitHub, lalu **Add New → Project** dan pilih repositori ini. Pengaturan build sudah ada di `vercel.json`.

**4. Penyimpanan foto.** Di proyek Vercel, buka **Storage → Create → Blob**, pilih **Private**, lalu sambungkan ke proyek. `BLOB_READ_WRITE_TOKEN` terisi sendiri.

**5. Variabel lingkungan.** Isi di **Settings → Environment Variables**:

| Nama | Isi |
| --- | --- |
| `DATABASE_URL` | Alamat pooled dari Neon, ditambah `&pgbouncer=true` di ujungnya |
| `AUTH_SECRET` | Teks acak baru (`openssl rand -base64 32`), jangan sama dengan laptop |
| `AUTH_TRUST_HOST` | `true` |
| `AUTH_URL` | Alamat situsnya, misalnya `https://cyclesale.vercel.app`. Isi setelah deploy pertama, lalu deploy ulang. |
| `QUICK_LOGIN` | `true` selama masih demo, supaya akun contoh bisa dimasuki satu klik seperti di laptop |
| `GEMINI_API_KEY` | Kunci dari Google AI Studio. Kosong berarti petugas menghitung sendiri. |
| `MAX_PHOTO_MB` | `4`. Vercel menolak unggahan di atas 4,5 MB. Foto dari aplikasi sudah dikecilkan di HP, jadi biasanya jauh di bawah itu. |
| `CONTACT_EMAIL` | Boleh kosong |

**6. Deploy.** Tekan **Deploy**. Setiap push ke `main` akan dideploy ulang otomatis. HTTPS sudah aktif, jadi kamera HP bisa langsung memindai QR dan memotret sampel.

Bila skema basis data berubah, ulangi langkah 2 dengan `npm run db:migrate` saja. `npm run db:seed` menghapus semua data dan mengisinya lagi dengan data contoh.

## Isi repositori

| Folder | Isi |
| --- | --- |
| `app/(situs)` | Halaman publik: beranda, pasar, rekomendasi, lacak, data daerah |
| `app/(aplikasi)` | Halaman setelah masuk, dibagi per peran |
| `app/api/v1` | API, termasuk `POST /api/v1/devices/readings` untuk timbangan |
| `components` | Komponen tampilan |
| `lib` | Aturan bisnis: stok, pesanan, resi, rekomendasi, mutu, ekspor, jejak |
| `prisma` | Skema, migrasi berisi pengaman basis data, dan data contoh |
| `tools` | Simulator timbangan, pengunduh model, pembuat gambar 3D (`tools/visual`), dan perbaikan React untuk versi produksi (`perbaiki-hidrasi.cjs`) |
| `firmware` | Kontrak dan sketsa ESP32 |
| `tests` | Tes logika, basis data, dan halaman |

## Sumber pihak lain

- Peta jalan: © kontributor [OpenStreetMap](https://www.openstreetmap.org/copyright)
- Model lokal: [CLIP ViT-B/32](https://github.com/openai/CLIP) dari OpenAI, lisensi MIT, versi ONNX dari [Xenova](https://huggingface.co/Xenova/clip-vit-base-patch32)
- Huruf: [Plus Jakarta Sans](https://github.com/tokotype/PlusJakartaSans), lisensi OFL
- Ikon: [Lucide](https://lucide.dev), lisensi ISC
- `tools/perbaiki-hidrasi.cjs` menyalin satu perbaikan dari [React 19.3](https://github.com/facebook/react), lisensi MIT, yang belum ada di Next.js 15.5
- Pustaka utama: Next.js, React, Prisma, Tailwind CSS, Leaflet, ZXing, sharp, ONNX Runtime

Semua gambar 3D dibuat sendiri dengan kode di `tools/visual`.
