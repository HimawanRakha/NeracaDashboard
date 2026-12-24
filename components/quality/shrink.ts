"use client";

import { frameQuality, toGray, type FrameQuality } from "@/lib/frame-quality";

export const FRAME_TEXT: Record<NonNullable<FrameQuality["problem"]>, string> = { gelap: "Terlalu gelap", silau: "Terlalu silau", buram: "Buram, tahan kamera" };
export type Shot = { blob: Blob; url: string; problem: FrameQuality["problem"] };

/** Memeriksa terang dan ketajaman dari gambar kecil 160 kali 120. */
export function checkFrame(src: CanvasImageSource): FrameQuality {
  const c = document.createElement("canvas");
  c.width = 160; c.height = 120;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(src, 0, 0, 160, 120);
  return frameQuality(toGray(g.getImageData(0, 0, 160, 120).data), 160, 120);
}

/** Mengecilkan foto di peramban sebelum dikirim, supaya hemat kuota. Metadata lokasi ikut hilang. */
export async function shrink(src: Blob | HTMLVideoElement, max = 1600): Promise<Shot> {
  const bmp = src instanceof Blob ? await createImageBitmap(src, { imageOrientation: "from-image" }).catch(() => null) : null;
  if (src instanceof Blob && !bmp) return { blob: src, url: URL.createObjectURL(src), problem: null };
  const img = (bmp ?? src) as ImageBitmap | HTMLVideoElement;
  const w = img instanceof HTMLVideoElement ? img.videoWidth : img.width, h = img instanceof HTMLVideoElement ? img.videoHeight : img.height;
  const k = Math.min(1, max / Math.max(w, h));
  const c = document.createElement("canvas");
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  const problem = checkFrame(c).problem;
  bmp?.close();
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.86));
  const out = blob ?? (src instanceof Blob ? src : new Blob());
  return { blob: out, url: URL.createObjectURL(out), problem };
}

export const PHOTO_TYPES = "image/jpeg,image/png,image/webp";
