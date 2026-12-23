/*
 * Empat ilustrasi kecil beranimasi untuk kartu fitur beranda. Animasinya CSS murni
 * (kelas fa-* di globals.css). Gaya dasar tiap elemen sama dengan keadaan akhirnya,
 * jadi saat gerak dikurangi gambar tetap lengkap dan diam.
 */

const INK = "#0c342c";
const LIME = "#e3ef26";
const MINT = "#e2fbce";

/** Karung jatuh ke timbangan, angka berayun lalu terkunci, lampu stabil menyala. */
export function ScaleAnim({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 160" className={className} aria-hidden="true">
      <ellipse cx="112" cy="140" rx="84" ry="6" fill="#000" opacity=".22" />
      <g className="fa-plat">
        <path d="M34 126h150v9H34z" fill="#7f8b8f" />
        <path d="M34 126l22-18h150l-22 18z" fill="#d7dde0" />
        <path d="M184 126l22-18v8l-22 19z" fill="#64707a" />
      </g>
      <rect x="196" y="40" width="6" height="74" rx="2" fill="#a9b3b8" />
      <rect x="168" y="18" width="62" height="34" rx="7" fill="#1a2426" />
      <rect x="173" y="23" width="52" height="19" rx="3" fill="#060c08" />
      <text className="fa-lcd-0" x="221" y="37.5" textAnchor="end" fontSize="13" fontWeight="700" fill={LIME} fontFamily="ui-monospace, monospace">
        0,00
      </text>
      <text className="fa-lcd-1" x="221" y="37.5" textAnchor="end" fontSize="13" fontWeight="700" fill={LIME} fontFamily="ui-monospace, monospace">
        13,18
      </text>
      <text className="fa-lcd-2" x="221" y="37.5" textAnchor="end" fontSize="13" fontWeight="700" fill={LIME} fontFamily="ui-monospace, monospace">
        12,20
      </text>
      <text className="fa-lcd-3" x="221" y="37.5" textAnchor="end" fontSize="13" fontWeight="700" fill={LIME} fontFamily="ui-monospace, monospace">
        12,43
      </text>
      <circle className="fa-stable" cx="176" cy="47" r="2.4" fill={LIME} />
      <g className="fa-sack">
        <path d="M86 116c-7-22-6-46 6-60 5-6 13-8 18-9h10c6 1 14 3 19 9 11 14 12 38 5 60-14 4-44 4-58 0Z" fill="#eef0e6" />
        <path d="M84 76c18 4 44 4 62 0v7c-18 4-44 4-62 0z" fill="#076653" />
        <path d="M104 48c-2-6-3-10 0-14h22c3 4 2 8 0 14z" fill="#dfe2d4" />
        <rect x="103" y="40" width="24" height="5" rx="2.5" fill={INK} />
        <rect x="101" y="92" width="28" height="16" rx="2" fill="#fff" stroke="#cfd3c6" strokeWidth=".8" />
        <rect x="104" y="95" width="9" height="9" fill={INK} />
      </g>
    </svg>
  );
}

/** Jendela kamera memindai botol, lalu label jenis muncul dengan tanda centang. */
export function CameraAnim({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 160" className={className} aria-hidden="true">
      <rect x="62" y="8" width="116" height="146" rx="18" fill="#1a2426" />
      <rect x="69" y="16" width="102" height="130" rx="12" fill="#2c4b42" />
      <defs>
        <clipPath id="fa-cam-screen">
          <rect x="69" y="16" width="102" height="130" rx="12" />
        </clipPath>
      </defs>
      <g clipPath="url(#fa-cam-screen)">
        {/* botol */}
        <g transform="translate(120 86) rotate(-28)">
          <rect x="-7" y="-52" width="14" height="9" rx="2.5" fill="#2c64cf" />
          <path d="M-6-43h12v8c8 5 12 11 12 20v48c0 6-4 10-10 10h-16c-6 0-10-4-10-10v-48c0-9 4-15 12-20z" fill="#d9f0f6" opacity=".9" />
          <path d="M-18 0h36v12h-36z" fill="#9ccbd8" opacity=".8" />
          <path d="M-12-20v50" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".7" />
        </g>
        <rect className="fa-scan" x="69" y="24" width="102" height="2.5" fill={LIME} />
        <rect className="fa-scan-glow" x="69" y="8" width="102" height="16" fill={LIME} fillOpacity=".16" />
      </g>
      <g className="fa-frame" stroke={LIME} strokeWidth="3" fill="none" strokeLinecap="round">
        <path d="M84 40v-10h10M146 30h10v10M156 122v10h-10M94 132H84v-10" />
      </g>
      <g className="fa-tag">
        <rect x="16" y="104" width="104" height="26" rx="13" fill={LIME} />
        <text x="68" y="121" textAnchor="middle" fontSize="11.5" fontWeight="700" fill={INK}>
          PET bening 93%
        </text>
      </g>
      <g className="fa-check">
        <circle cx="186" cy="34" r="14" fill={LIME} />
        <path d="M179 34l5 5 9-10" stroke={INK} strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  );
}

const ROUTE = "M28 128 C 70 128, 64 88, 104 86 S 150 60, 186 46";

/** Rute di peta tergambar dari pembeli ke TPS, truk mengikuti, lalu penanda toko memantul. */
export function PickupAnim({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 160" className={className} aria-hidden="true">
      <g stroke="#2c4b42" strokeWidth="7" strokeLinecap="round">
        <path d="M0 112h240M0 62h240M58 0v160M146 0v160M206 0l-40 160" />
      </g>
      <g stroke="#3b5d53" strokeWidth="2">
        <path d="M0 30h240M0 146h240M100 0v160M22 0v160" />
      </g>
      <path d={ROUTE} fill="none" stroke={LIME} strokeOpacity=".25" strokeWidth="5" strokeLinecap="round" strokeDasharray="2 8" />
      <path className="fa-route" d={ROUTE} pathLength={100} fill="none" stroke={LIME} strokeWidth="5" strokeLinecap="round" />
      <g className="fa-truck" style={{ offsetPath: `path('${ROUTE}')`, offsetRotate: "0deg" }}>
        <g transform="translate(-13 -11)">
          <rect x="0" y="2" width="16" height="13" rx="2" fill="#fff" />
          <path d="M16 6h6l4 4v5H16z" fill="#fff" />
          <rect x="18" y="7" width="4" height="3" fill="#2c4b42" />
          <circle cx="5" cy="17" r="3" fill={INK} stroke="#fff" strokeWidth="1.5" />
          <circle cx="20" cy="17" r="3" fill={INK} stroke="#fff" strokeWidth="1.5" />
        </g>
      </g>
      <circle cx="28" cy="128" r="6" fill="#fff" />
      <circle cx="28" cy="128" r="3" fill={INK} />
      <g className="fa-pin">
        <path d="M186 50c-11-12-18-21-18-29a18 18 0 0 1 36 0c0 8-7 17-18 29Z" fill={LIME} />
        <circle cx="186" cy="21" r="7" fill={INK} />
      </g>
      <g className="fa-pin-label">
        <rect x="124" y="2" width="44" height="18" rx="6" fill="#fff" />
        <text x="146" y="15" textAnchor="middle" fontSize="10" fontWeight="700" fill={INK}>
          81 kg
        </text>
      </g>
    </svg>
  );
}

/** Karung ditimbang ulang di kasir, struk keluar, lalu cap lunas sesuai berat akhir. */
export function PayAnim({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 160" className={className} aria-hidden="true">
      <rect x="44" y="96" width="152" height="40" rx="10" fill="#1a2426" />
      <rect x="64" y="92" width="112" height="8" rx="3" fill="#060c08" />
      <defs>
        <clipPath id="fa-pay-slot">
          <rect x="60" y="0" width="120" height="96" />
        </clipPath>
      </defs>
      <g clipPath="url(#fa-pay-slot)">
        <g className="fa-receipt">
          <path d="M72 12h96v84H72z" fill="#fbfcf8" />
          <path d="M72 12l8-5 8 5 8-5 8 5 8-5 8 5 8-5 8 5 8-5 8 5 8-5 8 5" fill="#fbfcf8" />
          <rect x="82" y="22" width="40" height="5" rx="2" fill="#b9c2bb" />
          <text x="82" y="44" fontSize="10" fill="#4a5b53">
            Berat akhir
          </text>
          <text x="158" y="44" textAnchor="end" fontSize="10.5" fontWeight="700" fill={INK}>
            12,43 kg
          </text>
          <text x="82" y="60" fontSize="10" fill="#4a5b53">
            Harga/kg
          </text>
          <text x="158" y="60" textAnchor="end" fontSize="10.5" fontWeight="700" fill={INK}>
            5.050
          </text>
          <path d="M82 68h76" stroke="#cfd3c6" strokeDasharray="3 3" />
          <text x="82" y="84" fontSize="11" fontWeight="700" fill={INK}>
            Total
          </text>
          <text x="158" y="84" textAnchor="end" fontSize="12" fontWeight="800" fill={INK}>
            Rp62.772
          </text>
        </g>
      </g>
      <circle cx="64" cy="116" r="4" fill="#3b5d53" />
      <circle cx="78" cy="116" r="4" fill="#3b5d53" />
      <rect x="140" y="110" width="44" height="12" rx="6" fill={MINT} opacity=".25" />
      <g transform="rotate(-12 186 70)">
        <g className="fa-stamp">
          <circle cx="186" cy="70" r="24" fill="none" stroke={LIME} strokeWidth="3" />
          <circle cx="186" cy="70" r="19" fill={LIME} />
          <path d="M176 70l7 7 12-14" stroke={INK} strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      </g>
    </svg>
  );
}
