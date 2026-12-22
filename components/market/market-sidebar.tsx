import { Suspense } from "react";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { SELLABLE } from "@/lib/market/orders";
import { SidebarNav } from "./sidebar-nav";

/** Sidebar pasar (layar lebar): menu belanja, jenis material dengan jumlah karung, dan menu akun. */
export async function MarketSidebar() {
  const user = await getSessionUser();
  const since = new Date(Date.now() - 3 * 24 * 3600 * 1000);
  const [byCat, fresh, cartCount] = await Promise.all([
    prisma.batch.groupBy({ by: ["categoryCode"], where: SELLABLE, _count: { _all: true } }),
    prisma.batch.count({ where: { ...SELLABLE, listedAt: { gte: since } } }),
    user?.role === "BUYER" ? prisma.cartItem.count({ where: { userId: user.id } }) : Promise.resolve(0),
  ]);
  const counts = Object.fromEntries(byCat.map((r) => [r.categoryCode, r._count._all]));
  return (
    <aside aria-label="Menu pasar" className="no-print sticky top-[73px] hidden h-[calc(100dvh-73px)] w-[248px] shrink-0 border-r border-line lg:block">
      <Suspense fallback={null}>
        <SidebarNav role={user?.role ?? null} hasOrigin={user?.role === "BUYER" && !!user.unitId} cartCount={cartCount} fresh={fresh} counts={counts} />
      </Suspense>
    </aside>
  );
}
