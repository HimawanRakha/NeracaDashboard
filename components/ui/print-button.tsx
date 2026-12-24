"use client";

import { Printer } from "lucide-react";
import { Button, ButtonLink } from "./button";

/** Dengan href: membuka halaman cetak. Tanpa href: mencetak halaman ini. */
export function PrintButton({ href, label = "Cetak label" }: { href?: string; label?: string }) {
  if (href) return <ButtonLink href={href} variant="garis" icon={Printer}>{label}</ButtonLink>;
  return <Button icon={Printer} onClick={() => window.print()}>{label}</Button>;
}
