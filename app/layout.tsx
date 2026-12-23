import type { Metadata, Viewport } from "next";
import { Rubik } from "next/font/google";
import "./globals.css";

const rubik = Rubik({ subsets: ["latin"], weight: ["300", "400", "500", "600", "700", "800"], variable: "--font-rubik", display: "swap" });

export const metadata: Metadata = {
  title: { default: "CycleSale", template: "%s — CycleSale" },
  description: "CycleSale: pasar sampah terpilah dari TPS3R dan bank sampah. Setiap karung ditimbang timbangan pintar dan dicek kamera.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#ffffff" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={rubik.variable}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
