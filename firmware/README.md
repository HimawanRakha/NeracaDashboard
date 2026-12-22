# Firmware stasiun timbang

Folder ini milik tim alat. Isinya kode ESP32 + HX711 yang mengirim pembacaan berat ke NERACA. Satu-satunya titik temu dengan perangkat lunak adalah kontrak di bawah. Selama kontrak dipatuhi, alat asli dan simulator (`npm run sim`) dapat saling menggantikan.

`neraca_station/neraca_station.ino` adalah **sketsa acuan** (salin `secrets.example.h` menjadi `secrets.h` lalu isi). Isinya menunjukkan antrean LittleFS, `seq` di flash, NTP, dan cara membaca kode jawaban. Kalibrasi, deteksi stabil, dan tata letak pin disesuaikan dengan alat yang dirakit.

## Kontrak

```
POST /api/v1/devices/readings
Authorization: Bearer <kunci API stasiun>
Content-Type: application/json
```

Isi berupa satu objek, atau larik hingga 50 objek untuk mengosongkan antrean sekaligus. Satu kiriman hanya boleh berisi pembacaan dari satu stasiun.

```json
{
  "station_id": "BS-01",
  "seq": 1042,
  "weight_g": 12400,
  "measured_at": "2026-12-22T03:15:03Z",
  "stable": true,
  "fw": "0.3.1"
}
```

| Isian | Aturan |
| --- | --- |
| `station_id` | Sama dengan ID stasiun yang didaftarkan admin di halaman **Perangkat**, contoh `BS-01`. |
| `seq` | Bilangan bulat yang naik terus per stasiun dan disimpan di flash, sehingga tidak kembali ke nol setelah mati daya. Pasangan `station_id` + `seq` membuat kiriman ulang aman (idempoten). |
| `weight_g` | Gram, bilangan bulat: hasil kalibrasi dalam kg × 1.000, dibulatkan. Harus lebih dari 0 dan tidak melebihi kapasitas stasiun (V5). |
| `measured_at` | UTC ISO 8601 dari NTP. Bila jam belum tersinkron, isi `null`; server memakai waktu terima dan menandainya. |
| `stable` | Hanya kirim `true`: angka tidak berubah sekitar 2 detik. Aplikasi operator hanya menawarkan bacaan stabil. |
| `fw` | Versi firmware, maksimal 32 karakter. Tercatat di setiap hasil uji. |

### Jawaban server

| Kode | Arti | Tindakan firmware |
| --- | --- | --- |
| 201 | Pembacaan baru tersimpan | Hapus dari antrean |
| 200 | `station_id` + `seq` yang sama sudah ada | Anggap berhasil, hapus dari antrean |
| 400 | Isi tidak valid, misalnya berat ≤ 0 atau di atas kapasitas | Hapus dari antrean, tulis galat ke Serial Monitor |
| 401 | Kunci API salah atau tidak cocok dengan `station_id` | Simpan di antrean, jangan kirim ulang sampai kunci diperbaiki |
| 5xx atau tanpa jawaban | Server atau jaringan gagal | Simpan di antrean, kirim ulang dengan jeda bertambah |

Untuk kiriman larik, server selalu menjawab 200 dengan rincian per butir:

```json
{ "accepted": 48, "duplicates": 2, "rejected": 0, "results": [{ "seq": 1042, "status": 201, "readingId": "…" }] }
```

Hapus dari antrean setiap butir berstatus 201, 200, atau 400.

### Galat

Semua galat memakai bentuk yang sama:

```json
{ "error": { "code": "API_KEY_INVALID", "message": "Kunci API atau station_id salah" } }
```

## Kunci API

Admin mendaftarkan stasiun di **Dasbor → Perangkat → Daftarkan stasiun**. Kunci tampil satu kali; salin ke firmware (mis. lewat `secrets.h` yang tidak dikomit). Server hanya menyimpan hash kunci. Untuk lab, `npm run db:seed` menulis kunci stasiun contoh ke `tools/.station-keys.json`.

## Mencoba kontrak tanpa alat

Kirim satu pembacaan dari PowerShell (ganti kunci dengan milik stasiun):

```powershell
$h = @{ Authorization = "Bearer <kunci API>" }
$b = @{ station_id = "BS-01"; seq = 900001; weight_g = 12400; measured_at = (Get-Date).ToUniversalTime().ToString("o"); stable = $true; fw = "uji-manual" } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/v1/devices/readings -Headers $h -ContentType "application/json" -Body $b
```

Kirim ulang perintah yang sama: jawabannya `duplicate: true`, bukan bacaan baru.

Simulator memakai kontrak yang sama dan dapat meniru alat yang putus jaringan:

```powershell
npm run sim -- --station BS-01 --scenario live      # satu bacaan stabil tiap 8 detik
npm run sim -- --station SIM-BS1 --scenario offline --count 10   # antre lalu kirim larik sekaligus
```

## Daftar periksa integrasi (TKT 4)

- [ ] `seq` bertahan setelah alat dicabut dan dinyalakan lagi.
- [ ] Berat dalam gram bulat; 5 kg acuan terbaca 5000 ± toleransi kelas timbangan.
- [ ] `measured_at` UTC dari NTP; `null` sebelum tersinkron.
- [ ] Kiriman ulang dengan `seq` sama dijawab 200.
- [ ] Antrean LittleFS terkirim utuh setelah Wi-Fi kembali (uji OFFLINE_QUEUE di Pusat uji).
- [ ] Hanya bacaan stabil yang dikirim.
- [ ] Versi firmware terisi di `fw`.
