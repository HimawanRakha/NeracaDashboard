import { z } from "zod";
import { parseBody, route } from "@/lib/http";
import { rotateKey, setStationActive, stationLive } from "@/lib/stations";

/** Mengganti kunci atau menyalakan dan mematikan satu timbangan. */
export const POST = route<{ id: string }>(["ADMIN"], async (req, { user, params }) => {
  const b = await parseBody(req, z.union([z.object({ aksi: z.literal("kunci") }), z.object({ aksi: z.literal("aktif"), aktif: z.boolean() })]));
  return b.aksi === "kunci" ? rotateKey(user, params.id) : setStationActive(user, params.id, b.aktif);
});

export const GET = route<{ id: string }>(["ADMIN"], async (_req, { params }) => stationLive(params.id));
