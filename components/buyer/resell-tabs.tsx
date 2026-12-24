"use client";

import { usePathname } from "next/navigation";
import { TabNav } from "@/components/app/tab-nav";

const BASE = "/beli/jual-lagi";
/** Menu kedua khusus pengepul: menjual lagi barang yang sudah dibeli. */
export function ResellTabs({ waiting, ready }: { waiting: number; ready: number }) {
  const key = usePathname().slice(BASE.length + 1).split("/")[0] || "stok";
  return (
    <TabNav label="Jual lagi" current={key} className="pb-7" items={[
      { key: "stok", href: `${BASE}/stok`, label: "Stok saya" },
      { key: "pesanan", href: `${BASE}/pesanan`, label: "Pesanan masuk", count: waiting, urgent: true },
      { key: "kirim", href: `${BASE}/kirim`, label: "Kirim", count: ready },
      { key: "catat", href: `${BASE}/catat`, label: "Beli dari luar" },
      { key: "laporan", href: `${BASE}/laporan`, label: "Laporan" },
    ]} />
  );
}
