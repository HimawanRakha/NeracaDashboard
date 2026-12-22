/**
 * Simulator timbangan NERACA — memanggil endpoint yang sama dengan ESP32 (POST /api/v1/devices/readings).
 *
 * Contoh:
 *   npm run sim -- --station BS-01                              # 10 bacaan normal tiap 5 detik
 *   npm run sim -- --station BS-01 --scenario weigh --weight 4250   # satu bacaan stabil 4,25 kg
 *   npm run sim -- --station BS-01 --scenario live              # kirim bacaan stabil baru tiap 8 detik (untuk demo aplikasi operator)
 *   npm run sim -- --station TPS-01 --scenario aduk --weight 7350   # foto & aduk: satu karung, stabil lagi tiap 5 detik setelah diaduk
 *   npm run sim -- --station SIM-BS1 --scenario offline --count 10  # putus koneksi lalu kirim ulang antrean
 *   npm run sim -- --station SIM-BS1 --scenario duplicate       # nomor urut ganda
 *   npm run sim -- --station SIM-BS1 --scenario out-of-range    # berat negatif dan di atas kapasitas
 *   npm run sim -- --station SIM-BS1 --scenario stable --weight 5000 --count 11 --interval 60   # uji kestabilan
 *   npm run sim -- --station SIM-BS1 --scenario accuracy --load 2000 --count 5   # uji galat (derau ±0,3%)
 *   npm run sim -- --station BS-01 --scenario manual            # ketik berat (gram) lalu Enter
 *
 * Kunci API dibaca dari tools/.station-keys.json (ditulis oleh seed) atau --key.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import readline from "node:readline";

type Reading = { station_id: string; seq: number; weight_g: number; measured_at: string | null; stable: boolean; fw: string };

const args = Object.fromEntries(
  process.argv.slice(2).reduce<[string, string][]>((acc, a, i, arr) => {
    if (a.startsWith("--")) acc.push([a.slice(2), arr[i + 1] && !arr[i + 1].startsWith("--") ? arr[i + 1] : "true"]);
    return acc;
  }, []),
);

const URL_BASE = (args.url || process.env.NERACA_URL || "http://localhost:3000").replace(/\/$/, "");
const STATION = args.station || "BS-01";
const SCENARIO = args.scenario || "normal";
const COUNT = Number(args.count || 10);
const INTERVAL = Number(args.interval || 5);
const FW = args.fw || "sim-0.3.1";
const KEYS_FILE = path.resolve(process.env.STATION_KEYS_FILE || "tools/.station-keys.json");
const STATE_FILE = path.resolve("tools/.sim-state.json");

function apiKey(): string {
  if (args.key) return args.key;
  if (existsSync(KEYS_FILE)) {
    const keys = JSON.parse(readFileSync(KEYS_FILE, "utf8"));
    if (keys[STATION]) return keys[STATION];
  }
  console.error(`Kunci API untuk ${STATION} tidak ditemukan. Jalankan "npm run db:seed" atau beri --key.`);
  process.exit(1);
}
const KEY = apiKey();

// Nomor urut naik terus per stasiun dan disimpan (meniru flash ESP32).
function loadState(): Record<string, number> {
  try {
    return existsSync(STATE_FILE) ? JSON.parse(readFileSync(STATE_FILE, "utf8")) : {};
  } catch {
    return {};
  }
}
const state = loadState();
function nextSeq() {
  // Tidak pernah mundur dari jam: berkas status yang tertinggal (mis. setelah seed ulang) tidak membuat nomor ganda.
  const clock = Math.floor(Date.now() / 1000) - 1_700_000_000;
  state[STATION] = Math.max((state[STATION] ?? 0) + 1, clock);
  writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
  return state[STATION];
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const kg = (g: number) => `${(g / 1000).toFixed(3)} kg`;

function reading(weightG: number, at = new Date()): Reading {
  return { station_id: STATION, seq: nextSeq(), weight_g: Math.round(weightG), measured_at: at.toISOString(), stable: true, fw: FW };
}

async function post(body: Reading | Reading[], attempt = 0): Promise<{ status: number; json: unknown }> {
  try {
    const res = await fetch(`${URL_BASE}/api/v1/devices/readings`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${KEY}` },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => null);
    if (res.status >= 500 && attempt < 5) {
      const wait = 1000 * 2 ** attempt;
      console.log(`  ${res.status} dari server — kirim ulang dalam ${wait / 1000} detik`);
      await sleep(wait);
      return post(body, attempt + 1);
    }
    return { status: res.status, json };
  } catch (e) {
    if (attempt < 5) {
      const wait = 1000 * 2 ** attempt;
      console.log(`  tanpa jawaban (${(e as Error).message}) — kirim ulang dalam ${wait / 1000} detik`);
      await sleep(wait);
      return post(body, attempt + 1);
    }
    throw e;
  }
}

function describe(r: Reading, status: number, json: unknown) {
  const label = status === 201 ? "tersimpan" : status === 200 ? "sudah ada (idempoten)" : status === 400 ? "DITOLAK" : status === 401 ? "kunci API salah" : `galat ${status}`;
  const err = (json as { error?: { message?: string } })?.error?.message;
  console.log(`  seq ${r.seq}  ${kg(r.weight_g).padStart(10)}  → ${status} ${label}${err ? ` — ${err}` : ""}`);
}

async function sendOne(r: Reading) {
  const { status, json } = await post(r);
  describe(r, status, json);
  if (status === 401) process.exit(2);
  return status;
}

const rand = (min: number, max: number) => min + Math.random() * (max - min);

async function main() {
  console.log(`Simulator NERACA → ${URL_BASE}  stasiun ${STATION}  skenario ${SCENARIO}`);
  const min = Number(args.min || 1500);
  const max = Number(args.max || 15000);

  switch (SCENARIO) {
    case "normal": {
      for (let i = 0; i < COUNT; i++) {
        await sendOne(reading(rand(min, max)));
        if (i < COUNT - 1) await sleep(INTERVAL * 1000);
      }
      break;
    }
    case "weigh": {
      await sendOne(reading(Number(args.weight || rand(min, max))));
      break;
    }
    case "live": {
      console.log("Mengirim bacaan stabil baru setiap", args.interval || 8, "detik. Ctrl+C untuk berhenti.");
      for (;;) {
        await sendOne(reading(args.weight ? Number(args.weight) : rand(min, max)));
        await sleep(Number(args.interval || 8) * 1000);
      }
    }
    case "aduk": {
      // Satu karung di wadah lalu diaduk berkali-kali: tiap selesai diaduk angka stabil lagi (selisih kecil),
      // persis seperti firmware yang mengirim ulang bacaan setelah timbangan bergoyang.
      const base = Number(args.weight || rand(min, max));
      const times = Number(args.count || 7);
      const every = Number(args.interval || 5);
      console.log(`Karung ${kg(base)}, ${times} kali stabil (tiap ${every} detik). Ctrl+C untuk berhenti.`);
      for (let i = 0; i < times; i++) {
        await sendOne(reading(base + (i === 0 ? 0 : rand(-15, 15))));
        if (i < times - 1) await sleep(every * 1000);
      }
      break;
    }
    case "offline": {
      // Dua bacaan terkirim normal, lalu koneksi putus: bacaan disimpan di antrean (LittleFS),
      // kemudian koneksi pulih dan antrean dikirim sekaligus. Bacaan terakhir sebelum putus dikirim ulang
      // karena jawaban server tidak sempat diterima — server harus menjawab 200 tanpa menggandakan.
      const online = [reading(rand(min, max)), reading(rand(min, max))];
      console.log("Koneksi tersambung:");
      for (const r of online) await sendOne(r);
      console.log(`Koneksi PUTUS — ${COUNT} penimbangan masuk antrean:`);
      const queue: Reading[] = [online[1]];
      for (let i = 0; i < COUNT; i++) {
        const r = reading(rand(min, max), new Date());
        queue.push(r);
        console.log(`  antre seq ${r.seq}  ${kg(r.weight_g)}`);
        await sleep(Number(args.gap || 1.5) * 1000);
      }
      const offlineFor = Number(args.offline || 12);
      console.log(`Menunggu ${offlineFor} detik lalu koneksi PULIH…`);
      await sleep(offlineFor * 1000);
      for (let i = 0; i < queue.length; i += 50) {
        const chunk = queue.slice(i, i + 50);
        const { status, json } = await post(chunk);
        console.log(`Kirim antrean ${chunk.length} bacaan → ${status}`);
        const results = (json as { results?: { seq: number; status: number }[] })?.results ?? [];
        for (const r of results) console.log(`  seq ${r.seq} → ${r.status}${r.status === 200 ? " (sudah ada, tidak digandakan)" : ""}`);
      }
      break;
    }
    case "duplicate": {
      const r = reading(rand(min, max));
      console.log("Mengirim bacaan yang sama tiga kali (seq sama):");
      for (let i = 0; i < 3; i++) await sendOne(r);
      break;
    }
    case "out-of-range": {
      const cap = Number(args.capacity || 20000);
      for (const w of [-250, 0, cap + 5000]) await sendOne(reading(w));
      break;
    }
    case "stable": {
      const w = Number(args.weight || 5000);
      const drift = Number(args.drift || 3);
      for (let i = 0; i < COUNT; i++) {
        await sendOne(reading(w + Math.round(rand(-drift, drift))));
        if (i < COUNT - 1) await sleep(INTERVAL * 1000);
      }
      break;
    }
    case "accuracy": {
      const load = Number(args.load || 1000);
      const noise = Number(args.noise || 0.003);
      for (let i = 0; i < COUNT; i++) {
        await sendOne(reading(load * (1 + rand(-noise, noise))));
        if (i < COUNT - 1) await sleep(INTERVAL * 1000);
      }
      break;
    }
    case "manual": {
      const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
      console.log("Ketik berat dalam gram lalu Enter (kosong untuk keluar).");
      for await (const line of rl) {
        const v = line.trim();
        if (!v) break;
        await sendOne(reading(Number(v)));
      }
      rl.close();
      break;
    }
    default:
      console.error(`Skenario tidak dikenal: ${SCENARIO}`);
      process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
