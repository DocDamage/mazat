// Builds Mazat's own garments from the starter skins and writes them to the
// public library: fitted parts for Astrid and Rimor, fabric maps, dye zones,
// skin masks and catalog rows, plus their names in src/wardrobe.json and
// default tints in src/wardrobe.js. Each garment is a file in garments/.
//
//   node art/fashion/build_garments.mjs [--only <id>[,<id>]] [--preview <folder>]
//
// With --preview the files go to that folder instead of public/library.
// make.mjs runs this and every step after it.
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { encode } from "fast-png";
import { celFabric } from "../../src/cel.js";
import { root } from "./body.mjs";
import { encodePart } from "./geometry.mjs";
import { A, N, P, S, T, bodies, rigs } from "./kit.mjs";

const args = process.argv.slice(2);
const previewAt = args.indexOf("--preview");
const onlyAt = args.indexOf("--only");
const only = onlyAt >= 0 ? new Set(args[onlyAt + 1].split(",")) : null;
const library = new URL("public/library/", root);
const outDir = previewAt >= 0 ? pathToFileURL(resolve(args[previewAt + 1]) + "/") : library;

async function garmentFiles() {
  const dir = new URL("garments/", import.meta.url);
  return (await readdir(dir)).filter((f) => f.endsWith(".mjs")).sort().map((f) => new URL(f, dir));
}
const designs = [];
for (const file of await garmentFiles()) {
  const g = await import(file.href);
  if (!only || only.has(g.id)) designs.push(g);
}
if (only)
  for (const id of only)
    if (!designs.some((d) => d.id === id)) throw Error(`No garment ${id} in art/fashion/garments/`);

// ------------------------------------------------------------- raster -----
function raster(part, [W, H], paint) {
  const color = new Float32Array(W * H * 3),
    zone = new Uint8Array(W * H),
    filled = new Uint8Array(W * H);
  const p = part.pos.Astrid;
  for (let t = 0; t < part.index.length; t += 3) {
    const id = [part.index[t], part.index[t + 1], part.index[t + 2]];
    const q = id.map((i) => [part.uv[2 * i] * W, part.uv[2 * i + 1] * H]);
    const x0 = Math.max(0, Math.floor(Math.min(...q.map((v) => v[0])) - 1)),
      x1 = Math.min(W - 1, Math.ceil(Math.max(...q.map((v) => v[0])) + 1));
    const y0 = Math.max(0, Math.floor(Math.min(...q.map((v) => v[1])) - 1)),
      y1 = Math.min(H - 1, Math.ceil(Math.max(...q.map((v) => v[1])) + 1));
    const [[ax, ay], [bx, by], [cx, cy]] = q;
    const det = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(det) < 1e-12) continue;
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5,
          py = y + 0.5;
        const s = ((px - ax) * (cy - ay) - (cx - ax) * (py - ay)) / det,
          r = ((bx - ax) * (py - ay) - (px - ax) * (by - ay)) / det,
          w = 1 - s - r;
        if (Math.min(s, r, w) < -1e-4) continue;
        const pt = [0, 1, 2].map((k) => w * p[3 * id[0] + k] + s * p[3 * id[1] + k] + r * p[3 * id[2] + k]);
        const out = paint(pt, [px / W, py / H]);
        const j = y * W + x;
        color.set(out.c, 3 * j);
        zone[j] = out.zone ?? 1;
        filled[j] = 1;
      }
  }
  // Bleed the islands outward so filtering never samples empty texels.
  for (let pass = 0; pass < 6; pass++) {
    const add = [];
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const j = y * W + x;
        if (filled[j]) continue;
        let n = 0;
        const s = [0, 0, 0];
        let zz = 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const xx = x + dx,
            yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
          const k = yy * W + xx;
          if (filled[k] !== 1) continue;
          for (let c = 0; c < 3; c++) s[c] += color[3 * k + c];
          zz = zone[k];
          n++;
        }
        if (n) add.push([j, s.map((v) => v / n), zz]);
      }
    for (const [j, c, zz] of add) {
      color.set(c, 3 * j);
      zone[j] = zz;
      filled[j] = 2;
    }
    for (const [j] of add) filled[j] = 1;
  }
  const rgba = new Uint8Array(W * H * 4);
  for (let j = 0; j < W * H; j++) {
    for (let c = 0; c < 3; c++) rgba[4 * j + c] = Math.round(filled[j] ? color[3 * j + c] : P[c]);
    rgba[4 * j + 3] = filled[j] ? 255 : 0;
  }
  return { rgba, zone, W, H };
}
function bodyMask(test, size = 2048) {
  const rgba = new Uint8Array(size * size * 4).fill(255);
  const hide = Uint8Array.from({ length: N }, (_, i) => (test(i) ? 1 : 0));
  for (let t = 0; t < A.index.length; t += 3) {
    const id = [A.index[t], A.index[t + 1], A.index[t + 2]];
    if (!id.every((i) => hide[i])) continue;
    const q = id.map((i) => [A.uv[2 * i] * size, A.uv[2 * i + 1] * size]);
    const [[ax, ay], [bx, by], [cx, cy]] = q;
    const det = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(det) < 1e-12) continue;
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))),
      x1 = Math.min(size - 1, Math.ceil(Math.max(ax, bx, cx)));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))),
      y1 = Math.min(size - 1, Math.ceil(Math.max(ay, by, cy)));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5,
          py = y + 0.5;
        const s = ((px - ax) * (cy - ay) - (cx - ax) * (py - ay)) / det,
          r = ((bx - ax) * (py - ay) - (px - ax) * (by - ay)) / det;
        if (Math.min(s, r, 1 - s - r) < 0) continue;
        const j = 4 * (y * size + x);
        rgba[j] = rgba[j + 1] = rgba[j + 2] = 0;
      }
  }
  return encode({ width: size, height: size, data: rgba, channels: 4, depth: 8 }, { zlib: { level: 9 } });
}

// -------------------------------------------------------------- output -----
const hex = (c) => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
const sha16 = (b) => createHash("sha256").update(b).digest("hex").slice(0, 16);
async function put(rel, bytes) {
  const url = new URL(rel, outDir);
  await mkdir(new URL(".", url), { recursive: true });
  await writeFile(url, bytes);
}

const rows = [],
  solar = {},
  report = [],
  previews = {};
for (const d of designs) {
  const t0 = Date.now();
  const { parts, mask } = d.build();
  if (parts.length !== d.names.length - (parts.length > 1 ? 1 : 0))
    throw Error(`${d.id}: give one name for the garment and one per part`);
  const row = { id: d.id, slot: d.slot, label: d.names[0], layers: [], mask: [], parts: [], family: d.id, scripted: true };
  for (const [k, { part, size, paint, zone }] of parts.entries()) {
    const dims = Array.isArray(size) ? size : [size, size];
    const img = raster(part, dims, paint);
    const png = encode({ width: img.W, height: img.H, data: img.rgba, channels: 4, depth: 8 }, { zlib: { level: 9 } });
    const map = sha16(png) + ".png";
    await put("pieces/" + map, png);
    const cel = celFabric(png);
    await put("cel/" + map, cel);
    solar[map] = "cel/" + map;
    const entry = { map };
    for (const rig of rigs) {
      const bin = encodePart(part, rig, bodies[rig].names);
      const file = d.id + "-" + k + rig + ".bin";
      await put("pieces/" + file, bin);
      entry[rig] = { file, n: part.n, count: part.index.length };
    }
    row.parts.push(entry);
    report.push(`${d.id}.${k} n=${part.n} tris=${part.index.length / 3}`);
    previews[d.id + "." + k] = { pos: Array.from(part.pos.Astrid, (v) => +v.toFixed(5)), index: part.index, uv: Array.from(part.uv, (v) => +v.toFixed(5)), map };
    if (zone) {
      const small = 1024;
      const z = new Uint8Array(small * small);
      for (let y = 0; y < small; y++)
        for (let x = 0; x < small; x++)
          z[y * small + x] = img.zone[Math.floor((y * img.H) / small) * img.W + Math.floor((x * img.W) / small)];
      await put("pieces/zones/" + d.id + ".png", encode({ width: small, height: small, data: z, channels: 1, depth: 8 }, { zlib: { level: 9 } }));
      row.dyes = [
        { key: d.id + ".0.primary", color: hex(P) },
        { key: d.id + ".0.secondary", color: hex(S) },
        { key: d.id + ".0.tertiary", color: hex(T) },
      ];
      row.zone = { key: d.id + ".0", file: "zones/" + d.id + ".png" };
    }
  }
  const skin = bodyMask(mask);
  const maskFile = sha16(skin) + ".png";
  await put("pieces/" + maskFile, skin);
  row.mask = [maskFile];
  rows.push({ row, names: d.names, tints: d.tints, zones: d.zones });
  report.push(`${d.id} built in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}

// One line per entry, as the file is written by hand: replace a garment's
// line or add it before the closing brace.
function setLines(raw, open, close, entries) {
  const eol = raw.includes("\r\n") ? "\r\n" : "\n";
  return edit(raw.replaceAll("\r\n", "\n"), open, close, entries).replaceAll("\n", eol);
}
function edit(text, open, close, entries) {
  const start = text.indexOf(open);
  const end = text.indexOf(close, start);
  const lines = text.slice(start + open.length, end).split("\n");
  for (const [key, line] of entries) {
    const k = lines.findIndex((l) => l.trimStart().startsWith(JSON.stringify(key) + ":"));
    if (k >= 0) lines[k] = line + (lines[k].trimEnd().endsWith(",") ? "," : "");
    else {
      let last = lines.length - 1;
      while (last > 0 && !lines[last].trim()) last--;
      if (lines[last].trim() && !lines[last].trimEnd().endsWith(",") && !lines[last].trimEnd().endsWith("{"))
        lines[last] = lines[last].trimEnd() + ",";
      lines.splice(last + 1, 0, line + (close === "\n};" ? "," : ""));
    }
  }
  return text.slice(0, start + open.length) + lines.join("\n") + text.slice(end);
}

if (previewAt < 0) {
  // Catalog rows replace earlier builds of the same garments in place.
  const indexUrl = new URL("pieces/index.json", library);
  const libUrl = new URL("index.json", library);
  const catalog = JSON.parse(await readFile(indexUrl, "utf8"));
  const byId = new Map(rows.map((r) => [r.row.id, r.row]));
  const next = catalog.map((r) => byId.get(r.id) ?? r);
  for (const r of rows) if (!catalog.some((c) => c.id === r.row.id)) next.push(r.row);
  await writeFile(indexUrl, JSON.stringify(next));
  const lib = JSON.parse(await readFile(libUrl, "utf8"));
  // Delete what an earlier build wrote and this one no longer uses. Maps and
  // masks are named by content, so an edit leaves the old ones behind.
  const used = new Set(next.flatMap((r) => [...(r.mask ?? []), ...(r.parts ?? []).map((p) => p.map)]));
  for (const old of catalog.filter((r) => byId.has(r.id)))
    for (const file of [...(old.mask ?? []), ...old.parts.map((p) => p.map)])
      if (!used.has(file)) {
        await rm(new URL("pieces/" + file, library), { force: true });
        if (lib.solar[file]) await rm(new URL(lib.solar[file], library), { force: true });
        delete lib.solar[file];
      }
  Object.assign(lib.solar, solar);
  await writeFile(libUrl, JSON.stringify(lib));

  const namesUrl = new URL("src/wardrobe.json", root);
  const names = await readFile(namesUrl, "utf8");
  // Unchanged files stay untouched, so a live editor (dev.mjs) does not reload.
  const keep = async (url, before, after) => after !== before && writeFile(url, after);
  await keep(namesUrl, names, setLines(names, "{", "\n}", rows.map((r) => [r.row.id, `  ${JSON.stringify(r.row.id)}: ${JSON.stringify(r.names)}`])));
  const codeUrl = new URL("src/wardrobe.js", root);
  const code = await readFile(codeUrl, "utf8");
  const list = (names) => `[${names.map((t) => JSON.stringify(t)).join(", ")}]`;
  let wardrobe = setLines(code, "const palettes = {", "\n};", rows.map((r) => [r.row.id, `  ${JSON.stringify(r.row.id)}: ${list(r.tints)}`]));
  // Garments with `zones` give their dye zones default colours.
  const zoned = rows.filter((r) => r.zones);
  if (zoned.length) wardrobe = setLines(wardrobe, "const zonePalettes = {", "\n};", zoned.map((r) => [r.row.id, `  ${JSON.stringify(r.row.id)}: ${list(r.zones)}`]));
  await keep(codeUrl, code, wardrobe);
} else {
  await put("rows.json", JSON.stringify(rows, null, 1));
  // Built vertex positions, for checking shapes without Blender.
  await put("shapes.json", JSON.stringify(previews));
}
console.log(report.join("\n"));
