import { readFile } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readAvatar } from "../src/avatar.js";
import { compose } from "../src/compose.js";
import { sculptStarter, validate } from "../src/catalog.js";
import { stream } from "../src/fit.js";
import { physiques, sculptSettings } from "../src/physiques.js";
import { resculpt, sculptSource } from "../src/sculpt.js";

const load = async (name) =>
  new Uint8Array(
    await readFile(new URL("../public/library/" + name, import.meta.url)),
  );
const lib = JSON.parse(new TextDecoder().decode(await load("index.json")));
const female = ["sulcus", "underfold", "rootWidth", "rootHeight", "bustLeft", "bustRight"];
const shared = ["cleft", "cleftWidth", "gluteShape", "seatFold", "seatLeft", "seatRight", "softness", "asymmetry"];
// cleftWidth and softness only change creases that exist.
const creases = { sulcus: 80, underfold: 80, cleft: 80, seatFold: 80 };

// Sculpt straight from one saved source, as the live editor does.
const rigs = {};
for (const [body, id] of [["Female", "Yvette-Proto"], ["Male", "Rimor"]]) {
  let source;
  const p = sculptStarter(id);
  const model = readAvatar(
    await compose(p, lib, load, (m) => (source = sculptSource(m))),
  );
  rigs[body] = { p, model, source };
}
function shape(body, values, preset = "Athletic") {
  const { model, source } = rigs[body];
  resculpt(model, source, body, { preset, values });
  const mesh =
    model.doc.meshes[model.doc.nodes.find((n) => n.name === "Body" && n.mesh != null).mesh];
  return mesh.primitives.map((q) => {
    const mat = model.doc.materials[q.material];
    return {
      name: mat.name,
      slot: mat.extras?.mazatFabric?.slot,
      at: stream(model, q.attributes.POSITION).slice(),
      normals: stream(model, q.attributes.NORMAL).slice(),
      used: [...new Set(stream(model, q.indices))],
    };
  });
}
const skinOf = (parts) => parts.find((q) => /_Body_\d+_SKIN/.test(q.name));
function largest(a, b) {
  let most = 0;
  for (const i of a.used)
    most = Math.max(
      most,
      Math.hypot(...[0, 1, 2].map((k) => a.at[3 * i + k] - b.at[3 * i + k])),
    );
  return most;
}

test("anatomy controls are checked and belong to the right bodies", () => {
  assert.equal(sculptSettings("Female", { values: { sulcus: 40 } }).values.sulcus, 40);
  for (const key of ["sulcus", "underfold", "cleft", "gluteShape", "seatFold", "softness"])
    assert.throws(() => sculptSettings("Female", { values: { [key]: -1 } }), key);
  for (const key of [...female, ...shared])
    for (const v of [101, NaN, Infinity, "5"])
      assert.throws(() => sculptSettings("Female", { values: { [key]: v } }), key);
  for (const key of female)
    assert.throws(() => sculptSettings("Male", { values: { [key]: 10 } }), key);
  for (const key of shared) sculptSettings("Male", { values: { [key]: 10 } });
});

test("every anatomy control moves the mesh within bounds and stays finite", () => {
  for (const [body, keys] of [["Female", [...female, ...shared]], ["Male", shared]]) {
    const base = skinOf(shape(body, Object.fromEntries(Object.entries(creases).filter(([k]) => keys.includes(k)))));
    for (const key of keys) {
      const own = Object.fromEntries(Object.entries(creases).filter(([k]) => keys.includes(k)));
      const start = key in own ? { ...own, [key]: 0 } : own;
      const from = key in own ? skinOf(shape(body, start)) : base;
      const next = skinOf(shape(body, { ...start, [key]: 100 }));
      const moved = largest(from, next);
      assert.ok(moved > 0.0015, body + " " + key + " barely moves: " + moved);
      assert.ok(moved < 0.03, body + " " + key + " moves too far: " + moved);
    }
  }
});

test("extreme combinations on every physique keep sound geometry", () => {
  for (const [body, keys] of [["Female", [...female, ...shared]], ["Male", shared]])
    for (const preset of Object.keys(physiques[body]))
      for (const sign of [1, -1]) {
        const values = Object.fromEntries(
          keys.map((k) => [k, sign < 0 && /Width|Height|Left|asym/.test(k) ? -100 : 100]),
        );
        for (const q of shape(body, values, preset))
          for (const i of q.used) {
            assert.ok([0, 1, 2].every((k) => Number.isFinite(q.at[3 * i + k])));
            const n = Math.hypot(...q.normals.subarray(3 * i, 3 * i + 3));
            assert.ok(Math.abs(n - 1) < 1e-3, body + " " + preset + " normal " + n);
          }
      }
});

test("shared controls mirror and side controls stay on their side", () => {
  const plain = skinOf(shape("Female", {}));
  const mirrored = skinOf(shape("Female", { ...creases, gluteShape: 60, rootWidth: 50 }));
  const total = (a, b, side) => {
    let sum = 0;
    for (const i of a.used) {
      if (Math.sign(a.at[3 * i]) !== side) continue;
      sum += Math.hypot(...[0, 1, 2].map((k) => a.at[3 * i + k] - b.at[3 * i + k]));
    }
    return sum;
  };
  // The rig is not vertex-for-vertex symmetric, so compare true mirror pairs.
  const cell = (x, y, z) => [x, y, z].map((v) => Math.round(v * 2e4)).join();
  const lefts = new Map(
    plain.used
      .filter((i) => plain.at[3 * i] > 1e-4)
      .map((i) => [cell(...plain.at.subarray(3 * i, 3 * i + 3)), i]),
  );
  let pairs = 0;
  for (const i of plain.used) {
    const [x, y, z] = plain.at.subarray(3 * i, 3 * i + 3);
    const j = lefts.get(cell(-x, y, z));
    if (j === undefined) continue;
    pairs++;
    for (const [k, flip] of [[0, -1], [1, 1], [2, 1]])
      assert.ok(Math.abs(mirrored.at[3 * i + k] - flip * mirrored.at[3 * j + k]) < 2e-4);
  }
  assert.ok(pairs > 500, "only " + pairs + " mirror pairs");
  for (const [key, side] of [["bustLeft", 1], ["bustRight", -1], ["seatLeft", 1], ["seatRight", -1]]) {
    const one = skinOf(shape("Female", { [key]: 80 }));
    assert.ok(total(plain, one, side) > 0.2, key);
    assert.ok(total(plain, one, -side) < 1e-6, key + " leaks across");
  }
  const tilt = skinOf(shape("Female", { asymmetry: 100 }));
  assert.ok(total(plain, tilt, 1) > 0.1 && total(plain, tilt, -1) > 0.1);
});

test("creases respond to bust, lift, separation and glute size", () => {
  const depth = (values, key) => {
    const a = skinOf(shape("Female", values)),
      b = skinOf(shape("Female", { ...values, [key]: 100 }));
    return a.used.map((i) => Math.abs(a.at[3 * i + 2] - b.at[3 * i + 2]));
  };
  const peak = (list) => list.reduce((a, v) => Math.max(a, v), 0);
  assert.ok(peak(depth({ bust: 90 }, "sulcus")) > 1.2 * peak(depth({ bust: -90 }, "sulcus")));
  assert.ok(peak(depth({ seat: 90 }, "cleft")) > 1.2 * peak(depth({ seat: -90 }, "cleft")));
  for (const [key, change] of [["underfold", "lift"], ["sulcus", "separation"]]) {
    const a = depth({ [change]: -90 }, key),
      b = depth({ [change]: 90 }, key);
    assert.ok(peak(a.map((v, i) => Math.abs(v - b[i]))) > 5e-4, key + " ignores " + change);
  }
});

test("skin sinks at least as far as the clothing over each crease", () => {
  for (const key of Object.keys(creases)) {
    const a = shape("Female", {}),
      b = shape("Female", { [key]: 100 });
    const dip = (slots) => {
      let most = 0;
      a.forEach((q, n) => {
        if (!slots(q)) return;
        for (const i of q.used) {
          const back = key === "cleft" || key === "seatFold" ? 1 : -1;
          most = Math.max(most, back * (b[n].at[3 * i + 2] - q.at[3 * i + 2]));
        }
      });
      return most;
    };
    const skin = dip((q) => /_Body_\d+_SKIN/.test(q.name));
    const cloth = dip((q) => ["Tops", "Bottoms"].includes(q.slot));
    assert.ok(cloth <= skin * 0.6, key + " cloth " + cloth + " skin " + skin);
  }
});

test("live edits never drift and zero restores the original sculpt", () => {
  const first = shape("Female", {});
  for (let i = 0; i < 5; i++) shape("Female", { ...creases, bustLeft: 60, asymmetry: -70 });
  const last = shape("Female", {});
  first.forEach((q, n) => assert.deepEqual(q.at, last[n].at));
  const zeros = shape("Female", Object.fromEntries([...female, ...shared].map((k) => [k, 0])));
  first.forEach((q, n) => assert.deepEqual(q.at, zeros[n].at));
});

test("exports bake the anatomy on Anime and PS2 and keep the rig", async () => {
  const build = async (values, build) => {
    const p = { ...sculptStarter("Yvette-Proto"), build };
    p.sculpt = { preset: "Athletic", values };
    validate(JSON.parse(JSON.stringify(p)), lib);
    return readAvatar(await compose(p, lib, load));
  };
  await Promise.all(
    ["Sculpt", "PS2"].map(async (style) => {
      const [a, b] = await Promise.all([build({}, style), build(creases, style)]);
      const read = (m) => {
        const mesh = m.doc.meshes[m.doc.nodes.find((n) => n.name === "Body" && n.mesh != null).mesh];
        return stream(m, mesh.primitives[0].attributes.POSITION);
      };
      assert.notDeepEqual(read(a), read(b));
      assert.ok(read(b).every(Number.isFinite));
      const bones = (m) => m.doc.extensions.VRMC_vrm.humanoid;
      assert.deepEqual(bones(a), bones(b));
      assert.deepEqual(a.doc.nodes.map((n) => n.name), b.doc.nodes.map((n) => n.name));
      assert.equal(a.doc.materials.length, b.doc.materials.length);
    }),
  );
});
