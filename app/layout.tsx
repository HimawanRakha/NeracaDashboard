import type { Metadata, Viewport } from "next";
import { Rubik } from "next/font/google";
import "./globals.css";

const rubik = Rubik({ subsets: ["latin"], weight: ["300", "400", "500", "600", "700"], variable: "--font-rubik", display: "swap" });

export const metadata: Metadata = {
  title: { default: "NERACA", template: "%s — NERACA" },
  description: "Neraca massa dan paspor material sampah daur ulang: setiap kilogram ditimbang di kedua ujung serah terima.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#ffffff" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={rubik.variable}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
