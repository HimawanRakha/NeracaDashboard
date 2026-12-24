import { z } from "zod";
import { requireUnit } from "@/lib/auth";
import { customerDetail, customerSchema, updateCustomer } from "@/lib/customers";
import { parseBody, route } from "@/lib/http";

export const GET = route<{ id: string }>(["PEMASOK"], (_req, { user, params }) => customerDetail(requireUnit(user), params.id));
export const PATCH = route<{ id: string }>(["PEMASOK"], async (req, { user, params }) => updateCustomer(user, requireUnit(user), params.id, await parseBody(req, customerSchema.partial().extend({ active: z.boolean().optional() }))));
