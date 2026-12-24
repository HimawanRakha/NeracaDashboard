import { json, parseBody, publicRoute } from "@/lib/http";
import { register, registerSchema } from "@/lib/registration";

export const POST = publicRoute("daftar", async (req) => json(await register(await parseBody(req, registerSchema)), 201), 8, 600);
