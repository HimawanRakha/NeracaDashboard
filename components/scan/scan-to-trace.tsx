"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ScanLine } from "lucide-react";
import { normalizeResi } from "@/lib/resi";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { QrScanner } from "./qr-scanner";

export function ScanToTrace({ base = "/lacak" }: { base?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="garis" size="l" icon={ScanLine} onClick={() => setOpen(true)}>Pindai dengan kamera</Button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Arahkan ke QR resi">
        <QrScanner onCode={(t) => { const c = normalizeResi(t); if (c) { setOpen(false); router.push(`${base}/${c}`); } else toast("QR ini bukan resi CycleSale.", { kind: "galat" }); }} />
      </Sheet>
    </>
  );
}
