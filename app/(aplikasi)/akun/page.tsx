import type { Metadata } from "next";
import { ExternalLink, LogOut } from "lucide-react";
import { logoutAction } from "@/app/(situs)/masuk/actions";
import { PasswordForm, UnitForm } from "@/components/app/account-forms";
import { AppHead, Section } from "@/components/app/app-head";
import { Note, Tag, VerifiedMark } from "@/components/ui/bits";
import { Button, ButtonLink } from "@/components/ui/button";
import { SELLER_ROLES } from "@/lib/access";
import { prisma } from "@/lib/db";
import { relative } from "@/lib/format";
import { ROLE_LABEL, UNIT_STATUS_LABEL, UNIT_TYPE_LABEL } from "@/lib/labels";
import { pageUser } from "@/lib/page-user";
import { isQuickAccount } from "@/lib/quick-login";

export const metadata: Metadata = { title: "Akun" };

export default async function Page() {
  const user = await pageUser();
  const unit = user.unitId ? await prisma.unit.findUnique({ where: { id: user.unitId }, include: { stations: { where: { active: true }, orderBy: { id: "asc" } } } }) : null;
  const seller = SELLER_ROLES.includes(user.role);
  return (
    <>
      <AppHead title={unit?.name ?? user.name} action={unit && seller && unit.status === "AKTIF" ? <ButtonLink href={`/pemasok/${unit.code}`} variant="garis" size="l" icon={ExternalLink}>Halaman publik</ButtonLink> : null}>
        <span className="flex flex-wrap items-center gap-2"><span>{unit ? `${UNIT_TYPE_LABEL[unit.type]}, ${unit.district}` : ROLE_LABEL[user.role]}</span><VerifiedMark verified={Boolean(unit?.verifiedAt)} /><span className="num text-[15px]">{unit?.code}</span></span>
      </AppHead>
      {unit && unit.status !== "AKTIF" ? <Note kind={unit.status === "MENUNGGU" ? "info" : "awas"} className="mb-10">{UNIT_STATUS_LABEL[unit.status]}. {unit.status === "MENUNGGU" ? (seller ? "Setoran sudah bisa dicatat. Stok tampil di pasar setelah admin memeriksa data lembaga." : "Data daerah terbuka setelah admin memeriksa instansi ini.") : unit.verifyNote}</Note> : null}
      {unit ? <Section title="Profil lembaga"><UnitForm unit={{ about: unit.about, openHours: unit.openHours, phone: unit.phone, address: unit.address }} seller={seller} /></Section> : null}
      {unit?.stations.length ? (
        <Section title="Timbangan" className="pt-14">
          <ul className="border-t border-line">{unit.stations.map((s) => { const on = s.lastSeenAt && Date.now() - s.lastSeenAt.getTime() < 90_000; return <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line py-4"><span className="min-w-0 flex-1"><b className="font-semibold">{s.name}</b><span className="num block text-[14.5px] text-slate">{s.id}, terakhir terlihat {relative(s.lastSeenAt)}</span></span>{s.hasMoisture ? <Tag tone="biru">Sensor kadar air</Tag> : null}<Tag tone={on ? "hijau" : "abu"}>{on ? "Tersambung" : "Mati"}</Tag></li>; })}</ul>
        </Section>
      ) : null}
      <Section title="Masuk sebagai" className="pt-14"><p className="pb-6">{user.name}<span className="block text-[15px] text-slate">{user.email}</span></p><PasswordForm locked={isQuickAccount(user.email)} /></Section>
      <form action={logoutAction} className="pt-14"><Button type="submit" size="l" variant="halus" icon={LogOut}>Keluar</Button></form>
    </>
  );
}
