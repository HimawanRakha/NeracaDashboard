"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDeferredValue, useMemo, useState } from "react";
import { ChevronRight, Search, UserPlus, Users } from "lucide-react";
import type { CustomerRow } from "@/lib/customers";
import { rupiah } from "@/lib/format";
import { Ago, Empty } from "@/components/ui/bits";
import { Button } from "@/components/ui/button";
import { Avatar, NewCustomer } from "./customer-picker";

export function CustomerList({ rows }: { rows: CustomerRow[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const dq = useDeferredValue(q.trim().toLowerCase());
  const list = useMemo(() => rows.filter((r) => !dq || r.name.toLowerCase().includes(dq) || String(r.number) === dq), [rows, dq]);
  return (
    <>
      <div className="flex flex-wrap items-center gap-3 pb-5">
        <label className="flex h-14 min-w-[230px] flex-1 items-center gap-3 rounded-full bg-mist pr-4 pl-5 ring-2 ring-transparent ring-inset focus-within:bg-white focus-within:ring-leaf"><Search className="size-5 shrink-0 text-slate" aria-hidden /><input value={q} onChange={(e) => setQ(e.target.value)} type="search" aria-label="Cari nasabah" placeholder="Nama atau nomor" className="h-full min-w-0 flex-1 bg-transparent outline-none placeholder:text-slate/80" /></label>
        <Button size="l" icon={UserPlus} onClick={() => setAdding(true)}>Nasabah baru</Button>
      </div>
      {list.length ? (
        <ul className="grid gap-x-12 border-t border-line lg:grid-cols-2">
          {list.map((c) => (
            <li key={c.id} className="border-b border-line">
              <Link href={`/kelola/nasabah/${c.id}`} className="group -mx-3 flex min-h-19 items-center gap-4 rounded-[24px] px-3 py-3 transition-colors hover:bg-mist">
                <Avatar name={c.name} className="size-12 bg-lime-soft" />
                <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{c.name}</span><span className="num block truncate text-[14.5px] text-slate">No. {c.number}, {c.lastAt ? <Ago at={c.lastAt} before="setor " /> : "belum pernah setor"}</span></span>
                <span className="num font-bold">{rupiah(c.savingsRp)}</span>
                <ChevronRight className="size-4.5 shrink-0 text-slate transition-transform group-hover:translate-x-0.5" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      ) : <Empty icon={Users} title={q ? "Tidak ketemu" : "Belum ada nasabah"} action={<Button icon={UserPlus} onClick={() => setAdding(true)}>Nasabah baru</Button>} />}
      <NewCustomer open={adding} initial={/^\d*$/.test(q) ? "" : q} onClose={() => setAdding(false)} onDone={(c) => { setAdding(false); router.push(`/kelola/nasabah/${c.id}`); router.refresh(); }} />
    </>
  );
}
