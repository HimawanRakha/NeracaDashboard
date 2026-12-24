import { z } from "zod";
import { requireUnit } from "@/lib/auth";
import { voidDeposit } from "@/lib/deposits";
import { parseBody, route } from "@/lib/http";

const body = z.object({ reason: z.string().trim().min(3, "Tulis alasannya").max(200) });
export const POST = route<{ id: string }>(["PEMASOK", "PENGEPUL"], async (req, { user, params }) => voidDeposit(user, requireUnit(user), params.id, (await parseBody(req, body)).reason));
