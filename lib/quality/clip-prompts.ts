/**
 * Kalimat pembanding untuk CLIP. CLIP mencocokkan potongan foto dengan kalimat Inggris yang paling mirip.
 * Setelah mengubah berkas ini jalankan `npm run model:teks` supaya models/clip-teks.json ikut diperbarui.
 */
const of = (...names: string[]) => names.flatMap((n) => [`a photo of ${n}`, `a close-up photo of ${n} for recycling`, `${n} on a tray seen from above`]);

const THING = {
  PET_BENING: ["clear transparent plastic water bottles", "crushed clear plastic water bottles", "an empty transparent mineral water bottle"],
  PET_WARNA: ["green plastic soda bottles", "transparent blue plastic drink bottles", "brown plastic tea bottles"],
  HDPE: ["plastic jerry cans", "laundry detergent bottles", "opaque plastic bottles with handles", "shampoo and cleaning product bottles"],
  KARDUS: ["brown cardboard boxes", "flattened corrugated cardboard", "stacks of paper and newspaper"],
  LOGAM: ["aluminium drink cans", "empty beer and soda cans", "metal food tins", "scrap metal"],
  PLASTIK_CAMPUR: ["plastic bags", "snack wrappers and plastic sachets", "disposable plastic cups and straws", "mixed plastic packaging waste"],
} as const;

const NOUN: Record<keyof typeof THING, string> = { PET_BENING: "clear plastic bottle", PET_WARNA: "green plastic bottle", HDPE: "plastic container", KARDUS: "cardboard box", LOGAM: "metal can", PLASTIK_CAMPUR: "plastic wrapper" };

// Kardus cokelat mudah dikira berlumpur, jadi kalimatnya memakai kata "dirty" dan "stains", bukan "mud".
const clean = Object.fromEntries(Object.entries(NOUN).flatMap(([code, n]) => (code === "KARDUS"
  ? [[`bersih:${code}`, [`a photo of clean ${n}s`, `clean, dry and washed ${n}s`, `spotless ${n}s ready for recycling`]], [`kotor:${code}`, [`a photo of dirty ${n}s`, `${n}s covered with mud and stains`, `greasy ${n}s with leftover food`]]]
  : [[`bersih:${code}`, [`a clean ${n}`, `a new ${n}`, `a photo of a ${n}`]], [`kotor:${code}`, [`a ${n} covered in brown mud`, `a muddy ${n}`, `brown dirt stains on a ${n}`]]])));

const COLOR = { bening: "transparent colourless", biru: "blue", hijau: "green", cokelat: "brown", merah: "red", kuning: "yellow", hitam: "black", putih: "white" };

export const CLIP_TEXT: Record<string, string[]> = {
  ...Object.fromEntries(Object.entries(THING).map(([code, names]) => [`jenis:${code}`, of(...names)])),
  "jenis:SISA": of("food waste", "dry leaves and soil", "a wooden stick", "a glass bottle", "a piece of cloth"),
  "jenis:KOSONG": ["an empty white tray", "a plain empty table surface", "a blank white background", "an empty floor", "a grid pattern on an empty tray"],
  "jenis:ORANG": ["a photo of a person", "a human hand", "a street with buildings", "a computer screen", "a truck on a road"],
  ...clean,
  ...Object.fromEntries(Object.entries(COLOR).map(([k, en]) => [`warna:${k}`, [`a photo of a ${en} plastic bottle`, `a ${en} plastic container`]])),
};
