"use client";

import { useEffect, useRef, useState } from "react";
import { RefreshCw, Smartphone, Wifi } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { toastError } from "@/components/ui/toast";
import { api } from "@/lib/api-client";

type Link = { url: string; until: string; lan: boolean; svg: string };

/** QR supaya HP menjadi kamera. Tertutup sendiri begitu foto pertama dari HP masuk. */
export function PhoneLink({ open, onClose, ensure }: { open: boolean; onClose: () => void; ensure: () => Promise<{ id: string }> }) {
  const [link, setLink] = useState<Link | null>(null);
  const [old, setOld] = useState(false);
  const get = useRef<() => Promise<void>>(async () => {});
  get.current = async () => { setOld(false); try { const c = await ensure(); setLink(await api<Link>(`/mutu/${c.id}/hp`, { method: "POST" })); } catch (e) { toastError(e); onClose(); } };
  useEffect(() => { if (open) { setLink(null); void get.current(); } }, [open]);
  useEffect(() => { if (!link) return; const t = setTimeout(() => setOld(true), Math.max(0, Date.parse(link.until) - Date.now())); return () => clearTimeout(t); }, [link]);
  return (
    <Sheet open={open} onClose={onClose} title="Pakai HP sebagai kamera">
      <div className="flex flex-col items-center gap-6 pb-2 text-center">
        <div className="relative grid size-64 place-items-center rounded-[32px] bg-mist p-7">
          {link ? <div role="img" aria-label="QR untuk membuka kamera di HP" className={old ? "size-full opacity-10" : "size-full"} dangerouslySetInnerHTML={{ __html: link.svg.replace("<svg", '<svg style="width:100%;height:100%"') }} /> : <span className="size-full animate-pulse rounded-2xl bg-ghost" />}
          {old ? <Button className="absolute" icon={RefreshCw} onClick={() => void get.current()}>QR baru</Button> : null}
        </div>
        <ul className="flex flex-col gap-3 text-left text-[16px]">
          <li className="flex items-center gap-3"><Smartphone className="size-5 shrink-0 text-leaf" aria-hidden />Pindai dengan kamera HP</li>
          {link?.lan ? <li className="flex items-center gap-3"><Wifi className="size-5 shrink-0 text-leaf" aria-hidden />HP dan komputer di Wi-Fi yang sama</li> : null}
        </ul>
        <p role="status" className="flex items-center gap-2.5 font-semibold"><span aria-hidden className="size-2.5 animate-denyut rounded-full bg-brand" />Menunggu foto dari HP</p>
        {link ? <p className="num max-w-full text-[13.5px] break-all text-slate select-all">{link.url}</p> : null}
      </div>
    </Sheet>
  );
}
