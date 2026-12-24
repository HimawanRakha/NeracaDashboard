# Firmware timbangan dan sensor kadar air

Folder ini milik tim alat. Isinya kode ESP32 + HX711 yang mengirim berat, dan kadar air bila ada sensornya, ke CycleSale. Satu-satunya titik temu dengan aplikasi adalah kontrak di bawah. Selama kontrak dipatuhi, alat asli dan simulator (`npm run sim`) bisa saling menggantikan.

`neraca_station/neraca_station.ino` adalah **sketsa acuan** (salin `secrets.example.h` menjadi `secrets.h` lalu isi). Isinya antrean LittleFS, `seq` di flash, jam dari NTP, dan cara membaca jawaban server. Sketsa ini belum diuji di alat jadi: kalibrasi, pita stabil, dan pin mengikuti alat yang dirakit.

## Kontrak

```
POST /api/v1/devices/readings
Authorization: Bearer <kunci timbangan>
Content-Type: application/json
```

Isi berupa satu objek, atau larik hingga 50 objek untuk mengosongkan antrean sekaligus. Satu kiriman hanya boleh berisi pembacaan dari satu stasiun.

```json
{ "station_id": "TB-01", "seq": 1042, "weight_g": 12400, "measured_at": "2026-12-22T03:15:03Z", "stable": true, "fw": "0.5.0" }
```

```json
{ "station_id": "TB-01", "seq": 1043, "moisture_pct": 11.2, "measured_at": "2026-12-22T03:15:40Z", "stable": true, "fw": "0.5.0" }
```

| Isian | Aturan |
| --- | --- |
| `station_id` | Kode timbangan dari halaman admin **Timbangan**, contoh `TB-01`. |
| `seq` | Bilangan bulat yang naik terus per stasiun dan disimpan di flash, jadi tidak kembali ke nol setelah mati daya. Pasangan `station_id` + `seq` membuat kiriman ulang aman. |
| `weight_g` | Gram, bilangan bulat, lebih dari 0 dan tidak melebihi kapasitas timbangan. |
| `moisture_pct` | Persen kadar air, 0,1 sampai 100. Hanya diterima dari stasiun yang terdaftar punya sensor. Isi salah satu: `weight_g` atau `moisture_pct`. |
| `measured_at` | UTC ISO 8601 dari NTP. Bila jam belum tersinkron, isi `null`. |
| `stable` | Kirim `true` setelah angka diam sekitar 2 detik. Layar petugas hanya menawarkan bacaan stabil. |
| `fw` | Versi firmware, maksimal 32 karakter. |

### Jawaban server

| Kode | Arti | Tindakan firmware |
| --- | --- | --- |
| 201 | Pembacaan baru tersimpan | Hapus dari antrean |
| 200 | `station_id` + `seq` yang sama sudah ada | Anggap berhasil, hapus dari antrean |
| 400 | Isi tidak valid, misalnya berat 0 atau di atas kapasitas | Hapus dari antrean, tulis galat ke Serial Monitor |
| 401 | Kunci salah atau tidak cocok dengan `station_id` | Simpan di antrean, jangan kirim ulang sampai kunci diperbaiki |
| 5xx atau tanpa jawaban | Server atau jaringan gagal | Simpan di antrean, kirim ulang dengan jeda bertambah |

Untuk kiriman larik, server selalu menjawab 200 dengan rincian per butir. Hapus dari antrean setiap butir berstatus 201, 200, atau 400.

```json
{ "results": [{ "seq": 1042, "status": 201, "readingId": "…" }] }
```

Semua galat memakai bentuk yang sama:

```json
{ "error": { "code": "API_KEY_INVALID", "message": "Kunci API atau station_id salah" } }
```

## Kunci timbangan

Admin mendaftarkan timbangan di **Timbangan → Daftarkan timbangan**. Kunci tampil satu kali; salin ke `secrets.h` yang tidak ikut dikomit. Server hanya menyimpan hash kunci. Kunci bisa diganti kapan saja dari halaman yang sama. Untuk data contoh, `npm run db:seed` menulis kunci ke `tools/.station-keys.json`.

## Mencoba tanpa alat

```powershell
npm run sim -- --berat 12.45
```

```powershell
npm run sim -- --air 11.2
```

```powershell
npm run sim -- --uji putus
```

Pilihan lain ada di kepala `tools/simulator.ts`.

## Kalibrasi

1. **Berat.** Di aplikasi buka **Pusat uji → Kalibrasi timbangan**, letakkan minimal tiga beban acuan (misalnya 5, 20, dan 100 kg), lalu tulis berat sebenarnya. Batas galat 0,5% atau 20 gram, mana yang lebih besar.
2. **Kadar air.** Ganti tabel `MOIST_RAW` dan `MOIST_PCT` di sketsa dengan pasangan nilai mentah dan hasil alat ukur acuan pada kardus yang sama. Angka bawaan hanya contoh.

## Daftar periksa

- [ ] `seq` bertahan setelah alat dicabut dan dinyalakan lagi.
- [ ] Beban acuan 5 kg terbaca 5000 gram dalam batas galat.
- [ ] `measured_at` UTC dari NTP; `null` sebelum tersinkron.
- [ ] Kiriman ulang dengan `seq` sama dijawab 200.
- [ ] Antrean terkirim utuh setelah Wi-Fi kembali.
- [ ] Hanya bacaan stabil yang dikirim, satu kali per tumpukan dan satu kali per tusukan jarum.
- [ ] Tabel kadar air sudah diganti hasil kalibrasi sendiri.
