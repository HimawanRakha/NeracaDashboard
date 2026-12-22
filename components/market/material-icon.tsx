import { material } from "@/lib/market/catalog";

/*
 * Ikon ilustrasi per jenis material, gaya datar seperti ikon kategori di toko daring besar.
 * Gambar dan warnanya sama dengan ilustrasi timbangan dan kamera di beranda.
 */

function Bottle({ body, stroke, cap, band, x = 24, y = 0, s = 1, rot = 0 }: { body: string; stroke: string; cap: string; band: string; x?: number; y?: number; s?: number; rot?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot} 0 24) scale(${s})`}>
      <rect x="-4" y="5" width="8" height="5" rx="1.5" fill={cap} />
      <path d="M-3.5 10h7v3.5c0 1.2 1 2 2.2 2.8 2.2 1.4 3.3 3.3 3.3 5.9V40a3 3 0 0 1-3 3H-6a3 3 0 0 1-3-3V22.2c0-2.6 1.1-4.5 3.3-5.9 1.2-.8 2.2-1.6 2.2-2.8Z" fill={body} stroke={stroke} strokeWidth="1.1" />
      <rect x="-8.4" y="25" width="16.8" height="7" fill={band} />
      <path d="M-5.5 20v17" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".75" />
      <path d="M-8.4 37h16.8" stroke={stroke} strokeWidth=".9" opacity=".6" />
    </g>
  );
}

function Art({ code }: { code: string }) {
  switch (code) {
    case "PET_BENING":
      return <Bottle body="#e3f4fa" stroke="#7fb8cc" cap="#2c64cf" band="#2c64cf" />;
    case "PET_BERWARNA":
      return (
        <>
          <Bottle body="#45b48a" stroke="#2b8a66" cap="#ffffff" band="#e9f7f0" x={18} y={2} s={0.86} rot={-10} />
          <Bottle body="#c98444" stroke="#9c6230" cap="#2aa198" band="#f5e3cf" x={29} y={4} s={0.86} rot={8} />
        </>
      );
    case "HDPE":
      return (
        <g>
          <rect x="13" y="7" width="8" height="6" rx="1.6" fill="#2c64cf" />
          <path d="M14 13h17l5 5v22a3 3 0 0 1-3 3H14a3 3 0 0 1-3-3V16a3 3 0 0 1 3-3Z" fill="#f2a600" />
          <rect x="24" y="16" width="9" height="5" rx="2.5" fill="#000" opacity=".2" />
          <path d="M15 26l14 12M29 26 15 38" stroke="#fff" strokeWidth="1.4" opacity=".35" />
          <path d="M14.5 19v19" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".5" />
        </g>
      );
    case "KARDUS_KERTAS":
      return (
        <g>
          <path d="M6 18 24 24v20L6 38Z" fill="#c98b4f" />
          <path d="M24 24 42 18v20l-18 6Z" fill="#a9703c" />
          <path d="M6 18 24 12l18 6-18 6Z" fill="#dca56b" />
          <path d="M15 15l18 6" stroke="#f3dcaf" strokeWidth="3.2" />
          <path d="M15 21v3" stroke="#f3dcaf" strokeWidth="3.2" />
          <path d="M10 30.5l8 2.7v4l-8-2.7Z" fill="#fff" opacity=".85" />
        </g>
      );
    case "LOGAM":
      return (
        <g>
          <rect x="7" y="16" width="14" height="26" rx="2.5" fill="#b9c2c6" />
          <ellipse cx="14" cy="16" rx="7" ry="2.4" fill="#e3e7e9" stroke="#8d979d" strokeWidth=".8" />
          <path d="M10 20v18" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" opacity=".6" />
          <rect x="19" y="10" width="17" height="33" rx="3" fill="#c2185b" />
          <rect x="19" y="24" width="17" height="5" fill="#fff" opacity=".85" />
          <ellipse cx="27.5" cy="10" rx="8.5" ry="2.8" fill="#e3e7e9" stroke="#8d979d" strokeWidth=".8" />
          <ellipse cx="29" cy="9.8" rx="2.4" ry=".9" fill="#9aa3a8" />
          <path d="M22.5 14v24" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".5" />
        </g>
      );
    default:
      return (
        <g>
          <rect x="25" y="6" width="9" height="13" rx="2" fill="#e94f37" transform="rotate(14 29 12)" />
          <Bottle body="#e3f4fa" stroke="#7fb8cc" cap="#2c64cf" band="#2c64cf" x={19} y={-2} s={0.6} rot={-14} />
          <path d="M11 20c0-2 1.6-3.5 3.6-3.5h18.8c2 0 3.6 1.5 3.6 3.5L39 40c.2 1.8-1.2 3-3 3H12c-1.8 0-3.2-1.2-3-3Z" fill="#a9a9a3" />
          <path d="M17 16.5c0-5 3-8 7-8s7 3 7 8" stroke="#8a8a84" strokeWidth="2.2" fill="none" />
          <path d="M14 23c4 3 16 3 20 0" stroke="#fff" strokeWidth="1.6" opacity=".4" fill="none" />
          <path d="M14 27v12" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".45" />
        </g>
      );
  }
}

export function MaterialIcon({ code, className }: { code: string; className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <Art code={code} />
    </svg>
  );
}

/** Warna latar lembut untuk ubin ikon, dari warna material. */
export function materialTint(code: string) {
  return `${material(code).color}1f`;
}
