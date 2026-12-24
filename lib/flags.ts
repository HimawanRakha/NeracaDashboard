import { z } from "zod";
import { withTx } from "./audit";
import { userActor, type SessionUser } from "./auth";
import { Errors } from "./errors";

export const flagSchema = z.object({ status: z.enum(["DITINJAU", "SELESAI"]), note: z.string().trim().max(300).nullish() })
  .refine((v) => v.status !== "SELESAI" || (v.note?.length ?? 0) >= 3, { path: ["note"], message: "Tulis hasil tindak lanjutnya" });

/** Peringatan tidak pernah dihapus, hanya ditandai siapa yang menindaklanjuti dan apa hasilnya. */
export async function handleFlag(user: SessionUser, id: string, input: z.infer<typeof flagSchema>) {
  return withTx(async (tx, audit) => {
    const [f] = await tx.$queryRaw<{ id: string; status: string; note: string | null }[]>`SELECT id, status::text AS status, note FROM "Flag" WHERE id = ${id} FOR UPDATE`;
    if (!f) throw Errors.notFound("Peringatan");
    if (f.status === "SELESAI") throw Errors.conflict("SUDAH_SELESAI", "Peringatan ini sudah diselesaikan");
    if (f.status === input.status) throw Errors.conflict("SUDAH_DITINJAU", "Peringatan ini sedang ditinjau");
    const row = await tx.flag.update({ where: { id }, data: { status: input.status, note: input.note || f.note, handledById: user.id, handledAt: new Date() } });
    audit.push({ actor: userActor(user), action: input.status === "SELESAI" ? "peringatan.selesai" : "peringatan.ditinjau", objectType: "FLAG", objectId: id, before: { status: f.status }, after: { status: row.status, catatan: row.note } });
    return { status: row.status, note: row.note, handledAt: row.handledAt };
  });
}
