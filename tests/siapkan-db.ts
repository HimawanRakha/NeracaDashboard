import { execFileSync } from "node:child_process";
import path from "node:path";

/** Membuat basis data tes bila belum ada, lalu memasang skema terbarunya. */
export default function setup() {
  execFileSync(process.execPath, [path.resolve("node_modules/prisma/build/index.js"), "migrate", "deploy"], { env: process.env, stdio: "pipe" });
}
