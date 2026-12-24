import { requireUnit } from "@/lib/auth";
import { depositView } from "@/lib/deposits";
import { route } from "@/lib/http";

export const GET = route<{ id: string }>(["PEMASOK", "PENGEPUL"], (_req, { user, params }) => depositView(params.id, requireUnit(user)));
