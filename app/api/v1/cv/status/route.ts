import { route } from "@/lib/http";
import { cvStatus } from "@/lib/cv";

export const runtime = "nodejs";

/** Status model computer vision yang dimuat aplikasi. */
export const GET = route("any", async () => cvStatus());
