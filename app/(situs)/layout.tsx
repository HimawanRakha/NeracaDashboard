import { SiteFooter } from "@/components/site/footer";
import { SiteHeader } from "@/components/site/header";
import { homeFor } from "@/lib/access";
import { getSessionUser } from "@/lib/auth";
import { hasSampleData } from "@/lib/live";

export const dynamic = "force-dynamic";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [user, sample] = await Promise.all([getSessionUser(), hasSampleData()]);
  return (
    <>
      <SiteHeader appHref={user ? homeFor(user.role) : null} />
      <main id="isi">{children}</main>
      <SiteFooter sample={sample} />
    </>
  );
}
