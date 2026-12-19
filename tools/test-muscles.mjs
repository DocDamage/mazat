import { readFile } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";
import { decode, encode } from "fast-png";
import { muscleKey, paintMuscles } from "../src/muscles.js";
import { readAvatar } from "../src/avatar.js";
import { compose, imageAt } from "../src/compose.js";
import { stream } from "../src/fit.js";
import { patterns, sculptSettings } from "../src/physiques.js";
import { fromTemplate } from "../src/templates.js";

const load = async (name) =>
  new Uint8Array(
    await readFile(new URL("../public/library/" + name, import.meta.url)),
  );
const lib = JSON.parse(new TextDecoder().decode(await load("index.json")));
const size = 512;
const plain = encode({
  width: size,
  height: size,
  channels: 3,
  data: new Uint8Array(size * size * 3).fill(200),
});

test("ab lines are symmetric, stay on the stomach and change with rows", () => {
  const seen = new Set();
  for (const abRows of [4, 6, 8]) {
    const { data } = decode(
      paintMuscles(plain, { abLines: 100, obliques: 100, abRows }),
    );
    let inked = 0;
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const v = data[(y * size + x) * 3];
        assert.equal(v, data[(y * size + size - 1 - x) * 3]);
        if (v === 200) continue;
        inked++;
        assert.ok(
          y > 0.29 * size &&
            y < 0.48 * size &&
            Math.abs(x - size / 2) < 0.1 * size,
        );
      }
    assert.ok(inked > 300);
    seen.add(inked);
  }
  assert.equal(seen.size, 3);
  assert.equal(muscleKey({ abRows: 8, abs: 50 }), "");
});
test("ab settings are checked on both bodies", () => {
  for (const body of ["Female", "Male"]) {
    assert.equal(
      sculptSettings(body, {
        preset: "Slim",
        values: { abs: 50, abLines: 100, obliques: 1, abRows: 8 },
      }).values.abRows,
      8,
    );
    for (const values of [
      { abs: -1 },
      { abLines: 101 },
      { obliques: -5 },
      { abRows: 5 },
    ])
      assert.throws(() => sculptSettings(body, { preset: "Slim", values }));
  }
});
test("pec lines stay on the chest and belong to male bodies", () => {
  const { data } = decode(paintMuscles(plain, { pecLines: 100 }));
  let inked = 0;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const v = data[(y * size + x) * 3];
      assert.equal(v, data[(y * size + size - 1 - x) * 3]);
      if (v === 200) continue;
      inked++;
      assert.ok(y > 0.18 * size && y < 0.3 * size);
    }
  assert.ok(inked > 300);
  assert.equal(
    sculptSettings("Male", { values: { pecs: 40, pecLines: 80 } }).values
      .pecLines,
    80,
  );
  for (const key of ["pecs", "pecLines"]) {
    assert.throws(() => sculptSettings("Female", { values: { [key]: 10 } }));
    assert.throws(() => sculptSettings("Male", { values: { [key]: -1 } }));
  }
});
test("every pattern paints its own region, and only staggered abs are uneven", () => {
  const seen = new Set();
  for (const [key, { lines, choices }] of Object.entries(patterns))
    for (const value of Object.values(choices)) {
      const { data } = decode(
        paintMuscles(plain, { [lines]: 100, [key]: value }),
      );
      seen.add(key + Buffer.from(data).toString("base64"));
      let even = true;
      for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++) {
          const v = data[(y * size + x) * 3];
          if (v !== data[(y * size + size - 1 - x) * 3]) even = false;
          if (v === 200) continue;
          const u = Math.abs((x + 0.5) / size - 0.5);
          assert.ok(y > 0.14 * size && y < 0.48 * size);
          assert.ok(
            lines === "backLines" ? u > 0.16 && u < 0.27 : u < 0.1,
            key,
          );
        }
      assert.equal(even, key !== "abStyle" || value !== choices.Staggered);
    }
  assert.equal(seen.size, 12);
  assert.throws(() => sculptSettings("Male", { values: { backStyle: 3 } }));
});
test("muscle shapes raise the body and keep skin beneath a fitted top", async () => {
  for (const [id, muscle] of [
    ["mika", "abs"],
    ["elio", "abs"],
    ["elio", "pecs"],
    ["mika", "lats"],
    ["elio", "lats"],
  ]) {
    const build = async (amount) => {
      const p = { ...fromTemplate(id), build: "Sculpt" };
      p.sculpt = {
        ...p.sculpt,
        preset: p.sculpt?.preset ?? "Athletic",
        values: { ...p.sculpt?.values, [muscle]: amount },
      };
      const model = readAvatar(await compose(p, lib, load));
      const mesh =
        model.doc.meshes[
          model.doc.nodes.find((n) => n.name === "Body" && n.mesh != null).mesh
        ];
      return mesh.primitives.map((q) => ({
        name: model.doc.materials[q.material].name,
        at: stream(model, q.attributes.POSITION).slice(),
        used: new Set(stream(model, q.indices)),
      }));
    };
    const [flat, full] = [await build(0), await build(100)];
    let cloth = 0,
      skin = 0;
    flat.forEach((part, k) => {
      for (const i of part.used) {
        const d =
          (muscle === "lats" ? -1 : 1) *
          (full[k].at[3 * i + 2] - part.at[3 * i + 2]);
        assert.ok(d > -1e-6 && d < 0.0135, id + " " + part.name);
        if (/_SKIN/.test(part.name)) skin = Math.max(skin, d);
        else if (/^Tops/.test(part.name)) cloth = Math.max(cloth, d);
      }
    });
    assert.ok(
      cloth > 0.005 && cloth >= skin - 5e-4,
      id + " " + cloth + " " + skin,
    );
  }
});
test("limb lines land on the limbs of both bodies and nowhere else", async () => {
  for (const id of ["mika", "elio"])
    for (const key of ["armLines", "legLines"]) {
      const build = async (amount) => {
        const p = { ...fromTemplate(id), build: "Sculpt", wear: {} };
        p.sculpt = { preset: "Athletic", values: { [key]: amount } };
        const model = readAvatar(await compose(p, lib, load));
        const i = model.doc.materials.findIndex((m) =>
          /_Body_\d+_SKIN/.test(m.name),
        );
        return { model, i, image: decode(imageAt(model, i)) };
      };
      const before = (await build(0)).image,
        { model, i, image } = await build(100);
      const { doc } = model;
      const body =
        doc.meshes[
          doc.nodes.find((n) => n.name === "Body" && n.mesh != null).mesh
        ];
      const part = body.primitives.find((q) => q.material === i);
      const pos = stream(model, part.attributes.POSITION),
        uv = stream(model, part.attributes.TEXCOORD_0),
        all = stream(model, part.indices);
      let arm = 0,
        leg = 0,
        other = 0;
      const { width, height, channels } = image;
      for (let k = 0; k < all.length; k += 3) {
        const at = [0, 1, 2].map((n) => all[k + n]);
        const mean = (list, size, n) =>
          at.reduce((a, j) => a + list[size * j + n], 0) / 3;
        const x = Math.floor(mean(uv, 2, 0) * width),
          y = Math.floor(mean(uv, 2, 1) * height),
          o = (y * width + x) * channels;
        if (image.data[o] >= before.data[o] * 0.97) continue;
        const px = Math.abs(mean(pos, 3, 0)),
          py = mean(pos, 3, 1);
        if (px > 0.13 && py > 0.95) arm++;
        else if (py < 0.95) leg++;
        else other++;
      }
      const [hit, miss] = key === "armLines" ? [arm, leg] : [leg, arm];
      assert.ok(
        hit > 20 && !miss && !other,
        [id, key, arm, leg, other].join(" "),
      );
    }
});
