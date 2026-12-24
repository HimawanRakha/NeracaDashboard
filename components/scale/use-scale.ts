"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api-client";

type Point = { id: string; value: number; ageSec: number };
export type ScaleView = { id: string; name: string; hasMoisture: boolean; online: boolean; weight: Point | null; moisture: Point | null };
/** Berat yang dipilih petugas, lengkap dengan asalnya. */
export type Weight = { weightG: number; readingId?: string };
export const weightSource = (w: Weight) => (w.readingId ? "TIMBANGAN" : "DIKETIK");
export const weightBody = (w: Weight) => (w.readingId ? { readingId: w.readingId } : { weightG: w.weightG });

/** Menanyakan angka timbangan tiap detik selama layar terlihat. undefined: belum tahu, null: lembaga ini tidak punya timbangan. */
export function useScale(enabled = true): ScaleView | null | undefined {
  const [scale, setScale] = useState<ScaleView | null>();
  useEffect(() => {
    if (!enabled) return;
    let dead = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      let wait = 1000;
      if (document.visibilityState === "visible") {
        try {
          const r = await api<{ scale: ScaleView | null }>("/timbangan");
          if (dead) return;
          setScale(r.scale);
          if (!r.scale) wait = 15_000;
        } catch {
          if (dead) return;
          setScale((s) => (s ? { ...s, online: false, weight: null, moisture: null } : null));
          wait = 3000;
        }
      }
      if (!dead) timer = setTimeout(tick, wait);
    };
    void tick();
    return () => { dead = true; clearTimeout(timer); };
  }, [enabled]);
  return scale;
}

/** "12,5" atau "12.5" menjadi gram. */
export const toGrams = (text: string): number => {
  const n = Number(text.trim().replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 1000) : 0;
};
