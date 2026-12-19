import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { decode, encode } from "fast-png";
import { readAvatar } from "../src/avatar.js";
import { sculptStarter, validate } from "../src/catalog.js";
import { compose, imageAt } from "../src/compose.js";
import { applyDecal, compositeRGBA, rgba, tipColor } from "../src/materials/layers.js";
import { clayRGBA, noirRGBA } from "../src/render/palettes.js";
import { selectPiece } from "../src/pieces.js";
import { wardrobeCatalog } from "../src/wardrobe.js";

const load = async (f) => new Uint8Array(readFileSync("public/library/" + f));
const json = (f) => JSON.parse(readFileSync("public/library/" + f, "utf8"));
const lib = { ...json("index.json"), pieces: wardrobeCatalog(json("pieces/index.json")) };
const png = (width, height, data) => encode({ width, height, channels: 4, data: new Uint8Array(data) });
const base64 = (bytes) => Buffer.from(bytes).toString("base64");
const starter = () => sculptStarter("Yvette-Proto");
const build = async (p) => readAvatar(await compose(structuredClone(p), lib, load));
const image = (model, test) => {
  const i = model.doc.materials.findIndex((m) => test.test(m.name));
  assert.ok(i >= 0, "missing " + test);
  return rgba(imageAt(model, i), 8192);
};
const hairName = /_Hair_\d+_HAIR/;

test("layers composite in linear light", () => {
  const red = [255, 0, 0, 255],
    blue = [0, 0, 255, 128];
  assert.deepEqual([...compositeRGBA(red, [0, 0, 0, 0])], red);
  assert.deepEqual([...compositeRGBA([9, 9, 9, 0], blue)], blue);
  // A half-covered white over black is 188 in sRGB, not 128.
  assert.ok(Math.abs(compositeRGBA([0, 0, 0, 255], [255, 255, 255, 255], 0.5)[0] - 188) <= 1);
  assert.throws(() => compositeRGBA(red, blue, 2));
});

test("decals keep the size and cutout of the texture below", () => {
  const base = png(4, 2, Array.from({ length: 8 }, (_, i) => [200, 200, 200, i % 2 ? 255 : 0]).flat());
  const mark = png(2, 1, [255, 0, 0, 255, 0, 0, 0, 0]);
  const out = rgba(applyDecal(base, mark, 100));
  assert.deepEqual([out.width, out.height], [4, 2]);
  assert.deepEqual([...out.data.slice(4, 8)], [255, 0, 0, 255]);
  assert.equal(out.data[3], 0);
  assert.deepEqual([...out.data.slice(12, 16)], [200, 200, 200, 255]);
  assert.equal(applyDecal(base, mark, 0), base);
});

test("tips fade from the root color and keep shading", () => {
  const rows = Array.from({ length: 16 }, () => [240, 200, 120, 255, 120, 100, 60, 255]).flat();
  const { data } = rgba(tipColor(png(2, 16, rows), "#2040ff", 50));
  assert.deepEqual([...data.slice(0, 8)], rows.slice(0, 8));
  const end = data.slice(-8);
  assert.ok(end[2] > end[0], "tip is blue");
  assert.ok(end[6] < end[2], "the darker strand stays darker");
});

test("noir removes color and respects its mask, clay is one hue", () => {
  const px = new Uint8Array([200, 40, 40, 200, 40, 40, 200, 255]);
  const out = noirRGBA(px, new Uint8Array([0, 255]));
  assert.ok(out[0] === out[1] && out[1] === out[2] && out[3] === 200);
  assert.deepEqual([...out.slice(4)], [40, 40, 200, 255]);
  const clay = clayRGBA(px, 0);
  assert.deepEqual([...clay.slice(0, 3)], [...clay.slice(4, 7)]);
});

test("invalid layers are rejected", () => {
  const image = base64(png(1, 1, [1, 2, 3, 255]));
  const check = (extra) => validate({ ...starter(), ...extra }, lib);
  check({ decals: { body: { image, opacity: 40 } }, hairTips: { color: "#ff00aa", start: 20 } });
  for (const bad of [
    { decals: { body: { image: "data:image/png;base64," + image } } },
    { decals: { body: { image, opacity: 101 } } },
    { decals: { body: { image, extra: 1 } } },
    { decals: [] },
    { hairTips: { color: "pink" } },
    { hairTips: { start: 20 } },
    { shading: { preset: "Noir", accent: "Nope" } },
    { generation: { version: 1, seed: -1 } },
  ])
    assert.throws(() => check(bad), JSON.stringify(Object.keys(bad)));
});

test("skin decals and hair tips reach the exported textures", async () => {
  const plain = await build(starter());
  const mark = base64(png(1, 1, [0, 200, 0, 255]));
  const made = await build({
    ...starter(),
    decals: { body: { image: mark }, face: { image: mark, opacity: 50 } },
    hairTips: { color: "#e02080", start: 30 },
  });
  const skin = /_Body_00_SKIN/i,
    face = /_Face_00_SKIN/i;
  const { data } = image(made, skin);
  assert.deepEqual([...data.slice(0, 3)], [0, 200, 0]);
  assert.notDeepEqual(image(made, face).data, image(plain, face).data);
  const a = image(plain, hairName),
    b = image(made, hairName);
  assert.deepEqual(b.data.slice(0, 4 * a.width), a.data.slice(0, 4 * a.width), "roots");
  assert.notDeepEqual(b.data.slice(-4 * a.width), a.data.slice(-4 * a.width), "tips");
});

test("noir keeps only the chosen accent and clay is uniform", async () => {
  const saturation = ({ data }) => {
    let most = 0;
    for (let i = 0; i < data.length; i += 4)
      if (data[i + 3])
        most = Math.max(most, Math.max(...data.slice(i, i + 3)) - Math.min(...data.slice(i, i + 3)));
    return most;
  };
  const noir = await build({ ...starter(), shading: { preset: "Noir" } });
  assert.ok(saturation(image(noir, hairName)) <= 1);
  assert.ok(saturation(image(noir, /_EyeIris_/)) > 30);
  const clay = await build({ ...starter(), shading: { preset: "Clay" } });
  const { data } = image(clay, hairName);
  const ratio = (i) => data[i] / data[i + 2];
  for (let i = 0; i < data.length; i += 4000) assert.ok(Math.abs(ratio(i) - 205 / 168) < 0.04);
});

test("changing a garment drops only its own decal", () => {
  const p = starter();
  const image = base64(png(1, 1, [1, 2, 3, 255]));
  p.decals = { body: { image }, "Tops-028.0": { image }, "Bottoms-118.0": { image } };
  selectPiece(p, "Tops", "Tops-007", lib.pieces);
  assert.deepEqual(Object.keys(p.decals).sort(), ["Bottoms-118.0", "body"]);
});

test("face sliders move the face and leave other vertices alone", async () => {
  const points = async (values) => {
    const p = starter();
    p.values = { ...p.values, ...values };
    const { doc, binary } = await build(p);
    const { primitives } = doc.meshes.find((m) => /Face/.test(m.name));
    const a = doc.accessors[primitives[0].attributes.POSITION],
      v = doc.bufferViews[a.bufferView];
    const at = binary.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0);
    return new Float32Array(binary.buffer.slice(at, at + a.count * 12));
  };
  const before = await points({});
  for (const key of ["cheeks", "noseWidth", "noseHeight", "lips"]) {
    const after = await points({ [key]: 100 });
    assert.equal(after.length, before.length);
    let most = 0,
      moved = 0;
    for (let i = 0; i < after.length; i++) {
      const d = Math.abs(after[i] - before[i]);
      most = Math.max(most, d);
      if (d > 1e-6) moved++;
    }
    assert.ok(most > 0.0008 && most < 0.012, key + " moves " + most);
    assert.ok(moved < after.length * 0.75, key + " stays local");
  }
});
