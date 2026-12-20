// Catalog thumbnails of the protective styles: composes each one on the female
// starter, then render_thumbnails.py renders it on a blank head in Blender.
//
//   node art/hair/make_thumbnails.mjs [--out <folder>] [<style> ...]
//
// Needs the VRM format add-on. Blender is found on PATH or in BLENDER.
import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { convertIndexedToRgb, decode, encode } from "fast-png";
import { compose, imageAt } from "../../src/compose.js";
import { readAvatar } from "../../src/avatar.js";
import { stream } from "../../src/fit.js";
import { sculptStarter } from "../../src/catalog.js";
import { load } from "./head.mjs";
import { styles } from "./styles.mjs";

const args = process.argv.slice(2);
const at = args.indexOf("--out");
const out = resolve(at < 0 ? fileURLToPath(new URL("../../public/library/pieces", import.meta.url)) : args.splice(at, 2)[1]);
const ids = args.length ? args : Object.keys(styles);
const blender = process.env.BLENDER || "blender";

// The slate blue of the other hair thumbnails, made from the Cool Gray map.
const slate = "#62658a";
const lib = JSON.parse(new TextDecoder().decode(await load("index.json")));
const gray = lib.hair.find((h) => h.label === "Cool Gray");
const rgb = (h) => h.match(/\w\w/g).map((c) => parseInt(c, 16));
const image = decode(await load(gray.file)),
  pixels = image.palette ? convertIndexedToRgb(image) : image.data,
  channels = pixels.length / image.width / image.height,
  ratio = rgb(slate).map((v, k) => v / rgb(gray.color)[k]);
for (let i = 0; i < pixels.length; i++) if (i % channels < 3) pixels[i] = Math.min(255, pixels[i] * ratio[i % channels]);
const map = encode({ width: image.width, height: image.height, channels, data: pixels });
lib.hair = [...lib.hair, { label: "Slate", color: slate, file: "slate" }];

const folder = await mkdtemp(join(tmpdir(), "mazat-hair-"));
try {
  // Importing a VRM takes Blender about 20 seconds, so each run imports one
  // head per material set and then only swaps the hair and scalp map.
  const dress = (id) => {
    const p = { ...sculptStarter("Yvette-Proto"), hair: "Slate", tone: 1, locks: { AllHair: "AllHair-" + id } };
    return compose(p, lib, async (n) => (n === "slate" ? map : load(n)));
  };
  // Pigtails are light and have both hair and ties.
  for (const id of ["pigtail-braids", "headwrap"])
    if (ids.some((x) => (x === "headwrap") === (id === "headwrap")))
      await writeFile(join(folder, id + ".vrm"), new Uint8Array(await dress(id)));
  const jobs = [];
  for (const id of ids) {
    if (!styles[id]) throw Error("No style " + id);
    const model = readAvatar(await dress(id)),
      { doc } = model,
      file = join(folder, id);
    const prims = doc.meshes[doc.nodes.find((n) => n.name === "Hair").mesh].primitives;
    const blocks = [],
      parts = prims.map((q) => {
        const data = [q.attributes.POSITION, q.attributes.NORMAL, q.attributes.TEXCOORD_0, q.indices].map((a) => stream(model, a));
        blocks.push(...data.map((d, i) => (i < 3 ? Float32Array.from(d) : Uint32Array.from(d))));
        return { material: doc.materials[q.material].name, n: data[0].length / 3, count: data[3].length };
      });
    await writeFile(file + ".bin", Buffer.concat(blocks.map((b) => Buffer.from(b.buffer))));
    await writeFile(file + ".png", imageAt(model, doc.materials.findIndex((m) => /_HairBack_/.test(m.name))));
    jobs.push({
      head: join(folder, (id === "headwrap" ? id : "pigtail-braids") + ".vrm"),
      hair: file + ".bin", cap: file + ".png", parts, out: join(out, "AllHair-" + id + ".webp"),
    });
  }
  const script = fileURLToPath(new URL("render_thumbnails.py", import.meta.url));
  const lanes = Math.min(2, jobs.length);
  await Promise.all(
    Array.from({ length: lanes }, async (_, n) => {
      const list = join(folder, n + ".json");
      await writeFile(list, JSON.stringify(jobs.filter((_, i) => i % lanes === n)));
      await new Promise((done, fail) => {
        const run = spawn(blender, ["-b", "--factory-startup", "--python-exit-code", "1", "--python", script, "--", list]);
        let log = "";
        for (const s of [run.stdout, run.stderr]) s.on("data", (d) => (log += d));
        run.on("error", fail);
        run.on("close", (code) => (code ? fail(Error("Blender failed\n" + log.slice(-3000))) : done()));
      });
    }),
  );
  console.log("Rendered", jobs.length, "thumbnails to", out);
} finally {
  await rm(folder, { recursive: true, force: true });
}
