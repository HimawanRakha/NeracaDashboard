import { NextResponse, type NextRequest } from "next/server";
import { authenticateStation, ingestReadings, readingsBodySchema } from "@/lib/readings";
import { errorResponse } from "@/lib/http";
import { AppError } from "@/lib/errors";

export const runtime = "nodejs";

/**
 * POST /api/v1/devices/readings — kontrak stasiun timbang.
 * Isi: satu objek atau larik hingga 50 objek. Satu objek → 201 (baru), 200 (seq sama sudah ada), 400 (tidak valid).
 * Larik → 200 dengan `results` per butir, agar firmware dapat mengosongkan antrean LittleFS sekaligus.
 */
export async function POST(req: NextRequest) {
  try {
    let raw: unknown;
    try {
      raw = await req.json();
    } catch {
      throw new AppError(400, "INVALID_JSON", "Isi permintaan harus JSON yang valid");
    }
    const parsed = readingsBodySchema.safeParse(raw);
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      throw new AppError(400, "INVALID_INPUT", `Isian ${first?.path.join(".") || "pembacaan"} tidak valid: ${first?.message ?? ""}`);
    }
    const items = Array.isArray(parsed.data) ? parsed.data : [parsed.data];
    const stationIds = new Set(items.map((i) => i.station_id));
    if (stationIds.size > 1) throw new AppError(400, "MIXED_STATIONS", "Satu kiriman hanya boleh berisi pembacaan dari satu stasiun");
    const station = await authenticateStation(req.headers.get("authorization"), items[0].station_id);
    const results = await ingestReadings(station, items);

    if (!Array.isArray(parsed.data)) {
      const r = results[0];
      if (r.status === 400) return NextResponse.json({ error: r.error, seq: r.seq }, { status: 400 });
      return NextResponse.json({ seq: r.seq, readingId: r.readingId, duplicate: r.status === 200 }, { status: r.status });
    }
    return NextResponse.json(
      {
        accepted: results.filter((r) => r.status === 201).length,
        duplicates: results.filter((r) => r.status === 200).length,
        rejected: results.filter((r) => r.status === 400).length,
        results,
      },
      { status: 200 },
    );
  } catch (err) {
    return errorResponse(err);
  }
}
