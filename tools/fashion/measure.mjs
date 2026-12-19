// Measures how far each garment control can travel on the real stock meshes.
// Usage: node tools/fashion/measure.mjs [--check]
import { readFile, writeFile } from "node:fs/promises";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { decode, convertIndexedToRgb } from "fast-png";
import { loadRig } from "../../src/rig.js";
import { stream } from "../../src/fit.js";
import { fitCut, skirtPanel } from "../../src/pieces.js";
import { cutName, wardrobeCatalog } from "../../src/wardrobe.js";
import { shapeGarment } from "../../src/fashion/fit.js";

const root = new URL("../../", import.meta.url);
const load = async (name) =>
  new Uint8Array(await readFile(new URL("public/library/" + name, root)));
const json = async (name) => JSON.parse(new TextDecoder().decode(await load(name)));
const units = { Astrid: 1, Rimor: 1.17 };
// Sets that include boots or straps, and layered panels with open sides.
const skip = new Set([
  "Bottoms-140", "Bottoms-141", "Bottoms-142", "Bottoms-143", "Bottoms-144",
  "Bottoms-f6797dde0a6e89cd", "Tops-26c1db2e2c035ca5",
]);
const trouserSuits = /jumpsuit|bodysuit|flight suit|overalls/i;

function pixels(png) {
  const im = decode(png);
  const data = im.palette ? convertIndexedToRgb(im) : im.data;
  return { ...im, data, channels: data.length / (im.width * im.height) };
}
function sampler(im, channel) {
  const c = im.channels;
  if (channel === "alpha" && c !== 4 && c !== 2) return () => 255;
  const k = channel === "alpha" ? c - 1 : 0;
  return (u, v) => {
    const x = Math.max(0, Math.min(im.width - 1, Math.floor(u * im.width))),
      y = Math.max(0, Math.min(im.height - 1, Math.floor(v * im.height)));
    return im.data[(y * im.width + x) * c + k];
  };
}
async function bodyOf(lib, rig) {
  const model = await loadRig(lib, load, rig),
    { doc } = model,
    unit = units[rig];
  const body = doc.nodes.find((n) => n.name === "Body" && n.mesh != null);
  const skin = doc.meshes[body.mesh].primitives.find((q) =>
    /_Body_\d+_SKIN/.test(doc.materials[q.material].name),
  );
  return {
    ids: [...new Set(stream(model, skin.indices))],
    pos: stream(model, skin.attributes.POSITION).map((v) => v / unit),
    normal: stream(model, skin.attributes.NORMAL),
    uv: stream(model, skin.attributes.TEXCOORD_0),
  };
}

async function cloth(lib, row, rig) {
  const parts = [];
  for (const part of row.parts) {
    const { file, n, count } = part[rig];
    const data = await load("pieces/" + file);
    const f = (at, size) => new Float32Array(data.buffer, data.byteOffset + at, size);
    const solar = lib.solar?.[part.map];
    const alpha = sampler(pixels(await load(solar ?? "pieces/" + part.map)), "alpha");
    const uv = f(24 * n, 2 * n),
      index = new Uint16Array(data.buffer, data.byteOffset + 56 * n, count);
    const seen = (k) => {
      const [a, b, c] = index.subarray(k, k + 3);
      for (const [p, q, r] of [[1, 1, 1], [4, 1, 1], [1, 4, 1], [1, 1, 4]]) {
        const s = p + q + r;
        const u = (p * uv[2 * a] + q * uv[2 * b] + r * uv[2 * c]) / s,
          v = (p * uv[2 * a + 1] + q * uv[2 * b + 1] + r * uv[2 * c + 1]) / s;
        if (alpha(u, v) < 115) return false;
      }
      return true;
    };
    const tri = [];
    for (let k = 0; k < count; k += 3) if (seen(k)) tri.push(...index.subarray(k, k + 3));
    parts.push({
      pos: fitCut(f(0, 3 * n), row, units[rig], false).map((v) => v / units[rig]),
      normal: f(12 * n, 3 * n),
      tri,
    });
  }
  return parts;
}

// Is there cloth in front of this point? Möller–Trumbore along the ray.
function hit(tris, o, d, far) {
  for (let i = 0; i < tris.length; i += 9) {
    const ax = tris[i], ay = tris[i + 1], az = tris[i + 2];
    const e1x = tris[i + 3], e1y = tris[i + 4], e1z = tris[i + 5];
    const e2x = tris[i + 6], e2y = tris[i + 7], e2z = tris[i + 8];
    const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (det > -1e-12 && det < 1e-12) continue;
    const tx = o[0] - ax, ty = o[1] - ay, tz = o[2] - az;
    const u = (tx * px + ty * py + tz * pz) / det;
    if (u < 0 || u > 1) continue;
    const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
    const v = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
    if (v < 0 || u + v > 1) continue;
    const t = (e2x * qx + e2y * qy + e2z * qz) / det;
    if (t >= 0 && t < far) return true;
  }
  return false;
}
const inside = (key, x, y) =>
  key === "sleeveLength" || key === "cuffWidth"
    ? x > 0.15 && x < 0.56 && y > 1
    : x < 0.2 && y > 0.08 && y < 1.15;
function triangles(parts, key) {
  const out = [];
  for (const { pos, tri } of parts)
    for (let k = 0; k < tri.length; k += 3) {
      const [a, b, c] = [3 * tri[k], 3 * tri[k + 1], 3 * tri[k + 2]];
      if (pos[a] < -0.12 && pos[b] < -0.12 && pos[c] < -0.12) continue;
      if (/sleeve|cuff/.test(key) && Math.max(pos[a], pos[b], pos[c]) < 0.12) continue;
      out.push(pos[a], pos[a + 1], pos[a + 2]);
      for (const q of [b, c]) for (let j = 0; j < 3; j++) out.push(pos[q + j] - pos[a + j]);
    }
  return Float64Array.from(out);
}

// What the skin shows: masked skin must stay behind cloth, or the avatar has a
// hole. Bare skin must not poke out through cloth that newly covers it.
function skinState(body, hidden, parts, key) {
  const tris = triangles(parts, key),
    sleeve = /sleeve|cuff/.test(key);
  const covered = [],
    poking = [];
  for (const i of body.ids) {
    const x = body.pos[3 * i], y = body.pos[3 * i + 1], z = body.pos[3 * i + 2];
    // Both halves of the rigs mirror each other.
    if (x < 0 || !inside(key, x, y)) continue;
    const d = sleeve
      ? [0, body.normal[3 * i + 1], body.normal[3 * i + 2]]
      : [body.normal[3 * i], 0, body.normal[3 * i + 2]];
    const length = Math.hypot(...d);
    if (length < 0.2) continue;
    for (let k = 0; k < 3; k++) d[k] /= length;
    if (hidden[i]) {
      // Look slightly past the skin, towards the edge of the cloth.
      const o = sleeve ? [x + 0.012, y, z] : [x, y - 0.015, z];
      covered.push(hit(tris, o, d, 0.3));
    } else
      poking.push(
        !hit(tris, [x, y, z], d, 0.3) && hit(tris, [x, y, z], d.map((v) => -v), 0.025),
      );
  }
  return { covered, poking };
}
function safe(before, after) {
  if (before.covered.some((v, i) => v && !after.covered[i])) return false;
  let pokes = 0;
  before.poking.forEach((v, i) => (pokes += !v && after.poking[i] ? 1 : 0));
  return pokes === 0;
}

function proposals(row, parts) {
  let low = 9,
    reach = 0;
  for (const { pos, tri } of parts)
    for (const i of tri) {
      const x = Math.abs(pos[3 * i]), y = pos[3 * i + 1];
      if (x < 0.25) low = Math.min(low, y);
      if (y > 1.08) reach = Math.max(reach, x);
    }
  const name = cutName(row),
    out = {};
  const skirt = skirtPanel(row) || (row.slot === "Onepiece" && !trouserSuits.test(name)),
    legs = !skirt && row.slot !== "Tops";
  const bell = row.slot === "Bottoms" && row.parts.some((p) => p.Astrid.n === 1003);
  if (row.slot === "Tops") {
    if (low < 1.06)
      out.hemLength = { from: 1.1, to: low, less: Math.min(0.12, 0.99 - low), more: Math.min(0.12, low - 0.72) };
    out.garmentEase = { more: 0.025 };
  } else if (skirt) {
    const from = row.slot === "Onepiece" ? 0.95 : 0.93;
    // No stock hem is lifted above the middle of the thigh.
    if (low < 0.86) {
      out.hemLength = { from, to: low, less: Math.min(0.2, 0.69 - low), more: Math.min(0.22, low - (bell ? 0.49 : 0.3)) };
      out.flare = { from, to: low, more: Math.min(0.09, 0.25 * (from - low)) };
    }
  } else if (low > 0.53)
    out.hemLength = { from: 0.82, to: low, less: Math.min(0.1, 0.7 - low), more: Math.min(0.16, low - 0.53) };
  if (legs && low < 0.78)
    out.flare = { from: low < 0.3 ? 0.5 : 0.78, to: low, more: low < 0.3 ? 0.04 : 0.025, legs: true };
  if (reach > 0.2) {
    const long = reach > 0.42,
      from = long ? 0.33 : 0.15;
    if (long || reach < 0.29)
      out.sleeveLength = {
        from,
        to: reach,
        less: long ? Math.min(0.12, reach - 0.37) : Math.min(0.06, reach - 0.19),
        more: long ? Math.min(0.03, 0.57 - reach) : Math.min(0.12, 0.3 - reach),
      };
    out.cuffWidth = { from, to: reach, more: long ? 0.04 : 0.025 };
  }
  // Keep prints and pleats from stretching or bunching too far.
  for (const c of [out.hemLength, out.sleeveLength])
    if (c) {
      c.more = Math.min(c.more, 0.8 * Math.abs(c.to - c.from));
      c.less = Math.min(c.less, 0.5 * Math.abs(c.to - c.from));
    }
  return out;
}

const round = (v) => Math.round(v * 1e4) / 1e4;
async function measure(rows, lib, bodies) {
  const controls = {};
  const looks = [];
  for (const row of rows)
    for (const rig of Object.keys(units)) {
      const parts = await cloth(lib, row, rig);
      const body = bodies[rig];
      const hidden = new Uint8Array(body.pos.length / 3);
      for (const file of row.mask) {
        const mask = sampler(pixels(await load("pieces/" + file)));
        for (const i of body.ids)
          if (mask(body.uv[2 * i], body.uv[2 * i + 1]) < 128) hidden[i] = 1;
      }
      looks.push({ parts, body, hidden });
    }
  for (const [key, c] of Object.entries(proposals(rows[0], looks[0].parts))) {
    const before = looks.map((l) => skinState(l.body, l.hidden, l.parts, key));
    const limit = (max, sign) => {
      if (!(max > 0.012)) return 0;
      for (const part of [1, 0.8, 0.6, 0.45, 0.3, 0.2]) {
        const amount = max * part;
        if (amount < 0.012) break;
        // Travel has to be safe all the way, not only at its end.
        if (
          [1, 0.5].every((s) =>
            looks.every((l, i) => {
              const moved = l.parts.map((q) => ({
                tri: q.tri,
                pos: shapeGarment(q.pos, q.normal, [{ ...c, key, amount: sign * amount * s }]).pos,
              }));
              return safe(before[i], skinState(l.body, l.hidden, moved, key));
            }),
          )
        )
          return amount;
      }
      return 0;
    };
    const less = limit(c.less, -1),
      more = limit(c.more, 1);
    if (!less && !more) continue;
    controls[key] = {
      ...(c.from ? { from: c.from, to: round(c.to) } : {}),
      ...(c.legs ? { legs: true } : {}),
      ...(less ? { less: round(less) } : {}),
      ...(more ? { more: round(more) } : {}),
    };
  }
  return controls;
}

export async function measureCuts(only) {
  const lib = await json("index.json");
  const families = new Map();
  for (const row of wardrobeCatalog(await json("pieces/index.json"))) {
    const cut = row.family ?? row.id;
    if (
      !row.parts?.length || row.hidden || skip.has(cut) || /-Pleated$/.test(row.id) ||
      !["Tops", "Bottoms", "Onepiece"].includes(row.slot) || (only && !only.includes(cut))
    )
      continue;
    if (!families.has(cut)) families.set(cut, []);
    families.get(cut).push(row);
  }
  const bodies = {};
  for (const rig of Object.keys(units)) bodies[rig] = await bodyOf(lib, rig);
  const out = {};
  for (const [cut, rows] of families) {
    // Finishes can be cut differently by their texture. Check each shape once.
    const seen = new Map();
    for (const r of rows) seen.set(JSON.stringify([r.mask, r.parts.map((p) => p.map)]), r);
    const result = await measure([...seen.values()], lib, bodies);
    if (Object.keys(result).length) out[cut] = result;
  }
  return out;
}

if (!isMainThread && workerData?.fashion) {
  parentPort.postMessage(await measureCuts(workerData.fashion));
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const cuts = [
    ...new Set(
      wardrobeCatalog(await json("pieces/index.json"))
        .filter((r) => r.parts?.length)
        .map((r) => r.family ?? r.id),
    ),
  ];
  const size = Math.max(1, Math.min(6, availableParallelism() - 2));
  const results = await Promise.all(
    Array.from({ length: size }, (_, i) => {
      const work = new Worker(new URL(import.meta.url), {
        workerData: { fashion: cuts.filter((_, k) => k % size === i) },
      });
      return new Promise((resolve, reject) => work.once("message", resolve).once("error", reject));
    }),
  );
  const all = Object.assign({}, ...results);
  const text =
    "{\n" +
    Object.keys(all).sort().map((k) => "  " + JSON.stringify(k) + ": " + JSON.stringify(all[k])).join(",\n") +
    "\n}\n";
  const file = new URL("src/fashion/cuts.json", root);
  if (process.argv.includes("--check")) {
    if ((await readFile(file, "utf8")).replaceAll("\r\n", "\n") !== text)
      throw Error("src/fashion/cuts.json is out of date. Run node tools/fashion/measure.mjs");
    console.log("Garment ranges match the library.");
  } else await writeFile(file, text);
  console.log(Object.keys(all).length + " adjustable cuts");
}
