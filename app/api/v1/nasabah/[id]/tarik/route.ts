import { z } from "zod";
import { requireUnit } from "@/lib/auth";
import { withdraw } from "@/lib/customers";
import { parseBody, route } from "@/lib/http";

const body = z.object({ amountRp: z.number().int().positive("Isi jumlahnya").max(100_000_000), note: z.string().trim().max(120).nullish() });
export const POST = route<{ id: string }>(["PEMASOK"], async (req, { user, params }) => { const b = await parseBody(req, body); return withdraw(user, requireUnit(user), params.id, b.amountRp, b.note); });
