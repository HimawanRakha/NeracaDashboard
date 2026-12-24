import { networkInterfaces } from "node:os";
import { baseUrl } from "./base-url";

const VIRTUAL = /vEthernet|WSL|Docker|VirtualBox|VMware|Hyper-V|Loopback|Tailscale|ZeroTier|vpn|tun|tap/i;
const isLocal = (url: string) => /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/.test(url);

/** Alamat komputer ini di jaringan Wi-Fi, supaya HP bisa membuka tautan saat aplikasi dijalankan di laptop. */
function lanAddress(): string | null {
  const list = Object.entries(networkInterfaces()).filter(([name]) => !VIRTUAL.test(name)).flatMap(([, a]) => a ?? []).filter((a) => a.family === "IPv4" && !a.internal).map((a) => a.address);
  const rank = (ip: string) => (ip.startsWith("192.168.") ? 0 : ip.startsWith("10.") ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ? 2 : 3);
  return list.sort((a, b) => rank(a) - rank(b))[0] ?? null;
}

/** Alamat untuk QR yang dipindai HP. `lan` berarti HP harus satu Wi-Fi dengan komputer ini. */
export async function phoneBase(): Promise<{ url: string; lan: boolean }> {
  const base = await baseUrl();
  if (!isLocal(base)) return { url: base, lan: /\/\/(192\.168|10|172\.(1[6-9]|2\d|3[01]))\./.test(base) };
  const ip = lanAddress();
  return ip ? { url: base.replace(/localhost|127\.0\.0\.1|\[::1\]/, ip), lan: true } : { url: base, lan: true };
}
