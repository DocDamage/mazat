import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, rm } from "node:fs/promises";
import { readdirSync } from "node:fs";
import { dirname } from "node:path";
import cuts from "../src/fashion/cuts.json" with { type: "json" };
import { fashionControls, setFashion, shapeGarment, validateFashion } from "../src/fashion/fit.js";
import { fashionStyles, garmentText, matches } from "../src/fashion/search.js";
import { measureCuts } from "./fashion/measure.mjs";
import { wardrobeCatalog } from "../src/wardrobe.js";
import { selectPiece } from "../src/pieces.js";
import { sculptStarter } from "../src/catalog.js";
import { compose } from "../src/compose.js";
import { readAvatar } from "../src/avatar.js";
import { stream } from "../src/fit.js";
import { createCharacter } from "./create.mjs";

const load = async (name) =>
  new Uint8Array(await readFile(new URL("../public/library/" + name, import.meta.url)));
const json = async (name) => JSON.parse(new TextDecoder().decode(await load(name)));
const lib = await json("index.json"),
  catalog = wardrobeCatalog(await json("pieces/index.json"));
const skirt = "Bottoms-104";
const wearing = (starter = "Yvette-Proto") => {
  const p = sculptStarter(starter);
  selectPiece(p, "Bottoms", skirt, catalog);
  return p;
};
function cloth(bytes) {
  const model = readAvatar(bytes),
    { doc } = model;
  const body = doc.nodes.find((n) => n.name === "Body");
  const q = doc.meshes[body.mesh].primitives.find(
    (q) => doc.materials[q.material].extras?.mazatFabric?.slot === "Bottoms",
  );
  const pos = stream(model, q.attributes.POSITION),
    normal = stream(model, q.attributes.NORMAL);
  assert.ok(pos.every(Number.isFinite) && normal.every(Number.isFinite));
  let low = 9,
    wide = 0;
  for (let i = 0; i < pos.length; i += 3) {
    low = Math.min(low, pos[i + 1]);
    wide = Math.max(wide, Math.abs(pos[i]));
  }
  return { low, wide };
}

test("saved garment ranges match the stock meshes", async () => {
  const only = [skirt, "Tops-019", "Onepiece-011", "Bottoms-126"];
  const fresh = await measureCuts(only);
  for (const id of only) assert.deepEqual(fresh[id], cuts[id], id);
});

test("every control moves its garment without folding the cloth", () => {
  for (const [id, controls] of Object.entries(cuts))
    for (const [key, c] of Object.entries(controls))
      for (const amount of [c.more, c.less && -c.less].filter(Boolean)) {
        const h = 1e-3;
        for (let y = 0.1; y < 1.3; y += 0.06)
          for (const x of [0.05, 0.1, 0.25, 0.4, 0.5]) {
            const { pos } = shapeGarment(
              new Float64Array([x, y, 0.08, x + h, y, 0.08, x, y + h, 0.08, x, y, 0.08 + h]),
              new Float64Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]),
              [{ ...c, key, amount }],
            );
            const [a, b, d] = [3, 6, 9].map((j) => [0, 1, 2].map((k) => (pos[j + k] - pos[k]) / h));
            const det =
              a[0] * (b[1] * d[2] - b[2] * d[1]) - a[1] * (b[0] * d[2] - b[2] * d[0]) + a[2] * (b[0] * d[1] - b[1] * d[0]);
            assert.ok(det > 0.02, id + " " + key + " folds at " + [x, y]);
          }
      }
});

test("hem and flare reach the exported VRM on both rigs", async () => {
  for (const starter of ["Yvette-Proto", "Rimor"]) {
    const stock = cloth(await compose(wearing(starter), lib, load));
    const p = wearing(starter);
    setFashion(p, skirt, "hemLength", 100);
    setFashion(p, skirt, "flare", 100);
    const edited = cloth(await compose(p, lib, load));
    assert.ok(stock.low - edited.low > 0.1, starter + " hem");
    assert.ok(edited.wide - stock.wide > 0.02, starter + " flare");
  }
});

test("hem and flare reach the PS2 build on both rigs", async () => {
  for (const starter of ["Yvette-Proto", "Rimor"]) {
    const p = { ...wearing(starter), build: "PS2" };
    const stock = cloth(await compose(p, lib, load));
    setFashion(p, skirt, "hemLength", 100);
    setFashion(p, skirt, "flare", 100);
    const edited = cloth(await compose(p, lib, load));
    assert.ok(stock.low - edited.low > 0.1, starter + " hem");
    assert.ok(edited.wide - stock.wide > 0.02, starter + " flare");
  }
});

test("the CLI saves garment edits and builds the same VRM as the editor", async () => {
  const fashion = { version: 1, edits: { [skirt]: { hemLength: 60, flare: 30 } } };
  const out = await createCharacter({ body: "Female", wear: { Bottoms: skirt }, fashion }, "fashion-test");
  try {
    const saved = JSON.parse(await readFile(out.project, "utf8"));
    assert.deepEqual(saved.fashion, fashion);
    assert.deepEqual(new Uint8Array(await readFile(out.vrm)), await compose(saved, lib, load));
  } finally {
    await rm(dirname(out.project), { recursive: true, force: true });
  }
  await assert.rejects(
    createCharacter({ body: "Female", wear: { Bottoms: "Bottoms-001" }, fashion }, "fashion-test"),
    /not in wear/,
  );
});

test("neutral settings and Chibi keep the stock garment", async () => {
  const p = wearing();
  const stock = await compose(p, lib, load);
  assert.deepEqual(await compose({ ...p, fashion: { version: 1, edits: {} } }, lib, load), stock);
  const edited = { ...p, fashion: { version: 1, edits: { [skirt]: { hemLength: 80 } } } };
  assert.deepEqual(
    cloth(await compose({ ...edited, build: "Chibi" }, lib, load)),
    cloth(await compose({ ...p, build: "Chibi" }, lib, load)),
  );
  assert.deepEqual(fashionControls(catalog.find((r) => r.id === skirt), "Chibi"), {});
});

test("edits follow a finish, leave with the garment and reject bad values", () => {
  const p = wearing();
  setFashion(p, skirt, "flare", 40);
  const finish = catalog.find((r) => r.family === skirt && r.id !== skirt);
  selectPiece(p, "Bottoms", finish.id, catalog);
  assert.deepEqual(p.fashion.edits, { [finish.id]: { flare: 40 } });
  selectPiece(p, "Bottoms", "Bottoms-001", catalog);
  assert.equal(p.fashion, undefined);
  const bad = (edits) => () => validateFashion({ fashion: { version: 1, edits } }, catalog);
  assert.throws(bad({ [skirt]: { hemLength: -10 } }), /from 0/);
  assert.throws(bad({ [skirt]: { hemLength: 101 } }));
  assert.throws(bad({ [skirt]: { sleeveLength: 10 } }), /support/);
  assert.throws(bad({ [skirt]: { constructor: 1 } }), /Unknown/);
  assert.throws(bad({ missing: {} }), /Unknown garment/);
});

test("search finds cuts by name, finish, style and translation", () => {
  const row = catalog.find((r) => r.id === skirt);
  assert.ok(fashionStyles(row).includes("Skirts"));
  assert.ok(matches(garmentText(row, catalog), "pleat SKIRT"));
  assert.ok(!matches(garmentText(row, catalog), "pleat jeans"));
  assert.ok(matches(garmentText(row, catalog, (s) => (s === "Skirts" ? "Évasée" : s)), "evasee"));
});

test("the scripted garments dress both rigs together", async () => {
  const ids = readdirSync(new URL("../art/fashion/garments/", import.meta.url))
    .filter((f) => f.endsWith(".mjs"))
    .map((f) => f.slice(0, -4));
  const rows = ids.map((id) => catalog.find((r) => r.id === id));
  assert.ok(rows.every(Boolean), "every scripted garment is in the catalog");
  assert.ok(cuts["Tops-camp-shirt"].hemLength && cuts["Bottoms-wide-cargo"].flare);
  // Wear one garment of each compatible slot at a time (Onepiece replaces Tops and Bottoms).
  const bySlot = Map.groupBy(rows, (r) => r.slot);
  const separateSlots = ["Tops", "Bottoms", "Outerwear"].filter((s) => bySlot.has(s));
  const outfits = [];
  const sepRounds = Math.max(0, ...separateSlots.map((s) => bySlot.get(s).length));
  for (let k = 0; k < sepRounds; k++)
    outfits.push(new Map(separateSlots.flatMap((s) => (bySlot.get(s)[k] ? [[s, bySlot.get(s)[k]]] : []))));
  for (const row of bySlot.get("Onepiece") ?? [])
    outfits.push(new Map([["Onepiece", row]]));
  for (const outfit of outfits) {
    for (const starter of ["Yvette-Proto", "Rimor"]) {
      const p = sculptStarter(starter);
      for (const [slot, row] of outfit) selectPiece(p, slot, row.id, catalog);
      const model = readAvatar(await compose(p, lib, load)),
        { doc } = model;
      const body = doc.nodes.find((n) => n.name === "Body");
      const count = new Map();
      for (const q of doc.meshes[body.mesh].primitives) {
        const slot = doc.materials[q.material].extras?.mazatFabric?.slot;
        if (!outfit.has(slot)) continue;
        const pos = stream(model, q.attributes.POSITION);
        assert.ok(pos.length && pos.every(Number.isFinite), starter + " " + slot);
        count.set(slot, (count.get(slot) ?? 0) + 1);
      }
      for (const [slot, row] of outfit) assert.equal(count.get(slot), row.parts.length, `${starter} ${row.id}`);
    }
  }
});