"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/*
 * Pasangan dari RealScale dengan gaya gambar yang sama: ponsel kasir memotret karung di atas
 * timbangan, garis pindai menyapu layar, kotak deteksi muncul di atas isi karung, batang tebakan
 * terisi (angka asli dari barang), lalu hasilnya tertempel di label karung. Adegan bergantian
 * antara kamera yakin (terpilih otomatis) dan kamera ragu (operator memilih).
 */

export type CameraSceneItem = { code: string; top: { label: string; p: number }[]; auto: boolean; chosen: string };

const CYCLE = 7.4;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const ease = (t: number) => 1 - Math.pow(1 - t, 3);

// Jendela kamera di layar ponsel.
const VX = 89;
const VY = 72;
const VW = 142;
const VH = 190;

type Kind = "bottle" | "can" | "box" | "jug";
type Obj = { cx: number; cy: number; rot: number };
const OBJS: Obj[] = [
  { cx: 125, cy: 128, rot: -32 },
  { cx: 196, cy: 122, rot: 24 },
  { cx: 127, cy: 214, rot: 72 },
  { cx: 198, cy: 222, rot: -12 },
];
const SIZE: Record<Kind, [number, number]> = { bottle: [26, 66], can: [30, 50], box: [52, 40], jug: [40, 50] };
const NAME: Record<Kind, string> = { bottle: "botol", can: "kaleng", box: "kardus", jug: "jeriken" };

function kindsFor(code: string): { kinds: Kind[]; tint: string[] } {
  switch (code) {
    case "PET_BENING":
      return { kinds: ["bottle", "bottle", "bottle", "bottle"], tint: ["#e6f5f8", "#e6f5f8", "#e6f5f8", "#e6f5f8"] };
    case "PET_BERWARNA":
      return { kinds: ["bottle", "bottle", "bottle", "bottle"], tint: ["#8fd1b0", "#7fb2e0", "#c99a62", "#8fd1b0"] };
    case "HDPE":
      return { kinds: ["jug", "jug", "jug", "jug"], tint: ["#2f7fd0", "#2e8a57", "#f0f0ea", "#2f7fd0"] };
    case "KARDUS_KERTAS":
      return { kinds: ["box", "box", "box", "box"], tint: ["#c8935a", "#b98250", "#d6a46a", "#c08a55"] };
    case "LOGAM":
      return { kinds: ["can", "can", "can", "can"], tint: ["#c0392b", "#2e8a57", "#b9c2c6", "#2c64cf"] };
    default:
      return { kinds: ["bottle", "can", "box", "jug"], tint: ["#e6f5f8", "#c0392b", "#c8935a", "#2f7fd0"] };
  }
}

function Thing({ kind, tint }: { kind: Kind; tint: string }) {
  const [w, h] = SIZE[kind];
  if (kind === "bottle")
    return (
      <g>
        <rect x={-6} y={-h / 2 + 2} width={12} height={12} rx={3} fill={tint} stroke="#9cc7d2" strokeWidth=".8" />
        <rect x={-7} y={-h / 2 - 5} width={14} height={8} rx={2} fill="#2c64cf" />
        <rect x={-w / 2} y={-h / 2 + 12} width={w} height={h - 12} rx={9} fill={tint} fillOpacity=".92" stroke="#9cc7d2" strokeWidth=".8" />
        <rect x={-w / 2} y={0} width={w} height={12} fill="#7fb6c6" fillOpacity=".55" />
        <path d={`M${-w / 2 + 6} ${-h / 2 + 18}v${h - 26}`} stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".75" />
      </g>
    );
  if (kind === "can")
    return (
      <g>
        <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={4} fill={tint} />
        <rect x={-w / 2} y={-6} width={w} height={10} fill="#fff" fillOpacity=".35" />
        <ellipse cx={0} cy={-h / 2} rx={w / 2} ry={5} fill="#dfe4e6" stroke="#8d979d" strokeWidth=".8" />
        <path d={`M${-w / 2 + 5} ${-h / 2 + 8}v${h - 14}`} stroke="#fff" strokeWidth="2.5" strokeLinecap="round" opacity=".5" />
      </g>
    );
  if (kind === "box")
    return (
      <g>
        <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={2} fill={tint} />
        <path d={`M${-w / 2} ${-h / 2 + 10}h${w}M${-w / 2 + 14} ${-h / 2}v${h}`} stroke="#8f6237" strokeWidth="1" opacity=".6" />
        <rect x={-w / 2} y={-3} width={w} height={6} fill="#e9d8b6" opacity=".8" />
      </g>
    );
  return (
    <g>
      <rect x={-w / 2} y={-h / 2 + 6} width={w} height={h - 6} rx={8} fill={tint} />
      <rect x={4} y={-h / 2 + 12} width={w / 2 - 10} height={12} rx={4} fill="#000" opacity=".18" />
      <rect x={-w / 2 + 6} y={-h / 2 - 2} width={12} height={9} rx={2} fill="#f2a600" />
      <path d={`M${-w / 2 + 6} ${-h / 2 + 16}v${h - 26}`} stroke="#fff" strokeWidth="2.5" strokeLinecap="round" opacity=".45" />
    </g>
  );
}

function bbox(kind: Kind, o: Obj) {
  const [w, h] = SIZE[kind];
  const r = (o.rot * Math.PI) / 180;
  const bw = w * Math.abs(Math.cos(r)) + h * Math.abs(Math.sin(r)) + 8;
  const bh = w * Math.abs(Math.sin(r)) + h * Math.abs(Math.cos(r)) + 8;
  const x = clamp(o.cx - bw / 2, VX + 2, VX + VW - 2);
  const y = clamp(o.cy - bh / 2, VY + 2, VY + VH - 2);
  return { x, y, w: Math.min(bw, VX + VW - 2 - x), h: Math.min(bh, VY + VH - 2 - y) };
}

function Chip({ x, y, w, children, show, fill }: { x: number; y: number; w: number; children: ReactNode; show: number; fill: string }) {
  return (
    <g opacity={show} transform={`translate(${x + w / 2} ${y + 60}) scale(${0.86 + 0.14 * show}) translate(${-x - w / 2} ${-y - 60})`}>
      <rect x={x} y={y} width={w} height={58} rx={16} fill={fill} />
      <path d={`M${x + w / 2 + 24} ${y + 57}l10 12 10-12z`} fill={fill} />
      {children}
    </g>
  );
}

export function CameraScene({ items, className }: { items: CameraSceneItem[]; className?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  const [t, setT] = useState(5);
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
      acc += last ? Math.min(0.5, (now - last) / 1000) : 0;
      last = now;
      if (acc >= CYCLE) {
        acc -= CYCLE;
        cycle += 1;
        setN(cycle);
      }
      setT(acc);
      raf = requestAnimationFrame(loop);
    };
    const io = new IntersectionObserver(
      ([e]) => {
        visible = e.isIntersecting;
        if (visible) {
          last = 0;
          raf = requestAnimationFrame(loop);
        } else cancelAnimationFrame(raf);
      },
      { threshold: 0.25 },
    );
    setT(0);
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, []);

  const item = items[n % items.length];
  const { kinds, tint } = kindsFor(item.code);
  const out = 1 - seg(t, 6.7, CYCLE);
  const flash = t >= 0.5 && t < 0.9 ? 1 - seg(t, 0.5, 0.9) : 0;
  const scanning = t >= 0.9 && t <= 2.1;
  const scanY = VY + VH * ease(seg(t, 0.9, 2.1));
  const fill = ease(seg(t, 2.5, 3.5));
  const result = ease(seg(t, 3.7, 4.1)) * out;
  const chosen = item.auto ? 1 : ease(seg(t, 4.7, 5.1));
  const ray = scanning ? 0.5 : 0;
  const top = item.top.slice(0, 3);
  const pct = Math.round((top[0]?.p ?? 0) * 100);

  return (
    <svg
      ref={ref}
      viewBox="0 0 560 470"
      className={className}
      role="img"
      aria-label={item.auto ? `Kamera memotret karung dan menebak ${top[0]?.label.toLowerCase()} ${pct}%, jenis terpilih otomatis` : `Kamera ragu (${pct}%), operator memilih ${item.chosen.toLowerCase()}`}
    >
      <defs>
        <linearGradient id="cs-steel-top" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f4f6f7" />
          <stop offset=".45" stopColor="#c9d0d4" />
          <stop offset=".7" stopColor="#e3e7e9" />
          <stop offset="1" stopColor="#a9b2b8" />
        </linearGradient>
        <linearGradient id="cs-steel-front" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#9aa4aa" />
          <stop offset="1" stopColor="#6c767c" />
        </linearGradient>
        <linearGradient id="cs-pole" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#8c969c" />
          <stop offset=".35" stopColor="#e9edef" />
          <stop offset=".6" stopColor="#b7c0c5" />
          <stop offset="1" stopColor="#77818a" />
        </linearGradient>
        <linearGradient id="cs-housing" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2c3a3c" />
          <stop offset="1" stopColor="#141c1d" />
        </linearGradient>
        <linearGradient id="cs-view" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#dfe7e3" />
          <stop offset="1" stopColor="#b5c4be" />
        </linearGradient>
        <radialGradient id="cs-sack" cx=".38" cy=".38" r=".75">
          <stop offset="0" stopColor="#fbfbf6" />
          <stop offset=".6" stopColor="#e6e8dc" />
          <stop offset="1" stopColor="#b9bdac" />
        </radialGradient>
        <pattern id="cs-weave" width="5" height="5" patternUnits="userSpaceOnUse">
          <path d="M0 2.5h5M2.5 0v5" stroke="#9aa08a" strokeWidth=".55" opacity=".45" />
        </pattern>
        <pattern id="cs-diamond" width="14" height="10" patternUnits="userSpaceOnUse" patternTransform="skewX(-28)">
          <path d="M2 5 7 2.2 12 5 7 7.8Z" fill="#ffffff" opacity=".55" />
        </pattern>
        <filter id="cs-soft" x="-20%" y="-50%" width="140%" height="200%">
          <feGaussianBlur stdDeviation="7" />
        </filter>
        <clipPath id="cs-viewclip">
          <rect x={VX} y={VY} width={VW} height={VH} rx="12" />
        </clipPath>
        <clipPath id="cs-sackclip">
          <path d="M203 354C186 302 188 242 213 207c12-16 32-21 45-23h24c14 2 34 7 46 23 24 35 26 95 9 147-34 9-100 9-134 0Z" />
        </clipPath>
      </defs>

      {/* bayangan lantai */}
      <ellipse cx="300" cy="420" rx="240" ry="14" fill="#000" opacity=".26" filter="url(#cs-soft)" />

      {/* timbangan di belakang */}
      <g>
        <path d="M262 388h250v16H262z" fill="url(#cs-steel-front)" />
        <path d="M512 388l30-40v14l-30 42z" fill="#5f686d" />
        <path d="M262 388l46-40h234l-30 40z" fill="url(#cs-steel-top)" />
        <path d="M262 388l46-40h234l-30 40z" fill="url(#cs-diamond)" opacity=".6" />
        <path d="M262 388h250" stroke="#5f696e" strokeWidth="1.2" />
      </g>

      {/* karung di atas timbangan */}
      <g transform="translate(410 380) scale(.74) translate(-270 -354)">
        <ellipse cx="270" cy="356" rx="74" ry="8" fill="#000" opacity=".2" />
        <path d="M203 354C186 302 188 242 213 207c12-16 32-21 45-23h24c14 2 34 7 46 23 24 35 26 95 9 147-34 9-100 9-134 0Z" fill="url(#cs-sack)" />
        <g clipPath="url(#cs-sackclip)">
          <rect x="180" y="180" width="180" height="190" fill="url(#cs-weave)" />
          <path d="M190 246c50 10 110 10 160 0v14c-50 10-110 10-160 0z" fill="#076653" opacity=".85" />
        </g>
        <path d="M252 186c-3-14-8-24 0-34h32c8 10 3 20 0 34z" fill="#dcdfd0" />
        <rect x="249" y="168" width="42" height="8" rx="4" fill="#0c342c" />
        <path d="M250 154l-8-12 14 6 6-12 6 12 8-12 6 12 10-6-6 12z" fill="#e6e8dc" stroke="#c4c8b6" strokeWidth=".8" />
        <g transform="translate(236 280) rotate(-3)">
          <rect width="64" height="38" rx="4" fill="#ffffff" stroke="#cfd3c6" />
          <rect x="6" y="11" width="20" height="20" fill="#0c342c" />
          <rect x="9" y="14" width="6" height="6" fill="#ffffff" />
          <rect x="17" y="22" width="6" height="6" fill="#ffffff" />
          <rect x="31" y="13" width="27" height="3" rx="1" fill="#9aa39b" />
          <rect x="31" y="20" width="20" height="3" rx="1" fill="#9aa39b" />
          {/* tanda hasil pada label */}
          <g opacity={result} transform={`translate(62 2) scale(${0.6 + 0.4 * result})`}>
            <circle r="14" fill={chosen >= 1 ? "#e3ef26" : "#ffffff"} stroke="#0c342c" strokeWidth="2" />
            {chosen >= 1 ? (
              <path d="M-6 0l4 4 8-9" stroke="#0c342c" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            ) : (
              <text y="6" textAnchor="middle" fontSize="17" fontWeight="800" fill="#0c342c">
                ?
              </text>
            )}
          </g>
        </g>
      </g>

      {/* sorot kamera ke karung */}
      <path d="M248 150L370 262L370 360L248 250Z" fill="#e3ef26" opacity={ray * 0.22} />

      {/* tiang dan penjepit ponsel */}
      <rect x="152" y="380" width="16" height="34" rx="3" fill="url(#cs-pole)" />
      <ellipse cx="160" cy="416" rx="46" ry="8" fill="#2a3436" />
      <rect x="132" y="372" width="56" height="12" rx="4" fill="#2a3436" />

      {/* ponsel */}
      <rect x="70" y="36" width="180" height="344" rx="28" fill="url(#cs-housing)" />
      <rect x="70" y="36" width="180" height="344" rx="28" fill="none" stroke="#fff" strokeOpacity=".1" />
      <rect x="250" y="110" width="3" height="34" rx="1.5" fill="#1a2224" />
      <rect x="81" y="48" width="158" height="320" rx="20" fill="#0b1512" />
      <circle cx="160" cy="59" r="3.5" fill="#1d2a27" />

      {/* jendela kamera */}
      <g clipPath="url(#cs-viewclip)">
        <rect x={VX} y={VY} width={VW} height={VH} fill="url(#cs-view)" />
        <g opacity=".22">
          {OBJS.map((o, i) => (
            <g key={`bg${i}`} transform={`translate(${o.cx + 40} ${o.cy + 30}) rotate(${o.rot + 60}) scale(.8)`}>
              <Thing kind={kinds[(i + 1) % 4]} tint={tint[(i + 1) % 4]} />
            </g>
          ))}
        </g>
        {OBJS.map((o, i) => (
          <g key={i} transform={`translate(${o.cx} ${o.cy}) rotate(${o.rot})`}>
            <Thing kind={kinds[i]} tint={tint[i]} />
          </g>
        ))}
        <rect x={VX} y={VY} width={VW} height={VH} fill="#06231d" opacity={scanning ? 0.22 : 0} />
        {scanning ? (
          <>
            <rect x={VX} y={scanY - 16} width={VW} height={16} fill="#e3ef26" fillOpacity=".18" />
            <rect x={VX} y={scanY - 1.5} width={VW} height={3} fill="#e3ef26" />
          </>
        ) : null}
        {OBJS.map((o, i) => {
          const b = bbox(kinds[i], o);
          const a = ease(seg(t, 1.3 + i * 0.25, 1.6 + i * 0.25)) * out;
          const label = item.auto ? NAME[kinds[i]] : `${NAME[kinds[i]]}?`;
          return (
            <g key={`b${i}`} opacity={a}>
              <rect x={b.x} y={b.y} width={b.w} height={b.h} rx="5" fill="#e3ef26" fillOpacity=".1" stroke="#e3ef26" strokeWidth="2" />
              <rect x={b.x} y={b.y} width={label.length * 5.6 + 8} height="13" rx="4" fill="#e3ef26" />
              <text x={b.x + 4} y={b.y + 9.5} fontSize="9" fontWeight="700" fill="#0c342c">
                {label}
              </text>
            </g>
          );
        })}
        <rect x={VX} y={VY} width={VW} height={VH} fill="#fff" opacity={flash} />
      </g>

      {/* tebakan di layar */}
      <text x={VX} y="285" fontSize="10" fill="#8fa89d">
        Tebakan kamera
      </text>
      {top.map((x, i) => {
        const y = 302 + i * 24;
        const v = Math.round(x.p * 100 * fill);
        return (
          <g key={x.label}>
            <text x={VX} y={y} fontSize="10.5" fontWeight={i === 0 ? 700 : 400} fill={i === 0 ? "#ffffff" : "#b9d3c6"}>
              {x.label}
            </text>
            <text x={VX + VW} y={y} textAnchor="end" fontSize="10.5" fontWeight="700" fill="#ffffff">
              {fill > 0 ? `${v}%` : "…"}
            </text>
            <rect x={VX} y={y + 5} width={VW} height="4.5" rx="2.25" fill="#ffffff" fillOpacity=".14" />
            <rect x={VX} y={y + 5} width={Math.max(2, VW * x.p * fill)} height="4.5" rx="2.25" fill={i === 0 ? "#e3ef26" : "#8fb3a3"} />
          </g>
        );
      })}

      {/* hasil di samping karung */}
      {item.auto ? (
        <Chip x={292} y={86} w={232} show={result} fill="#e3ef26">
          <text x={308} y={109} fontSize="12" fill="#0c342c">
            Jenis terpilih otomatis
          </text>
          <text x={308} y={130} fontSize="15" fontWeight="700" fill="#0c342c">
            {top[0]?.label} {pct}%
          </text>
        </Chip>
      ) : (
        <Chip x={292} y={86} w={232} show={result} fill="#ffffff">
          <text x={308} y={109} fontSize="12" fill="#4a5b53">
            {chosen >= 1 ? "Kamera ragu, operator memilih" : `Kamera ragu, hanya ${pct}%`}
          </text>
          <text x={308} y={130} fontSize="15" fontWeight="700" fill="#0c342c">
            {chosen >= 1 ? item.chosen : "Menunggu operator"}
          </text>
        </Chip>
      )}
    </svg>
  );
}
