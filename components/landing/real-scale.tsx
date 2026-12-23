"use client";

import { useEffect, useRef, useState } from "react";

/*
 * Timbangan lantai yang menimbang karung sungguhan: karung jatuh ke papan baja, angka 7-segmen
 * berayun lalu diam, lampu stabil menyala, struk label tercetak, karung diangkat, ulang dengan
 * karung berikutnya. Berhenti saat tidak terlihat; diam di keadaan akhir bila gerak dikurangi.
 */

const CYCLE = 7.4;
const SEG: Record<string, string> = { "0": "abcdef", "1": "bc", "2": "abdeg", "3": "abcdg", "4": "bcfg", "5": "acdfg", "6": "acdefg", "7": "abc", "8": "abcdefg", "9": "abcdfg", "-": "g", " ": "" };
const RECTS: Record<string, [number, number, number, number]> = {
  a: [3, 0, 12, 3],
  b: [15, 3, 3, 12.5],
  c: [15, 18.5, 3, 12.5],
  d: [3, 31, 12, 3],
  e: [0, 18.5, 3, 12.5],
  f: [0, 3, 3, 12.5],
  g: [3, 15.5, 12, 3],
};

function Digit({ ch, x, dot }: { ch: string; x: number; dot?: boolean }) {
  const on = SEG[ch] ?? "";
  return (
    <g transform={`translate(${x} 0)`}>
      {Object.entries(RECTS).map(([k, [rx, ry, w, h]]) => (
        <rect key={k} x={rx} y={ry} width={w} height={h} rx={1.3} fill={on.includes(k) ? "url(#seg-on)" : "#17261c"} />
      ))}
      {dot !== undefined ? <circle cx={21.5} cy={32.5} r={1.9} fill={dot ? "#e3ef26" : "#17261c"} /> : null}
    </g>
  );
}

const easeIn = (t: number) => t * t;
const easeOut = (t: number) => 1 - (1 - t) * (1 - t);
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

export function RealScale({ weights, className }: { weights: { g: number; color: string; label: string }[]; className?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  const [t, setT] = useState(3.8);
  const [n, setN] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    let visible = false;
    let last = 0;
    let acc = 0;
    let cycle = 0;
    const loop = (now: number) => {
      if (!visible) return;
      const dt = last ? Math.min(0.5, (now - last) / 1000) : 0;
      last = now;
      acc += dt;
      if (acc >= CYCLE) {
        acc -= CYCLE;
        cycle += 1;
        setN(cycle);
      }
      setT(acc);
      raf = requestAnimationFrame(loop);
    };
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) {
        last = 0;
        raf = requestAnimationFrame(loop);
      } else cancelAnimationFrame(raf);
    }, { threshold: 0.25 });
    acc = 0;
    setT(0);
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, []);

  const item = weights[n % weights.length] ?? { g: 12430, color: "#2c64cf", label: "Botol bening" };
  const target = item.g / 1000;

  // Karung: jatuh, mendarat, diam, diangkat.
  const fall = clamp(t / 0.55);
  const lift = clamp((t - 5.5) / 0.8);
  const sackY = t < 0.55 ? -300 * (1 - easeIn(fall)) : t >= 5.5 ? -320 * easeIn(lift) : 0;
  const sackOn = t >= 0.55 && t < 5.5;
  const since = t - 0.55;
  const squash = sackOn && since < 0.4 ? 1 - 0.05 * Math.exp(-since * 9) * Math.cos(since * 30) : 1;
  const dip = sackOn && since < 0.8 ? 3.2 * Math.exp(-since * 6) * Math.abs(Math.cos(since * 18)) : 0;

  // Angka: berayun lalu diam; kembali ke nol setelah karung diangkat.
  let w = 0;
  if (sackOn) w = since > 1.9 ? target : Math.max(0, target * (1 - Math.exp(-3.4 * since) * Math.cos(11 * since)));
  else if (t >= 5.5) w = Math.max(0, target * Math.exp(-9 * (t - 5.5)));
  const stable = (sackOn && since > 1.9) || t >= 6.3 || t < 0.55;
  const text = w.toFixed(2).padStart(5, " ");
  const [ip, fp] = text.split(".");
  const chars = (ip.padStart(3, " ") + fp).split("");

  // Struk keluar dari pencetak setelah angka stabil, lalu disobek saat karung diangkat.
  const print = easeOut(clamp((t - 2.7) / 0.9));
  const ticketGone = clamp((t - 5.3) / 0.4);
  const ticketH = 74;

  return (
    <svg ref={ref} viewBox="0 0 560 470" className={className} role="img" aria-label={`Timbangan menimbang karung ${item.label.toLowerCase()}, ${target.toLocaleString("id-ID", { minimumFractionDigits: 2 })} kg`}>
      <defs>
        <linearGradient id="steel-top" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f4f6f7" />
          <stop offset=".45" stopColor="#c9d0d4" />
          <stop offset=".7" stopColor="#e3e7e9" />
          <stop offset="1" stopColor="#a9b2b8" />
        </linearGradient>
        <linearGradient id="steel-front" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#9aa4aa" />
          <stop offset="1" stopColor="#6c767c" />
        </linearGradient>
        <linearGradient id="steel-side" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#7f898f" />
          <stop offset="1" stopColor="#5b6468" />
        </linearGradient>
        <linearGradient id="pole" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#8c969c" />
          <stop offset=".35" stopColor="#e9edef" />
          <stop offset=".6" stopColor="#b7c0c5" />
          <stop offset="1" stopColor="#77818a" />
        </linearGradient>
        <linearGradient id="housing" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2c3a3c" />
          <stop offset="1" stopColor="#141c1d" />
        </linearGradient>
        <linearGradient id="seg-on" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f2f86a" />
          <stop offset="1" stopColor="#d7e51f" />
        </linearGradient>
        <radialGradient id="sack" cx=".38" cy=".38" r=".75">
          <stop offset="0" stopColor="#fbfbf6" />
          <stop offset=".6" stopColor="#e6e8dc" />
          <stop offset="1" stopColor="#b9bdac" />
        </radialGradient>
        <pattern id="diamond" width="14" height="10" patternUnits="userSpaceOnUse" patternTransform="skewX(-28)">
          <path d="M2 5 7 2.2 12 5 7 7.8Z" fill="#ffffff" opacity=".55" />
          <path d="M2 5 7 7.8 12 5" fill="none" stroke="#8d979d" strokeWidth=".6" opacity=".5" />
        </pattern>
        <pattern id="weave" width="5" height="5" patternUnits="userSpaceOnUse">
          <path d="M0 2.5h5M2.5 0v5" stroke="#9aa08a" strokeWidth=".55" opacity=".45" />
        </pattern>
        <filter id="soft" x="-20%" y="-50%" width="140%" height="200%">
          <feGaussianBlur stdDeviation="7" />
        </filter>
        <filter id="glow" x="-20%" y="-40%" width="140%" height="180%">
          <feGaussianBlur stdDeviation="2.2" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <clipPath id="sack-clip">
          <path d="M203 354C186 302 188 242 213 207c12-16 32-21 45-23h24c14 2 34 7 46 23 24 35 26 95 9 147-34 9-100 9-134 0Z" />
        </clipPath>
        <clipPath id="slot">
          <rect x="392" y="152" width="116" height="140" />
        </clipPath>
      </defs>

      {/* bayangan lantai */}
      <ellipse cx="270" cy="410" rx="236" ry="16" fill="#000" opacity=".28" filter="url(#soft)" />

      {/* kabel papan ke tiang */}
      <path d="M452 352c22 10 30 -2 30 -30" fill="none" stroke="#1c2426" strokeWidth="4" strokeLinecap="round" />

      {/* papan timbang */}
      <g transform={`translate(0 ${dip})`}>
        <path d="M70 372h360v20H70z" fill="url(#steel-front)" />
        <path d="M430 372l40-54v18l-40 56z" fill="url(#steel-side)" />
        <path d="M70 372l60-54h340l-40 54z" fill="url(#steel-top)" />
        <path d="M70 372l60-54h340l-40 54z" fill="url(#diamond)" opacity=".7" />
        <path d="M70 372l60-54h340l-40 54z" fill="none" stroke="#ffffff" strokeOpacity=".7" strokeWidth="1.2" />
        <path d="M70 372h360" stroke="#5f696e" strokeWidth="1.4" />
      </g>
      {[84, 410].map((x) => (
        <rect key={x} x={x} y="391" width="22" height="11" rx="2" fill="#1d2527" />
      ))}

      {/* tiang dan kepala indikator */}
      <rect x="443" y="140" width="15" height="196" rx="3" fill="url(#pole)" />
      <rect x="436" y="328" width="29" height="10" rx="3" fill="#596267" />
      <path d="M432 150h37l-6 12h-25z" fill="#2a3436" />
      <rect x="356" y="36" width="188" height="118" rx="16" fill="url(#housing)" />
      <rect x="356" y="36" width="188" height="118" rx="16" fill="none" stroke="#ffffff" strokeOpacity=".08" />
      <rect x="370" y="50" width="160" height="62" rx="8" fill="#070d09" stroke="#000" />
      <rect x="370" y="50" width="160" height="62" rx="8" fill="url(#seg-on)" opacity=".04" />
      <g transform="translate(386 64) skewX(-6)" filter="url(#glow)">
        {chars.map((ch, i) => (
          <Digit key={i} ch={ch} x={i * 24} dot={i === 2 ? true : undefined} />
        ))}
      </g>
      <text x="516" y="104" textAnchor="end" fontSize="11" fontWeight="600" fill="#e3ef26" opacity=".85">
        kg
      </text>
      <circle cx="380" cy="58" r="3" fill={stable ? "#e3ef26" : "#2b3a30"} filter={stable ? "url(#glow)" : undefined} />
      <text x="387" y="61" fontSize="7" fill={stable ? "#e3ef26" : "#56645c"} letterSpacing=".3">
        STABIL
      </text>
      {[
        [388, "NOL"],
        [432, "TARA"],
        [476, "CETAK"],
      ].map(([x, l]) => (
        <g key={l as string}>
          <circle cx={x as number} cy="129" r="7.5" fill="#39474a" stroke="#0e1415" />
          <circle cx={x as number} cy="127.8" r="5.5" fill="#4d5c60" />
          <text x={x as number} y="146" textAnchor="middle" fontSize="7" fill="#9aa8a6">
            {l as string}
          </text>
        </g>
      ))}
      <rect x="402" y="150" width="96" height="5" rx="2" fill="#070b0b" />

      {/* struk label */}
      <g clipPath="url(#slot)" opacity={1 - ticketGone}>
        <g transform={`translate(0 ${-ticketH + print * ticketH + ticketGone * 18})`}>
          <path d={`M408 152h84v${ticketH}l-6-4-6 4-6-4-6 4-6-4-6 4-6-4-6 4-6-4-6 4-6-4-6 4-6-4-6 4z`} fill="#fbfcf8" stroke="#d8dbd2" strokeWidth=".8" />
          <g transform="translate(415 160)">
            {[0, 1, 2, 3, 4, 5, 6].map((r) =>
              [0, 1, 2, 3, 4, 5, 6].map((c) =>
                (r < 2 && c < 2) || (r < 2 && c > 4) || (r > 4 && c < 2) || (r * 7 + c * 3 + n) % 3 === 0 ? <rect key={`${r}${c}`} x={c * 4} y={r * 4} width="3.6" height="3.6" fill="#0c342c" /> : null,
              ),
            )}
          </g>
          <rect x="447" y="161" width="38" height="4" rx="1" fill={item.color} />
          <text x="447" y="176" fontSize="9" fontWeight="700" fill="#0c342c">
            {target.toLocaleString("id-ID", { minimumFractionDigits: 2 })}
          </text>
          <text x="447" y="186" fontSize="6.5" fill="#4a5b53">
            kg
          </text>
          <rect x="415" y="194" width="70" height="2" rx="1" fill="#c9cec4" />
          <rect x="415" y="200" width="52" height="2" rx="1" fill="#c9cec4" />
        </g>
      </g>

      {/* karung */}
      <g transform={`translate(0 ${sackY + dip}) translate(270 354) scale(${1 + (1 - squash) * 0.6} ${squash}) translate(-270 -354)`} opacity={t >= 5.5 ? 1 - lift : 1}>
        <ellipse cx="270" cy="356" rx="74" ry="8" fill="#000" opacity={sackOn ? 0.22 : 0} />
        <path d="M203 354C186 302 188 242 213 207c12-16 32-21 45-23h24c14 2 34 7 46 23 24 35 26 95 9 147-34 9-100 9-134 0Z" fill="url(#sack)" />
        <g clipPath="url(#sack-clip)">
          <rect x="180" y="180" width="180" height="190" fill="url(#weave)" />
          <path d="M190 246c50 10 110 10 160 0v14c-50 10-110 10-160 0z" fill="#076653" opacity=".85" />
          <path d="M326 200c18 40 20 110 6 160" stroke="#8f947e" strokeWidth="10" opacity=".25" fill="none" />
        </g>
        <path d="M252 186c-3-14-8-24 0-34h32c8 10 3 20 0 34z" fill="#dcdfd0" />
        <path d="M252 186c-3-14-8-24 0-34h32c8 10 3 20 0 34z" fill="url(#weave)" />
        <rect x="249" y="168" width="42" height="8" rx="4" fill="#0c342c" />
        <path d="M250 154l-8-12 14 6 6-12 6 12 8-12 6 12 10-6-6 12z" fill="#e6e8dc" stroke="#c4c8b6" strokeWidth=".8" />
        {/* stiker label pada karung */}
        <g transform="translate(236 280) rotate(-3)">
          <rect width="64" height="38" rx="4" fill="#ffffff" stroke="#cfd3c6" />
          <rect x="0" y="0" width="64" height="6" rx="2" fill={item.color} />
          <rect x="6" y="11" width="20" height="20" fill="#0c342c" />
          <rect x="9" y="14" width="6" height="6" fill="#ffffff" />
          <rect x="17" y="22" width="6" height="6" fill="#ffffff" />
          <rect x="31" y="13" width="27" height="3" rx="1" fill="#9aa39b" />
          <rect x="31" y="20" width="20" height="3" rx="1" fill="#9aa39b" />
          <rect x="31" y="27" width="24" height="3" rx="1" fill="#9aa39b" />
        </g>
      </g>
    </svg>
  );
}
