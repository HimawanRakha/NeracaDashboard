import type { Metadata } from "next";
import { History } from "lucide-react";
import { AuditRows, ChainCheck } from "@/components/admin/audit-view";
import { AppHead } from "@/components/app/app-head";
import { TabNav } from "@/components/app/tab-nav";
import { Empty } from "@/components/ui/bits";
import { ButtonLink } from "@/components/ui/button";
import { AUDIT_GROUPS, auditList } from "@/lib/audit-list";

export const metadata: Metadata = { title: "Jejak perubahan" };

export default async function Page({ searchParams }: { searchParams: Promise<{ jenis?: string; sebelum?: string }> }) {
  const sp = await searchParams;
  const group = AUDIT_GROUPS.some(([k]) => k === sp.jenis) ? sp.jenis! : "";
  const before = sp.sebelum && /^\d{1,18}$/.test(sp.sebelum) ? BigInt(sp.sebelum) : null;
  const { rows, more } = await auditList({ group, before });
  const href = (g: string, id?: string) => { const p = new URLSearchParams({ ...(g ? { jenis: g } : {}), ...(id ? { sebelum: id } : {}) }).toString(); return `/admin/audit${p ? `?${p}` : ""}`; };
  return (
    <>
      <AppHead title="Jejak perubahan">Catatan yang salah dikoreksi dengan alasan, tidak pernah dihapus</AppHead>
      <ChainCheck />
      <TabNav label="Kelompok jejak" current={group} className="pb-5" items={AUDIT_GROUPS.map(([key, label]) => ({ key, label, href: href(key) }))} />
      {rows.length ? <AuditRows rows={rows} /> : <Empty icon={History} title="Belum ada jejak di kelompok ini" />}
      <div className="flex gap-2.5 pt-6">{before ? <ButtonLink href={href(group)} variant="halus">Terbaru</ButtonLink> : null}{more ? <ButtonLink href={href(group, rows[rows.length - 1].id)} variant="halus" arrow>Lebih lama</ButtonLink> : null}</div>
    </>
  );
}
