import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ROLE_LABEL, type RoleName } from "@/lib/access";
import { logoutAction } from "@/app/login/actions";
import { SiteNav, type NavUser } from "./site-nav";

/** Header pasar dengan jumlah keranjang (pembeli) atau pesanan baru (kasir). */
export async function SiteHeader({ withSidebar = false }: { withSidebar?: boolean }) {
  const user = await getSessionUser();
  let nav: NavUser = null;
  let cartCount = 0;
  let incoming = 0;
  if (user) {
    const unit = user.unitId ? await prisma.unit.findUnique({ where: { id: user.unitId }, select: { name: true } }) : null;
    nav = { name: user.name, role: user.role, roleLabel: ROLE_LABEL[user.role as RoleName], unitName: unit?.name ?? null };
    if (user.role === "BUYER") cartCount = await prisma.cartItem.count({ where: { userId: user.id } });
    if (user.role === "OPERATOR" && user.unitId) incoming = await prisma.order.count({ where: { sellerUnitId: user.unitId, status: "MENUNGGU" } });
  }
  return <SiteNav user={nav} cartCount={cartCount} incoming={incoming} logout={logoutAction} withSidebar={withSidebar} />;
}
