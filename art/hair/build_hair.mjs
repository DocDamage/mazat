// Builds the protective styles into public/library/pieces: a guide file and a
// scalp map per style, plus their rows in pieces/index.json.
//
//   node art/hair/build_hair.mjs [--keep-caps] [<style> ...]
//
// --keep-caps reuses the scalp maps already in the catalog, for changes that
// leave the partings alone.
// Then render thumbnails and refresh the registry and lock (see art/README.md).
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { encode } from "fast-png";
import { styles } from "./styles.mjs";

const pieces = new URL("../../public/library/pieces/", import.meta.url);
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex").slice(0, 16);

// Printed cloth for the headwrap: banded zigzags, diamonds and triangles.
function cloth() {
  const size = 512,
    data = new Uint8Array(size * size * 3);
  const [rust, gold, navy, cream] = [[176, 70, 42], [222, 163, 74], [44, 58, 92], [240, 214, 158]];
  const tri = (x) => Math.abs((((x % 1) + 1) % 1) * 2 - 1);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = (x / size) * 6,
        v = (y / size) * 4,
        band = Math.floor(v),
        f = v - band,
        zig = tri(u);
      let c = [rust, gold, navy, rust][band];
      if (f < 0.06 || f > 0.94) c = cream;
      else if (f < 0.11 || f > 0.89) c = navy;
      else if (band === 0) c = Math.abs(f - 0.2 - 0.6 * zig) < 0.1 ? gold : Math.abs(f - 0.2 - 0.6 * zig) < 0.16 ? cream : rust;
      else if (band === 1) c = f - 0.12 < 0.72 * zig ? (f - 0.12 < 0.72 * zig - 0.3 ? navy : rust) : gold;
      else if (band === 2) {
        const d = Math.abs(f - 0.5) + Math.abs(zig - 0.5) * 0.7;
        c = d < 0.13 ? rust : d < 0.24 ? gold : d < 0.3 ? cream : navy;
      } else c = Math.floor(u * 4) % 2 ? (Math.abs(f - 0.5) < 0.16 ? gold : rust) : f > 0.3 && f < 0.7 ? navy : rust;
      data.set(c, (y * size + x) * 3);
    }
  return encode({ width: size, height: size, channels: 3, data }, { zlib: { level: 9 } });
}

if (!isMainThread) {
  const { makeHead } = await import("./head.mjs");
  const { markUnder, studio } = await import("./kit.mjs");
  const { paintCap } = await import("./cap.mjs");
  const { buildGroom } = await import("../../src/groom.js");
  const head = await makeHead(workerData);
  parentPort.on("message", async ({ id, cap }) => {
    const k = studio(head, Object.keys(styles).indexOf(id) + 1);
    styles[id].build(k);
    markUnder(k.cords);
    const bytes = new TextEncoder().encode(JSON.stringify({ cords: k.cords }));
    const file = "AllHair-" + id + ".json";
    await writeFile(new URL(file, pieces), bytes);
    const row = { id: "AllHair-" + id, slot: "AllHair", label: styles[id].label, groom: { file } };
    if (cap) row.cap = cap;
    else if (k.scalp.seeds.length || k.scalp.lines.length || k.scalp.gather) {
      const png = paintCap(head, {
        ...k.scalp,
        stock: head.stock,
        lines: k.scalp.lines.map((points) => ({ points, along: points.map(() => 0) })),
      });
      row.cap = hash(png) + ".png";
      await writeFile(new URL(row.cap, pieces), png);
    }
    const count = (build) => Object.values(buildGroom({ cords: k.cords }, build)).reduce((n, m) => n + m.index.length / 3, 0);
    parentPort.postMessage({ id, row, note: `${k.cords.length} cords (${k.cords.filter((c) => c.u).length} under), ${["Sculpt", "Chibi", "PS2"].map(count).join(" / ")} triangles, ${(bytes.length / 1024).toFixed(0)} KB` });
  });
} else {
  const args = process.argv.slice(2),
    keep = args.includes("--keep-caps"),
    named = args.filter((a) => a !== "--keep-caps"),
    ids = named.length ? named : Object.keys(styles);
  for (const id of ids) if (!styles[id]) throw Error(`No style ${id}. Known: ${Object.keys(styles).join(", ")}`);
  const { measure } = await import("./head.mjs");
  const index = new URL("index.json", pieces);
  const text = await readFile(index, "utf8");
  const catalog = JSON.parse(text);
  const data = await measure();
  const job = (id) => ({ id, cap: keep && catalog.find((r) => r.id === "AllHair-" + id)?.cap });
  const rows = new Map(),
    queue = [...ids];
  await Promise.all(
    Array.from({ length: Math.min(ids.length, 5, Math.max(1, availableParallelism() - 2)) }, () =>
      new Promise((done, fail) => {
        const worker = new Worker(fileURLToPath(import.meta.url), { workerData: data });
        const next = () => (queue.length ? worker.postMessage(job(queue.shift())) : worker.terminate().then(done));
        worker.on("message", ({ id, row, note }) => {
          rows.set(id, row);
          console.log(id + ": " + note);
          next();
        });
        worker.on("error", fail);
        next();
      }),
    ),
  );
  if (rows.has("headwrap")) {
    const png = cloth();
    rows.get("headwrap").groom.wrap = hash(png) + ".png";
    await writeFile(new URL(rows.get("headwrap").groom.wrap, pieces), png);
  }
  for (const id of ids) {
    const row = rows.get(id),
      at = catalog.findIndex((r) => r.id === row.id);
    if (at >= 0) catalog[at] = row;
    else {
      const last = catalog.findLastIndex((r) => r.slot === "AllHair");
      catalog.splice(last + 1, 0, row);
    }
  }
  const pretty = text.startsWith("[\n") || text.startsWith("[\r\n");
  await writeFile(index, JSON.stringify(catalog, null, pretty ? 2 : undefined) + (text.endsWith("\n") ? "\n" : ""));
}
