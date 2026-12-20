// Quick toon previews of the protective styles without Blender: front, side and
// back like the turnarounds.
//
//   node art/hair/preview.mjs <out folder> [--body Male] [--build Chibi] [--hair Black] [<style> ...]
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { convertIndexedToRgb, decode, encode } from "fast-png";
import { styles } from "./styles.mjs";

if (isMainThread) {
  const args = process.argv.slice(2),
    flags = {},
    ids = [];
  for (let i = 1; i < args.length; i++) args[i].startsWith("--") ? (flags[args[i].slice(2)] = args[++i]) : ids.push(args[i]);
  const out = resolve(args[0]);
  await mkdir(out, { recursive: true });
  const queue = ids.length ? ids : Object.keys(styles);
  await Promise.all(
    Array.from({ length: Math.min(4, queue.length) }, () =>
      new Promise((done, fail) => {
        const w = new Worker(fileURLToPath(import.meta.url), { workerData: { out, flags } });
        const next = () => (queue.length ? w.postMessage(queue.shift()) : w.terminate().then(done));
        w.on("message", next);
        w.on("error", fail);
        next();
      }),
    ),
  );
} else {
  const { load } = await import("./head.mjs");
  const { compose, imageAt } = await import("../../src/compose.js");
  const { readAvatar } = await import("../../src/avatar.js");
  const { sculptStarter } = await import("../../src/catalog.js");
  const { stream } = await import("../../src/fit.js");
  const lib = JSON.parse(new TextDecoder().decode(await load("index.json")));
  const { out, flags } = workerData;
  const S = 560;
  parentPort.on("message", async (id) => {
    const male = flags.body === "Male";
    const p = { ...sculptStarter(male ? "Rimor" : "Yvette-Proto"), hair: flags.hair ?? "Dark Brown", tone: Number(flags.tone ?? 27) };
    if (flags.build) p.build = flags.build;
    p.locks = { AllHair: id.includes("-") && /^AllHair/.test(id) ? id : "AllHair-" + id };
    const m = readAvatar(await compose(p, lib, load));
    const prims = m.doc.meshes.flatMap((x) => x.primitives).map((q) => {
      const png = imageAt(m, q.material),
        im = png && decode(png),
        mat = m.doc.materials[q.material];
      const px = im && (im.palette ? convertIndexedToRgb(im) : im.data);
      return {
        pos: stream(m, q.attributes.POSITION), nor: stream(m, q.attributes.NORMAL), uv: stream(m, q.attributes.TEXCOORD_0), idx: stream(m, q.indices),
        im: im && { w: im.width, h: im.height, c: px.length / im.width / im.height, d: px },
        cut: mat.alphaMode !== "OPAQUE", name: mat.name,
      };
    });
    let top = 0;
    for (const q of prims) if (/_HairBack_/.test(q.name)) for (const i of q.idx) top = Math.max(top, q.pos[3 * i + 1]);
    const span = p.build === "Chibi" ? 0.6 : male ? 0.64 : 0.57,
      cy = top - span * 0.35;
    const sheet = new Uint8Array(S * S * 3 * 3).fill(236);
    for (const [view, a] of [0, Math.PI / 2, Math.PI].entries()) {
      const depth = new Float32Array(S * S).fill(-9),
        ids = new Int32Array(S * S).fill(-1),
        c = Math.cos(a), s = Math.sin(a);
      for (const [pi, q] of prims.entries())
        for (let k = 0; k < q.idx.length; k += 3) {
          // The raised arm would hide the side view.
          if (view === 1 && [0, 1, 2].some((j) => q.pos[3 * q.idx[k + j]] > top * 0.13) && !/Hair|Mazat/.test(q.name)) continue;
          const v = [0, 1, 2].map((j) => {
            const i = q.idx[k + j], x = q.pos[3 * i], y = q.pos[3 * i + 1], z = q.pos[3 * i + 2];
            return { i, x: ((x * c - z * s) / span + 0.5) * S, y: (0.5 - (y - cy) / span) * S, z: x * s + z * c };
          });
          const area = (v[1].x - v[0].x) * (v[2].y - v[0].y) - (v[1].y - v[0].y) * (v[2].x - v[0].x);
          if (Math.abs(area) < 1e-9) continue;
          const x0 = Math.max(0, Math.floor(Math.min(v[0].x, v[1].x, v[2].x))), x1 = Math.min(S - 1, Math.ceil(Math.max(v[0].x, v[1].x, v[2].x)));
          const y0 = Math.max(0, Math.floor(Math.min(v[0].y, v[1].y, v[2].y))), y1 = Math.min(S - 1, Math.ceil(Math.max(v[0].y, v[1].y, v[2].y)));
          for (let y = y0; y <= y1; y++)
            for (let x = x0; x <= x1; x++) {
              const px = x + 0.5 - v[0].x, py = y + 0.5 - v[0].y;
              const b = (px * (v[2].y - v[0].y) - py * (v[2].x - v[0].x)) / area, e = ((v[1].x - v[0].x) * py - (v[1].y - v[0].y) * px) / area;
              if (b < 0 || e < 0 || b + e > 1) continue;
              const w = 1 - b - e, z = v[0].z * w + v[1].z * b + v[2].z * e, o = y * S + x;
              if (z <= depth[o]) continue;
              const mix = (arr, size, t) => arr[size * v[0].i + t] * w + arr[size * v[1].i + t] * b + arr[size * v[2].i + t] * e;
              let col = [200, 200, 200];
              if (q.im) {
                const { w: W, h: H, c: ch, d } = q.im, f = (t, l) => Math.min(l - 1, Math.floor((((t % 1) + 1) % 1) * l));
                const j = (f(mix(q.uv, 2, 1), H) * W + f(mix(q.uv, 2, 0), W)) * ch;
                if (q.cut && ch === 4 && d[j + 3] < 128) continue;
                col = [d[j], d[j + 1], d[j + 2]];
              }
              const nx = mix(q.nor, 3, 0) * c - mix(q.nor, 3, 2) * s, ny = mix(q.nor, 3, 1), nz = mix(q.nor, 3, 0) * s + mix(q.nor, 3, 2) * c;
              const lit = /EYE|Brow|Eyeline|Mouth/.test(q.name) || nx * 0.3 + ny * 0.55 + nz * 0.75 > 0.12 ? 1 : 0.68;
              depth[o] = z;
              ids[o] = pi;
              for (let t = 0; t < 3; t++) sheet[(y * S * 3 + view * S + x) * 3 + t] = col[t] * lit;
            }
        }
      // Ink where depth jumps.
      for (let y = 1; y < S - 1; y++)
        for (let x = 1; x < S - 1; x++) {
          const o = y * S + x, z = depth[o];
          if (ids[o] >= 0 && /Eye|Brow|Mouth|_Face_/.test(prims[ids[o]].name)) continue;
          if ([1, -1, S, -S].some((d) => depth[o + d] - z > 0.0035)) for (let t = 0; t < 3; t++) sheet[(y * S * 3 + view * S + x) * 3 + t] *= 0.25;
        }
    }
    await writeFile(resolve(out, id + ".png"), encode({ width: S * 3, height: S, channels: 3, data: sheet }));
    parentPort.postMessage(id);
  });
}
