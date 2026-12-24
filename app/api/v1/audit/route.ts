import { verifyAuditChain } from "@/lib/audit";
import { route } from "@/lib/http";

/** Menghitung ulang seluruh rantai jejak perubahan. */
export const POST = route(["ADMIN"], async () => verifyAuditChain());
