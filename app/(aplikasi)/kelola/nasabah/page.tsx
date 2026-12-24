import type { Metadata } from "next";
import { AppHead } from "@/components/app/app-head";
import { CustomerList } from "@/components/seller/customer-list";
import { listCustomers } from "@/lib/customers";
import { rupiah } from "@/lib/format";
import { pageUnit } from "@/lib/page-user";

export const metadata: Metadata = { title: "Nasabah dan tabungan" };

export default async function Page() {
  const { unit } = await pageUnit("PEMASOK");
  const rows = await listCustomers(unit.id);
  return (
    <>
      <AppHead title="Nasabah"><span className="num">{rows.length} orang, tabungan {rupiah(rows.reduce((a, c) => a + c.savingsRp, 0))}</span></AppHead>
      <CustomerList rows={rows} />
    </>
  );
}
