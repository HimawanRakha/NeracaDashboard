# Model lokal untuk foto sampel

Dipakai saat server tidak bisa menghubungi Gemini, supaya penilaian mutu tetap jalan tanpa internet.

| Berkas | Isi | Di git |
| --- | --- | --- |
| `clip-vision.onnx` | Bagian gambar dari CLIP ViT-B/32 yang sudah diperkecil, 89 MB | Tidak, diunduh |
| `clip-teks.json` | Kalimat pembanding yang sudah diubah menjadi angka | Ya |

Unduh modelnya sekali saja. Sidik berkasnya diperiksa sebelum dipakai.

```powershell
npm run model:unduh
```

Sumber: CLIP ViT-B/32 dari OpenAI (lisensi MIT), versi ONNX [Xenova/clip-vit-base-patch32](https://huggingface.co/Xenova/clip-vit-base-patch32).

## Cara kerjanya

Foto dipotong menjadi beberapa bagian. Setiap bagian dibandingkan dengan kalimat seperti "botol plastik bersih" dan "botol plastik berlumpur" di `lib/quality/clip-prompts.ts`, lalu hasilnya dijumlahkan. Setelah mengubah kalimatnya, hitung ulang angkanya:

```powershell
npm run model:teks
```

## Batasnya

- Model ini menilai bagian foto, bukan barang satu per satu. Karena itu hasilnya ditulis sebagai "perkiraan kasar".
- Merek tidak dibaca.
- Ambangnya baru disetel pada gambar buatan. **Akurasinya pada foto lapangan belum diukur.** Ukur di **Admin → Pusat uji → Akurasi AI** dengan sampel yang dipilah tangan, lalu setel ulang.

Tanpa berkas ini aplikasi tetap jalan: petugas mengisi hitungannya sendiri.
