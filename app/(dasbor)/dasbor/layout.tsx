import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { DASHBOARD_NAV, ROLE_LABEL } from "@/lib/access";
import { prisma } from "@/lib/db";
import { TopNav } from "@/components/layout/top-nav";
import { logoutAction } from "@/app/login/actions";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const unit = user.unitId ? await prisma.unit.findUnique({ where: { id: user.unitId }, select: { name: true } }) : null;
  const items = DASHBOARD_NAV.filter((n) => n.roles.includes(user.role)).map(({ href, label }) => ({ href, label }));
  // Jalan pulang ke aplikasi utama: kasir untuk operator, daftar toko untuk yang lain.
  const extra = user.role === "OPERATOR" ? { href: "/kasir", label: "Kasir" } : { href: "/pasar", label: "Pasar" };
  return (
    <>
      <TopNav items={items} userName={user.name} roleLabel={ROLE_LABEL[user.role]} unitName={unit?.name} logout={logoutAction} extra={extra} />
      <main className="mx-auto w-full max-w-[1320px] px-5 pb-20 md:px-8">{children}</main>
    </>
  );
}
