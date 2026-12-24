import type { Metadata } from "next";
import { AppShell } from "@/components/app/app-shell";
import { appFor, navFor } from "@/lib/access";
import { badgesFor } from "@/lib/badges";
import { prisma } from "@/lib/db";
import { ROLE_LABEL } from "@/lib/labels";
import { pageUser } from "@/lib/page-user";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false } };

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await pageUser();
  const [unit, badges] = await Promise.all([user.unitId ? prisma.unit.findUnique({ where: { id: user.unitId }, select: { name: true } }) : null, badgesFor(user)]);
  return <AppShell nav={navFor(appFor(user.role), user.role)} badges={badges} account={{ name: user.name, unit: unit?.name ?? user.name, role: ROLE_LABEL[user.role] }}>{children}</AppShell>;
}
