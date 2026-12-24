import sharp from "sharp";
import type { MaterialCode } from "@/lib/materials";
import { assessWithClip, CLIP_NAME, clipReady } from "./clip";
import type { PhotoResult } from "./counts";
import { assessWithGemini, geminiReady } from "./gemini";

export const engines = () => ({ gemini: geminiReady(), lokal: clipReady() });

/** Menilai satu foto: Gemini lebih dulu, lalu model lokal bila tidak tersambung, lalu menyerahkan ke petugas. */
export async function assess(photo: Buffer, code: MaterialCode): Promise<PhotoResult> {
  const t0 = Date.now(), at = new Date().toISOString();
  const jpeg = await sharp(photo).resize(1280, 1280, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer();
  const tries: ["GEMINI" | "LOKAL", boolean, () => ReturnType<typeof assessWithClip> | ReturnType<typeof assessWithGemini>][] = [
    ["GEMINI", geminiReady(), () => assessWithGemini(jpeg, code)],
    ["LOKAL", clipReady(), () => assessWithClip(jpeg, code)],
  ];
  for (const [engine, ready, run] of tries) {
    if (!ready) continue;
    try {
      const r = await run();
      const ms = Date.now() - t0;
      return r.ok ? { state: "SIAP", engine, model: r.model, ms, counts: r.counts, colors: r.colors, brands: r.brands, others: r.others, at } : { state: "GAGAL", reason: r.reason, engine, model: r.model, ms, at };
    } catch (e) {
      console.warn(`[mutu] ${engine === "LOKAL" ? CLIP_NAME : "Gemini"} tidak bisa dipakai: ${e instanceof Error ? e.message : e}`);
    }
  }
  return { state: "GAGAL", reason: "ai_mati", engine: null, model: null, ms: Date.now() - t0, at };
}
