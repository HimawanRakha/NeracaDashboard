import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { SiteHeader } from "@/components/market/site-header";

/** Tinggal halaman cetak label; header sama dengan kasir. */
export default async function OperatorLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return (
    <div className="flex min-h-dvh flex-col bg-paper">
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col px-4 pb-24 md:pb-10">{children}</main>
    </div>
  );
}
