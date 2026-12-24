import { requireUnit } from "@/lib/auth";
import { createCustomer, customerSchema, listCustomers } from "@/lib/customers";
import { json, parseBody, route } from "@/lib/http";

export const GET = route(["PEMASOK"], async (req, { user }) => ({ items: await listCustomers(requireUnit(user), req.nextUrl.searchParams.get("q"), true) }));
export const POST = route(["PEMASOK"], async (req, { user }) => json(await createCustomer(user, requireUnit(user), await parseBody(req, customerSchema)), 201));
