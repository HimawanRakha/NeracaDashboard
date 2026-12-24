import { dayKey } from "../period";

const KINDS: [string, number, number][] = [["Botol PET bening", 1.4, 5200], ["Botol PET warna", 0.8, 2900], ["Jerigen dan botol sabun", 1.1, 4600], ["Kardus", 4.2, 2100], ["Kertas HVS", 2.6, 2300], ["Kaleng aluminium", 0.5, 12500], ["Gelas plastik", 0.7, 900], ["Botol kaca", 2.2, 300]];

/** Contoh unduhan aplikasi bank sampah: titik koma sebagai pemisah, koma sebagai desimal, nama jenisnya sendiri. */
export function sampleFile(now = new Date()): string {
  const rows: string[] = ["No;Tanggal;No Transaksi;Nasabah;Jenis Sampah;Berat (kg);Harga/kg;Total"];
  let n = 0;
  for (let back = 20; back >= 0; back--) {
    const day = dayKey(new Date(now.getTime() - back * 86_400_000));
    if (new Date(`${day}T00:00:00Z`).getUTCDay() === 0) continue;
    const [y, m, d] = day.split("-");
    for (let i = 0; i < 6; i++) {
      const k = (back * 5 + i * 3) % KINDS.length;
      const [kind, base, price] = KINDS[k];
      const kg = Math.round(base * (1 + ((back * 7 + i * 11) % 13) / 6) * 10) / 10;
      n++;
      rows.push([n, `${d}/${m}/${y}`, `TR${m}${d}${String(i + 1).padStart(2, "0")}`, `Contoh ${String(((back * 3 + i * 5) % 24) + 1).padStart(2, "0")}`, kind, kg.toLocaleString("id-ID"), price, Math.round(kg * price)].join(";"));
    }
  }
  return `\uFEFF${rows.join("\r\n")}\r\n`;
}
