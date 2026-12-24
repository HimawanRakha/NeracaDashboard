/** Dibuat oleh tools/visual/publish.mjs. Semua gambar adalah render 3D buatan sendiri. */
export const GAMBAR = {
  "hero": {
    "src": "/gambar/hero.webp",
    "width": 2400,
    "height": 942
  },
  "hero-hp": {
    "src": "/gambar/hero-hp.webp",
    "width": 1200,
    "height": 729
  },
  "material/pet-bening": {
    "src": "/gambar/material/pet-bening.webp",
    "width": 1100,
    "height": 615
  },
  "material/pet-warna": {
    "src": "/gambar/material/pet-warna.webp",
    "width": 832,
    "height": 310
  },
  "material/hdpe": {
    "src": "/gambar/material/hdpe.webp",
    "width": 1100,
    "height": 859
  },
  "material/kardus": {
    "src": "/gambar/material/kardus.webp",
    "width": 1100,
    "height": 864
  },
  "material/logam": {
    "src": "/gambar/material/logam.webp",
    "width": 1100,
    "height": 738
  },
  "material/plastik-campur": {
    "src": "/gambar/material/plastik-campur.webp",
    "width": 1100,
    "height": 1008
  },
  "langkah/timbang": {
    "src": "/gambar/langkah/timbang.webp",
    "width": 1060,
    "height": 959
  },
  "langkah/stok": {
    "src": "/gambar/langkah/stok.webp",
    "width": 1100,
    "height": 633
  },
  "langkah/rute": {
    "src": "/gambar/langkah/rute.webp",
    "width": 1085,
    "height": 710
  },
  "langkah/resi": {
    "src": "/gambar/langkah/resi.webp",
    "width": 1021,
    "height": 689
  },
  "truk": {
    "src": "/gambar/truk.webp",
    "width": 1300,
    "height": 759
  },
  "kota": {
    "src": "/gambar/kota.webp",
    "width": 1178,
    "height": 763
  },
  "baki": {
    "src": "/gambar/baki.webp",
    "width": 1200,
    "height": 766
  }
} as const;
export type NamaGambar = keyof typeof GAMBAR;
