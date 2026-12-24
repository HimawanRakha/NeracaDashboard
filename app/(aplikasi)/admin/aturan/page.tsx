import type { Metadata } from "next";
import { RulesForm } from "@/components/admin/rules-form";
import { AppHead, Section } from "@/components/app/app-head";
import { Tag } from "@/components/ui/bits";
import { dateTime } from "@/lib/format";
import { rulesView } from "@/lib/rules-admin";

export const metadata: Metadata = { title: "Aturan sistem" };

export default async function Page() {
  const v = await rulesView();
  return (
    <>
      <AppHead title="Aturan sistem">Angka awal mengikuti rancangan, lalu disepakati bersama dinas</AppHead>
      <RulesForm key={v.history[0]?.id ?? 0} rules={v.rules} tolerance={v.tolerance} />
      <Section title="Riwayat perubahan" className="pt-16">
        <ul className="border-t border-line">{v.history.map((h) => <li key={h.id} className="grid grid-cols-[52px_minmax(0,1fr)_auto] items-center gap-4 border-b border-line py-3.5"><b className="num text-[17px]">v{h.id}</b><span className="min-w-0"><span className="block font-medium">{h.note ?? "Aturan awal"}</span><span className="block text-[14.5px] text-slate">{h.by}, {dateTime(h.at)}</span></span>{h.active ? <Tag tone="hijau">Berlaku</Tag> : null}</li>)}</ul>
      </Section>
    </>
  );
}
