import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import recorded from "./compatibility.json" with { type: "json" };
import saved from "./projects-v1.json" with { type: "json" };
import { readAvatar } from "../src/avatar.js";
import { compose, imageAt } from "../src/compose.js";
import { wardrobeCatalog, normalizeOutfit } from "../src/wardrobe.js";
import { bald, normalizeHair, hairStyle } from "../src/hair.js";
import { clothes, styles } from "../src/pieces.js";
import { traits } from "../src/traits.js";
import { presets, shadingFor, ranges } from "../src/shading.js";
import { sculptStarter } from "../src/catalog.js";
import { templates, fromTemplate } from "../src/templates.js";
import { buildLocks } from "../src/strands.js";
import { accents, buildGroom } from "../src/groom.js";

const load = (file) => new Uint8Array(readFileSync("public/library/" + file));
const json = (file) => JSON.parse(new TextDecoder().decode(load(file)));
const lib = json("index.json");
const rows = wardrobeCatalog(json("pieces/index.json"));
const pieces = new Map(rows.map(r => [r.id, r]));
const record = " is new. Review it and run npm run compatibility:record.";

test("app and lockfile versions agree", () => {
  assert.equal(JSON.parse(readFileSync("package.json")).version,
    JSON.parse(readFileSync("package-lock.json")).packages[""].version,
    "Bump the app with npm version so the lockfile agrees");
});

test("saved hats are still available", () => {
  assert.deepEqual(Object.keys(traits.hat).sort(), recorded.hats);
});

test("every released item still resolves in its saved slot or has a migration", () => {
  assert.equal(rows.length, pieces.size, "Duplicate piece ID");
  assert.ok(!pieces.has(bald));
  for (const r of rows) {
    const slots = r.parts ? clothes : styles;
    assert.ok(Object.hasOwn(slots, r.slot), r.id);
    const known = r.parts ? recorded.wear : recorded.locks;
    assert.ok(known[r.slot]?.includes(r.id), r.id + record);
    if (r.family) assert.ok(pieces.has(r.family), r.id + " needs its base cut");
    if (r.shape || r.groom) assert.notEqual(hairStyle(r).order, Infinity, r.id + " needs a style label");
  }
  for (const key of ["wear", "locks"]) {
    for (const [slot, ids] of Object.entries(recorded[key])) {
      for (const id of ids) {
        const old = { [key]: { [slot]: id } };
        const next = normalizeHair(normalizeOutfit(old));
        assert.deepEqual(normalizeHair(normalizeOutfit(next)), next, id);
        assert.ok(Object.keys(next[key]).length, id + " lost its replacement");
        for (const [target, item] of Object.entries(next[key])) {
          if (item === bald && key === "locks" && target === "AllHair") continue;
          const row = pieces.get(item);
          assert.ok(row && (row.slot === target || row.legacySlot === target) &&
            (key === "wear") === Boolean(row.parts), id + " no longer loads in " + slot);
        }
      }
    }
  }
});

test("all hair and both body fits have valid buffers, triangles and skin weights", () => {
  for (const row of rows) {
    const meshes = row.shape ? [row.shape] :
      row.parts?.flatMap(part => [part.Astrid, part.Rimor]) ?? [];
    for (const { file, n, count } of meshes) {
      const bytes = load("pieces/" + file);
      const offset = n * (row.shape ? 32 : 56);
      assert.ok(n > 0 && count > 0 && count % 3 === 0, file);
      assert.equal(bytes.length, offset + 2 * count, file);
      const triangles = new Uint16Array(bytes.buffer, offset, count);
      assert.ok(triangles.every(i => i < n), file);
      const attributes = new Float32Array(bytes.buffer, 0, n * 8);
      assert.ok(attributes.every(Number.isFinite), file);
      if (row.shape?.coils) {
        for (let i = 3 * n; i < 6 * n; i += 3)
          assert.ok(Math.abs(Math.hypot(...attributes.subarray(i, i + 3)) - 1) < 0.001, file);
        assert.ok(attributes.subarray(6 * n).every(x => x >= 0 && x <= 1), file);
      } else if (row.shape) {
        assert.equal(n % 5, 0, file);
        for (const mode of ["Sculpt", "Chibi", "PS2"]) {
          const mesh = buildLocks(attributes.subarray(0, n * 3), attributes.subarray(n * 6),
            mode === "Chibi", mode === "PS2");
          assert.ok(mesh.pos.length && mesh.pos.every(Number.isFinite) &&
            mesh.normal.every(Number.isFinite) && mesh.uv.every(Number.isFinite) &&
            mesh.index.length && mesh.index.every(i => i * 3 < mesh.pos.length), file + " " + mode);
        }
      } else {
        const w = new Float32Array(bytes.buffer, n * 40, n * 4);
        for (let i = 0; i < w.length; i += 4) {
          const sum = w[i] + w[i + 1] + w[i + 2] + w[i + 3];
          assert.ok(Math.abs(sum - 1) < 0.001, file + " invalid skin weights");
        }
      }
    }
  }
});

test("braids, twists and locs weave into valid meshes on every build", () => {
  const grooms = rows.filter(r => r.groom);
  assert.equal(grooms.length, 33);
  for (const row of grooms) {
    const data = json("pieces/" + row.groom.file);
    for (const c of data.cords)
      assert.ok(!c.m || c.m === "wrap" || accents.includes(c.m), row.id + " " + c.m);
    const sizes = ["Sculpt", "Chibi", "PS2"].map(mode => {
      const parts = buildGroom(data, mode);
      assert.equal(Boolean(parts.wrap), Boolean(row.groom.wrap), row.id + " needs its cloth");
      let triangles = 0;
      for (const mesh of Object.values(parts)) {
        const n = mesh.pos.length / 3;
        assert.ok(n && mesh.normal.length === n * 3 && mesh.uv.length === n * 2, row.id);
        assert.ok(mesh.pos.every(Number.isFinite) && mesh.normal.every(Number.isFinite) &&
          mesh.uv.every(Number.isFinite) && mesh.index.every(i => i < n), row.id + " " + mode);
        triangles += mesh.index.length / 3;
      }
      return triangles;
    });
    assert.ok(sizes[0] < 35000 && sizes[1] < 20000 && sizes[2] < 15000, row.id + " is too heavy: " + sizes);
    assert.ok(sizes[0] > sizes[1] && sizes[1] > sizes[2], row.id + " needs less detail on small builds");
  }
});

test("a woven style brings its own scalp, beads and cloth on both bodies", async () => {
  for (const base of ["Yvette-Proto", "Rimor"])
    for (const [id, extra] of [["fulani-braids", /Beads and ties/], ["headwrap", /Headwrap/]]) {
      const start = { ...sculptStarter(base), hair: "Black", tone: 27 };
      const worn = { ...start, locks: { AllHair: "AllHair-" + id } };
      const read = async p => {
        const m = readAvatar(await compose(p, lib, async file => load(file)));
        const { doc } = m;
        const hair = doc.meshes[doc.nodes.find(n => n.name === "Hair").mesh].primitives;
        return { doc, hair, cap: imageAt(m, doc.materials.findIndex(x => /_HairBack_/.test(x.name))) };
      };
      const a = await read(worn);
      assert.ok(a.hair.some(q => extra.test(a.doc.materials[q.material].name)), base + " " + id);
      if (id === "headwrap") continue;
      // Partings show skin, so the scalp follows the skin tone. A scalp the
      // user picked wins over the style's own.
      const b = await read({ ...worn, tone: 10 });
      assert.notDeepEqual(a.cap, b.cap, base);
      const c = await read({ ...worn, locks: { ...worn.locks, Base: "Base-001" } });
      assert.notDeepEqual(a.cap, c.cap, base);
    }
});

async function roundTrip(project) {
  const recipe = JSON.parse(JSON.stringify(project));
  const { doc } = readAvatar(await compose(recipe, lib, async file => load(file)));
  const vrm = doc.extensions.VRMC_vrm;
  assert.ok(vrm.humanoid.humanBones.head, project.name);
  assert.equal(vrm.meta.name, project.name);
  assert.ok(doc.meshes.every(m => m.primitives.length), project.name);
  assert.ok(doc.materials.some(m => m.extensions?.VRMC_materials_mtoon), project.name);
  if (["Chibi", "PS2"].includes(project.build))
    assert.equal(doc.asset.extras.mazatBuild, project.build);
  return doc;
}

test("coiled cuts share the strand texture and keep their rig across exports", async () => {
  const cuts = ["AllHair-high-short", "AllHair-afro-short"];
  const extra = rows.find(r => r.slot === "Ahoge" && r.shape);
  const hair = "Medium Brown";
  for (const build of ["Sculpt", "Chibi", "PS2"]) {
    // Each build may downsample or tint its atlas. Compare with a strand
    // cut exported through the same preset and build, not the raw PNG.
    const reference = readAvatar(await compose({
      ...fromTemplate("mika"), build, hair, locks: { AllHair: "AllHair-caesar" },
    }, lib, async file => load(file)));
    const head = reference.doc.nodes.find(n => n.name === "Hair");
    const first = reference.doc.meshes[head.mesh].primitives[0];
    const source = imageAt(reference, first.material);
    assert.ok(source?.length);
    for (const AllHair of cuts) {
      const model = readAvatar(await compose({
        ...fromTemplate("mika"), build, locks: { AllHair, Ahoge: extra.id }, hair,
        values: { hairLength: 40, hairVolume: -35 },
      }, lib, async file => load(file)));
      const { doc } = model;
      const node = doc.nodes.find(n => n.name === "Hair");
      const primitives = doc.meshes[node.mesh].primitives;
      const coils = primitives.filter(q => q.extras?.mazatCoils);
      assert.equal(coils.length, 1, build);
      const [shell] = coils;
      assert.ok(doc.accessors[shell.attributes.WEIGHTS_0].count > 0);
      assert.ok(primitives.some(q => q !== shell && q.material === shell.material));
      assert.deepEqual(imageAt(model, shell.material), source, build + " " + AllHair);
    }
  }
});

test("v1 projects from the original release and current templates export rigged VRMs", async () => {
  const seen = new Set();
  for (const p of [...saved, ...templates.map(t => fromTemplate(t.id))]) {
    const key = JSON.stringify(p);
    if (seen.has(key)) continue;
    seen.add(key);
    await roundTrip(p);
  }
});

test("old shading IDs load and every Anime preset exports with a custom override", async () => {
  for (const preset of recorded.shaders)
    assert.ok(Object.hasOwn(presets, shadingFor({ shading: { preset } }).preset));
  for (const [preset, defaults] of Object.entries(presets)) {
    assert.ok(recorded.shaders.includes(preset), preset + record);
    for (const key of Object.keys(ranges)) assert.ok(Number.isFinite(defaults[key]), preset + " " + key);
    shadingFor({ shading: { ...defaults, preset } });
    const p = { ...fromTemplate("mika"), shading: { preset, outline: 83 } };
    assert.equal(shadingFor(p).outline, 83);
    const doc = await roundTrip(p);
    if (["Hoyo", "Manga"].includes(preset)) assert.equal(doc.asset.extras.mazatStyle, preset);
  }
});
