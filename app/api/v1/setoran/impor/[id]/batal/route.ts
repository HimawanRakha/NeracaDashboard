import { z } from "zod";
import { requireUnit } from "@/lib/auth";
import { parseBody, route } from "@/lib/http";
import { voidImport } from "@/lib/import/save";

const body = z.object({ reason: z.string().trim().min(3, "Tulis alasannya").max(200) });
export const POST = route<{ id: string }>(["PEMASOK"], async (req, { user, params }) => voidImport(user, requireUnit(user), params.id, (await parseBody(req, body)).reason));
