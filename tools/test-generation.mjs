import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readAvatar } from "../src/avatar.js";
import { sculptStarter, validate } from "../src/catalog.js";
import { compose } from "../src/compose.js";
import { applyRecipePatch, recipeDiff, recipePolicies } from "../src/generation/recipe-patch.js";
import { blendValues, rng } from "../src/generation/seed.js";
import { randomCharacter, varyCharacter } from "../src/generation/variant.js";
import { templates, fromTemplate } from "../src/templates.js";
import { wardrobeCatalog } from "../src/wardrobe.js";

const load = async (f) => new Uint8Array(readFileSync("public/library/" + f));
const json = (f) => JSON.parse(readFileSync("public/library/" + f, "utf8"));
const lib = { ...json("index.json"), pieces: wardrobeCatalog(json("pieces/index.json")) };

test("the generator is fixed across platforms", () => {
  const next = rng(1);
  assert.deepEqual(
    [next(), next(), next()].map((v) => v * 2 ** 32),
    [270369, 67634689, 2647435461],
  );
  assert.deepEqual(blendValues({ a: 0, b: 10 }, { a: 10, b: 20 }, 0.5, new Set(["b"])), { a: 5, b: 10 });
});

test("every seed gives a valid, repeatable character", () => {
  const seen = new Set();
  for (let seed = 0; seed < 400; seed++)
    for (const body of ["Female", "Male"]) {
      const p = validate(randomCharacter(seed, lib, { body }), lib);
      assert.deepEqual(randomCharacter(seed, lib, { body }), p);
      seen.add(JSON.stringify({ ...p, name: "", generation: 0 }));
    }
  assert.ok(seen.size > 795, seen.size + " of 800 differ");
  assert.throws(() => randomCharacter(-1, lib));
  assert.throws(() => randomCharacter(1.5, lib));
  assert.throws(() => randomCharacter(1, lib, { body: "Other" }));
});

test("variations leave locked sections and the source alone", () => {
  const fields = {
    Face: (p) => [p.iris, p.eyeColor, p.brow, p.lip, p.values.jaw, p.values.cheeks],
    Hair: (p) => [p.locks, p.hair, p.hairTips, p.values.hairLength, p.values.hairVolume],
    Body: (p) => [p.tone, p.sculpt],
    Clothes: (p) => [p.wear, p.outfit, p.tints, p.textures, p.fashion],
  };
  for (const { id } of templates) {
    const source = fromTemplate(id);
    const copy = structuredClone(source);
    for (const name of Object.keys(fields)) {
      const p = validate(varyCharacter(source, 99, lib, { locked: [name] }), lib);
      assert.deepEqual(fields[name](p), fields[name](source), id + " " + name);
    }
    const all = varyCharacter(source, 5, lib, { locked: Object.keys(fields) });
    delete all.generation;
    assert.deepEqual(all, copy);
    assert.deepEqual(source, copy);
  }
  assert.throws(() => varyCharacter(fromTemplate("mika"), 1, lib, { locked: ["Soul"] }));
});

test("generated characters compile in every style", async () => {
  for (const [seed, build] of [[11, "Sculpt"], [12, "PS2"], [13, "Chibi"]]) {
    const p = randomCharacter(seed, lib, { build });
    const { doc } = readAvatar(await compose(p, lib, load));
    assert.ok(doc.extensions.VRMC_vrm.humanoid.humanBones.head);
  }
});

test("patches are checked, atomic and reported", () => {
  const p = sculptStarter("Rimor");
  const copy = structuredClone(p);
  const policies = recipePolicies(p, lib);
  const run = (...ops) =>
    applyRecipePatch(p, ops.map(([path, value]) => ({ path, value })), policies, (q) => validate(q, lib));
  const tint = Object.keys(p.tints)[0];
  const next = run(
    ["sculpt.values.legLength", 40],
    ["values.cheeks", 25],
    ["tints." + tint, "#112233"],
    ["hairTips.color", "#ff8800"],
    ["shading.lighting", "Warm"],
  );
  assert.equal(next.tints[tint], "#112233");
  assert.equal(next.sculpt.values.legLength, 40);
  assert.deepEqual(
    recipeDiff(p, next).map((r) => r.path).sort(),
    ["hairTips", "sculpt.values", "shading.lighting", "tints." + tint, "values.cheeks"],
  );
  assert.equal(run(["shading.lighting", "Warm"], ["shading.lighting", null]).shading.lighting, undefined);
  for (const bad of [
    ["source", "x"],
    ["__proto__.polluted", 1],
    ["values.__proto__", 1],
    ["values.cheeks", 101],
    ["values.cheeks", "5"],
    ["sculpt.values.abRows", 12345],
    ["tints.Other.0", "#112233"],
    ["hairTips.start", 20],
    ["name", ""],
  ])
    assert.throws(() => run(["values.jaw", 5], bad), bad[0]);
  assert.throws(() => run());
  assert.equal({}.polluted, undefined);
  assert.deepEqual(p, copy);
});
