import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { Toaster } from "@/components/ui/toast";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.AUTH_URL || "http://localhost:3000"),
  title: { default: "CycleSale: jual beli sampah terpilah dengan jejak yang bisa dicek", template: "%s | CycleSale" },
  description: "CycleSale menghubungkan bank sampah dan TPS3R dengan pengepul dan recycler lewat stok per jenis. Setiap kiriman membawa satu resi QR.",
  openGraph: { type: "website", locale: "id_ID", siteName: "CycleSale", images: [{ url: "/brand/bagikan.jpg", width: 1200, height: 630, alt: "Ilustrasi bank sampah CycleSale dengan stok siap kirim" }] },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#ffffff" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={jakarta.variable}>
      <body className="min-h-dvh">{children}<Toaster /></body>
    </html>
  );
}
