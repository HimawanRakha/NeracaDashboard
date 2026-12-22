# Model computer vision

Folder ini menampung model klasifikasi jenis material yang dimuat `lib/cv.ts` saat server menyala.

| Berkas | Asal | Isi |
| --- | --- | --- |
| `cv-v1.onnx` | `notebooks/train_cv.ipynb` (Google Colab) | MobileNetV3-Large hasil latih ulang. Masukan `1×3×224×224` float32 ternormalisasi ImageNet, keluaran logit per kelas. |
| `labels.json` | notebook yang sama | Urutan label keluaran. Boleh berupa larik `["HDPE", …]` atau objek `{ "labels": [...] }` beserta metadata pelatihan. |

Label harus sama dengan kode `MaterialCategory`:

```
HDPE, KARDUS_KERTAS, LAINNYA, LOGAM, PET_BENING, PET_BERWARNA
```

## Bila berkas belum ada

Aplikasi tetap berjalan. `POST /api/v1/photos` tetap menyimpan foto dan menghitung pHash (V3), tetapi tidak memberi usulan jenis; operator memilih jenis sendiri. Status model terlihat di **Pengaturan → Model computer vision**.

## Mengganti model

1. Latih ulang di Colab dan beri versi baru, misalnya `cv-v2.onnx`.
2. Salin ke folder ini dan arahkan `CV_MODEL_PATH=./models/cv-v2.onnx` (dan `CV_LABELS_PATH` bila urutan label berubah).
3. Jalankan ulang server. Versi model tercatat di setiap `Photo.modelVersion` dan di `TestRun.modelVersion` uji CV_EVAL, sehingga hasil antarversi dapat dibandingkan.

Berkas ONNX MobileNetV3-Large berukuran sekitar 17 MB. Simpan lewat Git LFS atau unggah terpisah bila repositori membatasi ukuran berkas.
