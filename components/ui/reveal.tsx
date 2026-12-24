"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";

/** Muncul pelan saat masuk layar. Tanpa JavaScript atau dengan gerak dikurangi, isi langsung terlihat. */
export function Reveal({ children, className, delay = 0, as: As = "div" }: { children: React.ReactNode; className?: string; delay?: number; as?: "div" | "li" | "section" | "span" }) {
  const ref = useRef<HTMLElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setShown(true); io.disconnect(); } }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <As ref={ref as never} data-tampil={shown ? "1" : "0"} style={{ "--jeda": `${delay}ms` } as React.CSSProperties} className={cn("reveal", className)}>{children}</As>;
}

/** Angka menghitung naik saat pertama terlihat. Nilai akhirnya sudah ada di HTML untuk pembaca layar. */
export function CountUp({ value, digits = 0, suffix = "", className }: { value: number; digits?: number; suffix?: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const fmt = (n: number) => n.toLocaleString("id-ID", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const [text, setText] = useState(fmt(value));
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setText(fmt(value)); return; }
    let raf = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const t0 = performance.now();
      const tick = (t: number) => {
        const p = Math.min(1, (t - t0) / 1100);
        setText(fmt(value * (1 - Math.pow(1 - p, 4))));
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }, { threshold: 0.4 });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, digits]);
  return <span ref={ref} className={cn("num", className)}><span aria-hidden>{text}{suffix}</span><span className="sr-only">{fmt(value)}{suffix}</span></span>;
}
