/**
 * Simulator timbangan CycleSale. Memanggil endpoint yang sama dengan ESP32 (POST /api/v1/devices/readings).
 *
 *   npm run sim                                   angka stabil baru tiap 8 detik dari TB-01
 *   npm run sim -- --berat 12.45                  satu angka berat, dalam kg
 *   npm run sim -- --air 11.2                     satu angka kadar air, dalam persen
 *   npm run sim -- --stasiun TB-07 --min 5 --maks 40 --jeda 6
 *   npm run sim -- --ketik                        ketik berat lalu Enter; awali "a" untuk kadar air, contoh a11,5
 *   npm run sim -- --uji putus                    antrean dikirim ulang setelah koneksi putus
 *   npm run sim -- --uji ganda                    nomor urut yang sama dikirim dua kali
 *   npm run sim -- --uji batas                    berat nol, minus, dan di atas kapasitas
 *
 * Kunci API dibaca dari tools/.station-keys.json (ditulis oleh db:seed; tempatnya bisa diganti lewat STATION_KEYS_FILE) atau --kunci.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import readline from "node:readline";

type Reading = { station_id: string; seq: number; weight_g?: number; moisture_pct?: number; measured_at: string; stable: boolean; fw: string };

const argv = process.argv.slice(2);
const args: Record<string, string> = {};
argv.forEach((a, i) => { if (a.startsWith("--")) args[a.slice(2)] = argv[i + 1] !== undefined && !argv[i + 1].startsWith("--") ? argv[i + 1] : "ya"; });
const num = (s: string) => Number(s.replace(",", "."));

const BASE = (args.url || process.env.CYCLESALE_URL || "http://localhost:3000").replace(/\/$/, "");
const STATION = args.stasiun || "TB-01";
const KEYS = path.resolve(process.env.STATION_KEYS_FILE || "tools/.station-keys.json");
const STATE = path.resolve("tools/.sim-state.json");

const KEY = args.kunci || (existsSync(KEYS) ? (JSON.parse(readFileSync(KEYS, "utf8")) as Record<string, string>)[STATION] : undefined);
if (!KEY) {
  console.error(`Kunci API ${STATION} tidak ada. Jalankan "npm run db:seed" dulu, atau beri --kunci.`);
  process.exit(1);
}

/** Nomor urut naik terus per stasiun, meniru penyimpanan di ESP32. Tidak pernah mundur dari jam. */
function nextSeq(): number {
  let state: Record<string, number> = {};
  try { state = JSON.parse(readFileSync(STATE, "utf8")); } catch { /* belum ada */ }
  state[STATION] = Math.max((state[STATION] ?? 0) + 1, Math.floor(Date.now() / 1000) - 1_700_000_000);
  writeFileSync(STATE, JSON.stringify(state));
  return state[STATION];
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const base = () => ({ station_id: STATION, seq: nextSeq(), measured_at: new Date().toISOString(), stable: true, fw: "sim-1.0.0" });
const berat = (kg: number): Reading => ({ ...base(), weight_g: Math.round(kg * 1000) });
const air = (pct: number): Reading => ({ ...base(), moisture_pct: Math.round(pct * 100) / 100 });

async function send(body: Reading | Reading[]) {
  const res = await fetch(`${BASE}/api/v1/devices/readings`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${KEY}` }, body: JSON.stringify(body) });
  return { status: res.status, json: (await res.json().catch(() => null)) as { error?: { message?: string }; results?: { seq: number; status: number }[] } | null };
}
async function one(r: Reading) {
  const label = r.weight_g !== undefined ? `${(r.weight_g / 1000).toLocaleString("id-ID", { minimumFractionDigits: 2 })} kg` : `kadar air ${r.moisture_pct}%`;
  try {
    const { status, json } = await send(r);
    console.log(`  ${label.padStart(18)}  ${status === 201 ? "tersimpan" : status === 200 ? "sudah ada, tidak digandakan" : `ditolak (${status}): ${json?.error?.message ?? ""}`}`);
    if (status === 401) process.exit(2);
  } catch { console.log(`  ${label.padStart(18)}  server tidak menjawab di ${BASE}`); }
}

async function main() {
  console.log(`Timbangan ${STATION} ke ${BASE}`);
  if (args.berat) return one(berat(num(args.berat)));
  if (args.air) return one(air(num(args.air)));
  if (args.uji === "ganda") { const r = berat(7.35); await one(r); return one(r); }
  if (args.uji === "batas") { for (const kg of [0, -2, 9999]) await one(berat(kg)); return; }
  if (args.uji === "putus") {
    const queue = Array.from({ length: 5 }, (_, i) => berat(4 + i * 1.7));
    console.log("  Koneksi putus, 5 angka masuk antrean");
    await sleep(1500);
    const { json } = await send(queue);
    console.log(`  Tersambung lagi: ${json?.results?.filter((r) => r.status === 201).length ?? 0} dari 5 tersimpan`);
    const again = await send(queue);
    console.log(`  Dikirim ulang: ${again.json?.results?.filter((r) => r.status === 200).length ?? 0} dari 5 dikenali sebagai kiriman ulang`);
    return;
  }
  if (args.ketik) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    console.log('  Ketik berat dalam kg lalu Enter. Awali "a" untuk kadar air. Ctrl+C untuk berhenti.');
    for await (const line of rl) {
      const t = line.trim().toLowerCase();
      const v = num(t.replace(/^a/, ""));
      if (!t || !Number.isFinite(v)) console.log("  Bukan angka");
      else await one(t.startsWith("a") ? air(v) : berat(v));
    }
    return;
  }
  const min = num(args.min || "1.5"), max = num(args.maks || "18"), gap = num(args.jeda || "8") * 1000;
  console.log(`  Angka baru tiap ${gap / 1000} detik. Ctrl+C untuk berhenti.`);
  for (;;) { await one(berat(min + Math.random() * (max - min))); await sleep(gap); }
}
main().catch((e) => { console.error(e); process.exit(1); });
