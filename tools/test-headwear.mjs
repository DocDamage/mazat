import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { compose } from "../src/compose.js";
import { readAvatar } from "../src/avatar.js";
import { fromTemplate } from "../src/templates.js";
import { traits, validateTraits } from "../src/traits.js";
import { facewearDefaults, headwearDefaults, hidesHair } from "../src/headwear.js";
import { stream } from "../src/fit.js";

const load = async (name) =>
  new Uint8Array(await readFile(new URL("../public/library/" + name, import.meta.url)));
const lib = JSON.parse(new TextDecoder().decode(await load("index.json")));
const make = async (id, options) => readAvatar(await compose({ ...fromTemplate(id), ...options }, lib, load));
const hairParts = (model) => {
  const { doc } = model;
  const hair = doc.nodes.find((n) => n.name === "Hair" && n.mesh != null);
  return doc.meshes[hair.mesh].primitives.map((q) => ({ q, m: doc.materials[q.material] }));
};
const top = (model, test) => {
  let y = -Infinity;
  for (const { q, m } of hairParts(model))
    if (test(m.name)) {
      const pos = stream(model, q.attributes.POSITION);
      for (let i = 1; i < pos.length; i += 3) y = Math.max(y, pos[i]);
    }
  return y;
};

test("headwear and face wear validate with three colours", () => {
  assert.deepEqual(Object.keys(traits.headwear), Object.keys(headwearDefaults));
  assert.deepEqual(Object.keys(traits.facewear), Object.keys(facewearDefaults));
  validateTraits({ headwear: "hood", headwearColors: { tertiary: "#112233" }, facewear: "shades" });
  assert.throws(() => validateTraits({ headwear: "tophat" }));
  assert.throws(() => validateTraits({ facewearColors: { accent: "#112233" } }));
  assert.throws(() => validateTraits({ headwearColors: { primary: "red" } }));
});

test("every piece rides the head on each build", async () => {
  for (const [key, defaults] of [["headwear", headwearDefaults], ["facewear", facewearDefaults]])
    for (const id of Object.keys(defaults))
      for (const [who, build] of [["mika", "Sculpt"], ["elio", "Sculpt"], ["nox", "PS2"], ["momo", "Chibi"]]) {
        const model = await make(who, { [key]: id, build });
        const ours = hairParts(model).filter(({ m }) => m.name.startsWith("Mazat · ") && m.extras?.ornament);
        assert.ok(ours.length >= 2, `${id} on ${who} ${build}`);
        // Closed helmets take the hair off; everything else keeps it.
        const hair = hairParts(model).some(({ m }) => !m.extras?.ornament);
        assert.equal(hair, !hidesHair.has(id), `${id} hair on ${who} ${build}`);
      }
});

test("visors glow and the headset rests on the hair", async () => {
  const lit = (model, name) => hairParts(model).find(({ m }) => m.name === "Mazat · " + name)?.m.emissiveFactor;
  assert.ok(lit(await make("mika", { headwear: "visor-helmet" }), "helmet visor")?.some((v) => v > 0));
  assert.ok(lit(await make("mika", { facewear: "shinobi-mask" }), "shinobi slits")?.some((v) => v > 0));
  for (const id of ["mika", "elio"]) {
    const model = await make(id, { headwear: "headset" });
    const hair = top(model, (n) => !n.startsWith("Mazat")),
      band = top(model, (n) => n === "Mazat · headset band");
    assert.ok(band > hair && band - hair < 0.03, `${id} band ${band} over hair ${hair}`);
  }
});
