import type { NextRequest } from "next/server";
import { AppError } from "@/lib/errors";
import { errorResponse, json, parseBody } from "@/lib/http";
import { authenticateStation, ingestReadings, readingsBodySchema } from "@/lib/readings";

/**
 * Pintu masuk timbangan dan sensor kadar air (ESP32 atau simulator).
 * Satu pembacaan: 201 baru, 200 kiriman ulang, 400 ditolak. Larik: 200 dengan status per butir.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await parseBody(req, readingsBodySchema);
    const items = Array.isArray(body) ? body : [body];
    if (items.some((i) => i.station_id !== items[0].station_id)) throw new AppError(400, "MIXED_STATIONS", "Satu kiriman hanya boleh berisi satu station_id");
    const station = await authenticateStation(req.headers.get("authorization"), items[0].station_id);
    const results = await ingestReadings(station, items);
    if (Array.isArray(body)) return json({ results });
    const r = results[0];
    return r.status === 400 ? json({ error: r.error }, 400) : json({ readingId: r.readingId, seq: r.seq }, r.status);
  } catch (err) {
    return errorResponse(err);
  }
}
