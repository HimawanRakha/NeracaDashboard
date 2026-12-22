/**
 * Swatch terrazzo: sidik visual sebuah batch/lot, dibangkitkan dari kode QR-nya seperti
 * lembaran plastik daur ulang ROBRIES — tiap kode menghasilkan pola serpihan yang sama setiap kali.
 */
const BASES: Record<string, { base: string; flakes: string[] }> = {
  PET_BENING: { base: "#eef3fa", flakes: ["#2c64cf", "#ffffff", "#9db8ea", "#181818"] },
  PET_BERWARNA: { base: "#e1f0e6", flakes: ["#2e8a57", "#2c64cf", "#ee8aa0", "#ffffff"] },
  HDPE: { base: "#f9e39a", flakes: ["#d9402f", "#2c64cf", "#181818", "#ffffff"] },
  KARDUS_KERTAS: { base: "#e6d6bd", flakes: ["#8a6a43", "#181818", "#ffffff", "#d9402f"] },
  LOGAM: { base: "#d9dadc", flakes: ["#181818", "#ffffff", "#2c64cf", "#8a8a85"] },
  LAINNYA: { base: "#f3d3da", flakes: ["#6a4bb5", "#f2be22", "#2c64cf", "#181818", "#ffffff"] },
};
const FALLBACK = { base: "#efefec", flakes: ["#d9402f", "#f2be22", "#2c64cf", "#181818", "#ffffff"] };

function hashSeed(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function prng(seed: number) {
  let s = seed || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

type Props = {
  seed: string;
  category?: string | null;
  className?: string;
  density?: number;
  assemble?: boolean;
  rounded?: boolean;
  width?: number;
  height?: number;
};

export function Terrazzo({ seed, category, className, density = 1, assemble = false, rounded = true, width = 100, height = 100 }: Props) {
  const theme = (category && BASES[category]) || FALLBACK;
  const rand = prng(hashSeed(seed));
  const count = Math.round(((width * height) / 10000) * 60 * density);
  const flakes = Array.from({ length: count }, (_, i) => {
    const cx = rand() * width;
    const cy = rand() * height;
    const r = 1.2 + rand() ** 2 * 6.5;
    const sides = 4 + Math.floor(rand() * 3);
    const rot = rand() * Math.PI * 2;
    const pts = Array.from({ length: sides }, (_, k) => {
      const a = rot + (k / sides) * Math.PI * 2 + (rand() - 0.5) * 0.9;
      const rr = r * (0.55 + rand() * 0.6);
      return `${(cx + Math.cos(a) * rr).toFixed(2)},${(cy + Math.sin(a) * rr).toFixed(2)}`;
    }).join(" ");
    const color = theme.flakes[Math.floor(rand() * theme.flakes.length)];
    return { pts, color, i };
  });
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="xMidYMid slice"
      className={[className, assemble ? "terrazzo-assemble" : ""].filter(Boolean).join(" ")}
      aria-hidden="true"
      focusable="false"
    >
      <rect width={width} height={height} fill={theme.base} rx={rounded ? Math.min(width, height) * 0.06 : 0} />
      <g clipPath={undefined}>
        {flakes.map((f) => (
          <polygon key={f.i} points={f.pts} fill={f.color} data-flake="" style={assemble ? ({ ["--i" as string]: f.i } as React.CSSProperties) : undefined} />
        ))}
      </g>
    </svg>
  );
}
