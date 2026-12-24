import { requireUnit } from "@/lib/auth";
import { parseBody, route } from "@/lib/http";
import { importSchema, previewImport } from "@/lib/import/save";

export const POST = route(["PEMASOK"], async (req, { user }) => previewImport(requireUnit(user), await parseBody(req, importSchema)));
