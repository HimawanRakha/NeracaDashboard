import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { activeRuleConfig } from "@/lib/rules/config";
import { cvStatus } from "@/lib/cv";
import { PageHeader, Section, Notice } from "@/components/ui/misc";
import { Terrazzo } from "@/components/brand/terrazzo";
import { ROLE_LABEL } from "@/lib/access";
import { dateTime, UNIT_TYPE_LABEL } from "@/lib/format";
import { ToleranceEditor, RuleConfigForm, AddUnitForm, AuditVerify } from "./settings-forms";

export const metadata: Metadata = { title: "Pengaturan" };
export const dynamic = "force-dynamic";

export default async function Pengaturan() {
  const [units, categories, cfg, history, users, cv, auditCount] = await Promise.all([
    prisma.unit.findMany({ orderBy: [{ isTest: "asc" }, { type: "asc" }, { code: "asc" }], include: { _count: { select: { stations: true, users: true } } } }),
    prisma.materialCategory.findMany({ orderBy: { code: "asc" } }),
    activeRuleConfig(),
    prisma.ruleConfig.findMany({ orderBy: { version: "desc" }, take: 10 }),
    prisma.user.findMany({ orderBy: [{ role: "asc" }, { email: "asc" }], include: { unit: { select: { name: true } } } }),
    cvStatus(),
    prisma.auditLog.count(),
  ]);

  return (
    <>
      <PageHeader title="Pengaturan" lede="Unit, kategori dan toleransi, parameter aturan, serta integritas log audit. Setiap perubahan tercatat di log audit." />

      <Section title="Kategori dan toleransi susut" description="Kode kategori sama dengan label model CV. Mengubah toleransi membuat versi aturan baru.">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-[14px]">
            <thead>
              <tr className="border-b border-line text-left text-graphite">
                <th className="py-2.5 pr-4 font-normal">Kode</th>
                <th className="py-2.5 pr-4 font-normal">Nama</th>
                <th className="py-2.5 pr-4 font-normal">Istilah setempat</th>
                <th className="py-2.5 pr-4 font-normal">Kode SIPSN</th>
                <th className="py-2.5 text-right font-normal">Toleransi susut</th>
              </tr>
            </thead>
            <tbody>
              {categories.map((c) => (
                <tr key={c.code} className="border-b border-line">
                  <td className="py-2 pr-4">
                    <span className="flex items-center gap-2.5">
                      <Terrazzo seed={c.code} category={c.code} className="h-6 w-6" />
                      <span className="num">{c.code}</span>
                    </span>
                  </td>
                  <td className="py-2 pr-4">{c.name}</td>
                  <td className="py-2 pr-4">{c.localTerm ?? "–"}</td>
                  <td className="py-2 pr-4">{c.sipsnCode ?? "–"}</td>
                  <td className="py-2">
                    <ToleranceEditor code={c.code} toleranceBp={c.toleranceBp} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title={`Parameter aturan, versi ${cfg.version}`} description="Disimpan sebagai versi baru tanpa deploy ulang. Setiap hasil aturan dan uji mencatat versi yang dipakai.">
        <RuleConfigForm params={cfg.params} />
        <details className="text-[14px]">
          <summary className="cursor-pointer text-graphite">Riwayat versi</summary>
          <ul className="flex flex-col divide-y divide-line pt-2">
            {history.map((h) => (
              <li key={h.version} className="flex flex-wrap gap-x-4 py-2">
                <span className="num w-12 font-semibold">v{h.version}</span>
                <span className="text-graphite">
                  {dateTime(h.createdAt)}, {users.find((u) => u.id === h.createdById)?.name ?? h.createdById}
                </span>
              </li>
            ))}
          </ul>
        </details>
      </Section>

      <div className="grid gap-x-12 lg:grid-cols-2">
        <Section title="Log audit" description={`${auditCount.toLocaleString("id-ID")} baris. Setiap baris memuat hash baris sebelumnya, sehingga perubahan diam-diam memutus rantai.`}>
          <AuditVerify />
        </Section>
        <Section title="Model computer vision">
          {cv.loaded ? (
            <Notice tone="ok" title={`Model ${cv.version} terpasang`}>
              {cv.labels.length} kelas, ambang keyakinan {cv.threshold}. Saran di bawah ambang tidak ditampilkan ke operator.
            </Notice>
          ) : (
            <Notice tone="warn" title="Model belum terpasang">
              {cv.reason}. Latih model dengan notebooks/train_cv.ipynb, lalu letakkan berkas ONNX dan labels.json di folder models/. Alur setoran tetap berjalan; operator memilih jenis secara manual.
            </Notice>
          )}
        </Section>
      </div>

      <Section title={`Unit (${units.length})`} description="Unit uji dipakai Pusat uji dan tidak masuk rekap pilot.">
        <AddUnitForm />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-[14px]">
            <thead>
              <tr className="border-b border-line text-left text-graphite">
                <th className="py-2.5 pr-4 font-normal">Kode</th>
                <th className="py-2.5 pr-4 font-normal">Nama</th>
                <th className="py-2.5 pr-4 font-normal">Jenis</th>
                <th className="py-2.5 pr-4 font-normal">Wilayah</th>
                <th className="py-2.5 pr-4 font-normal">Koordinat</th>
                <th className="py-2.5 pr-4 text-right font-normal">Stasiun</th>
                <th className="py-2.5 text-right font-normal">Akun</th>
              </tr>
            </thead>
            <tbody>
              {units.map((u) => (
                <tr key={u.id} className="border-b border-line">
                  <td className="num py-2 pr-4">
                    {u.code}
                    {u.isTest ? <span className="ml-2 rounded-pill bg-concrete-2 px-2 py-0.5 text-[12px]">uji</span> : null}
                  </td>
                  <td className="py-2 pr-4">{u.name}</td>
                  <td className="py-2 pr-4">{UNIT_TYPE_LABEL[u.type]}</td>
                  <td className="py-2 pr-4">{u.region}</td>
                  <td className="num py-2 pr-4 text-graphite">{u.lat !== null && u.lng !== null ? `${Number(u.lat).toFixed(4)}, ${Number(u.lng).toFixed(4)}` : "–"}</td>
                  <td className="num py-2 pr-4 text-right">{u._count.stations}</td>
                  <td className="num py-2 text-right">{u._count.users}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title={`Akun (${users.length})`} description="Akun dibuat lewat seed atau oleh admin basis data. Kata sandi tidak pernah ditampilkan.">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-[14px]">
            <thead>
              <tr className="border-b border-line text-left text-graphite">
                <th className="py-2.5 pr-4 font-normal">Nama</th>
                <th className="py-2.5 pr-4 font-normal">Surel</th>
                <th className="py-2.5 pr-4 font-normal">Peran</th>
                <th className="py-2.5 font-normal">Unit</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-b border-line">
                  <td className="py-2 pr-4">{u.name}</td>
                  <td className="py-2 pr-4">{u.email}</td>
                  <td className="py-2 pr-4">{ROLE_LABEL[u.role]}</td>
                  <td className="py-2">{u.unit?.name ?? "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </>
  );
}
