// Menyatukan beberapa hasil render menjadi satu lembar pratinjau: node sheet.mjs out/a.png out/b.png → out/_lembar.png
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const sharp = createRequire(path.join(here, "../../package.json"))("sharp");
const files = process.argv.slice(2);
const cell = 520, cols = Math.min(3, files.length), rows = Math.ceil(files.length / cols);
const tiles = await Promise.all(files.map(async (f, i) => ({ input: await sharp(f).resize(cell, cell, { fit: "contain", background: { r: 255, g: 255, b: 255, alpha: 0 } }).png().toBuffer(), left: (i % cols) * cell, top: Math.floor(i / cols) * cell })));
await sharp({ create: { width: cols * cell, height: rows * cell, channels: 4, background: "#ffffff" } }).composite(tiles).png().toFile(path.join(here, "out/_lembar.png"));
