"use client";

import dynamic from "next/dynamic";

/** Leaflet butuh peramban, jadi petanya baru dimuat di sana. */
export const PinMapLazy = dynamic(() => import("./pin-map").then((m) => m.PinMap), { ssr: false, loading: () => <div className="h-[260px] animate-pulse rounded-[28px] bg-mist" /> });
