import { json, parseBody, route } from "@/lib/http";
import { createStation, stationSchema } from "@/lib/stations";

export const POST = route(["ADMIN"], async (req, { user }) => json(await createStation(user, await parseBody(req, stationSchema)), 201));
