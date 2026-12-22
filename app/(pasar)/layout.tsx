import { SiteHeader } from "@/components/market/site-header";
import { MarketSidebar } from "@/components/market/market-sidebar";

export default function PasarLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-paper">
      <SiteHeader withSidebar />
      <div className="flex flex-1">
        <MarketSidebar />
        <div className="flex min-w-0 flex-1 flex-col pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-0">{children}</div>
      </div>
    </div>
  );
}
