import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Dockerfile memakai keluaran mandiri; di laptop "npm start" memakai keluaran biasa.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  // Paket native dijalankan di server Node, tidak ikut dibundel.
  serverExternalPackages: ["onnxruntime-node", "sharp", "bcryptjs", "@prisma/client"],
  // Di Vercel, model lokal (CLIP) tidak dipakai: onnxruntime-node saja hampir 300 MB, lebih dari batas satu fungsi.
  // Tanpa berkas model, penilaian foto langsung memakai Gemini lalu petugas.
  ...(process.env.VERCEL
    ? { outputFileTracingExcludes: { "*": ["node_modules/onnxruntime-node/**", "node_modules/onnxruntime-common/**", "models/**"] } }
    : {}),
  experimental: {
    serverActions: { bodySizeLimit: "10mb" },
  },
  typedRoutes: false,
  // Penanda dev disembunyikan supaya tidak menutupi menu saat demo; galat tetap tampil.
  devIndicators: false,
  poweredByHeader: false,
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        // Kamera untuk memindai QR dan memotret sampel, lokasi untuk titik gudang. Izin lain tidak dipakai.
        { key: "Permissions-Policy", value: "camera=(self), geolocation=(self), microphone=(), payment=(), usb=()" },
      ],
    }];
  },
  // "next dev" memakai Turbopack, jadi bagian webpack hanya dipasang saat merakit versi produksi.
  ...(process.env.NODE_ENV === "production"
    ? {
        webpack(config: { module: { rules: unknown[] } }) {
          config.module.rules.push({ test: /next[\\/]dist[\\/]compiled[\\/]react-dom[\\/]cjs[\\/]react-dom-client\.production\.js$/, use: [path.resolve("tools/perbaiki-hidrasi.cjs")] });
          return config;
        },
      }
    : {}),
};

export default nextConfig;
