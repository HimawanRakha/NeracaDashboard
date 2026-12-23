"use client";

import { useEffect, useState, type ReactNode } from "react";

/** Header beranda: transparan di atas foto pembuka, putih setelah digulir melewatinya. */
export function HeaderShell({ children }: { children: ReactNode }) {
  const [solid, setSolid] = useState(false);
  useEffect(() => {
    const on = () => setSolid(window.scrollY > window.innerHeight * 0.55);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <header data-solid={solid} className="group fixed inset-x-0 top-0 z-50 transition-[background-color,box-shadow] duration-300 data-[solid=true]:bg-paper/92 data-[solid=true]:shadow-[0_1px_0_#dde5d8] data-[solid=true]:backdrop-blur-md">
      {children}
    </header>
  );
}
