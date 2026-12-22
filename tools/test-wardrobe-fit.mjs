import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { decode } from "fast-png";
import {
  wardrobeCatalog,
  normalizeOutfit,
  rackEntries,
} from "../src/wardrobe.js";
import { bald, defaultScalp, hairRack, normalizeHair } from "../src/hair.js";
import { selectPiece } from "../src/pieces.js";
import { brows, sculptStarter, validate } from "../src/catalog.js";
import { traits, validateTraits } from "../src/traits.js";
import { compose, editableParts, imageAt } from "../src/compose.js";
import { readAvatar } from "../src/avatar.js";
import { fitBrows, stream } from "../src/fit.js";
import { loadRig } from "../src/rig.js";
import { fromTemplate } from "../src/templates.js";

const load = async (name) =>
  new Uint8Array(
    await readFile(new URL("../public/library/" + name, import.meta.url)),
  );
const lib = JSON.parse(new TextDecoder().decode(await load("index.json")));
const catalog = wardrobeCatalog(
  JSON.parse(new TextDecoder().decode(await load("pieces/index.json"))),
);

test("pleated finishes and dye masks use the complete source UV rectangle", async () => {
  for (const id of ["Bottoms-106", "Bottoms-108"]) {
    const row = catalog.find((r) => r.id === id);
    const atlas = decode(await load(lib.solar[row.parts[0].map]));
    const zone = decode(await load("pieces/" + row.zone.file));
    assert.deepEqual([atlas.width, atlas.height], [1024, 512], id);
    assert.deepEqual([zone.width, zone.height], [atlas.width, atlas.height]);
    assert.ok(zone.data.subarray(-zone.width * 16).some(Boolean), id);
    if (atlas.channels === 4)
      assert.ok(
        atlas.data
          .subarray(-atlas.width * 4)
          .every((x, i) => i % 4 !== 3 || x > 114),
        id,
      );
  }
});

test("leather set replaces separates and retired cuts reopen safely", () => {
  const p = sculptStarter("Yvette-Proto");
  const id = "Tops-26c1db2e2c035ca5";
  const retired = "Bottoms-8390ec170bdb1a5f";
  assert.ok(!catalog.some((r) => r.family === retired));
  assert.ok(
    !rackEntries(catalog, "Tops", "Female").some((r) => r.family === id),
  );
  assert.ok(
    rackEntries(catalog, "Onepiece", "Female").some((r) => r.family === id),
  );
  assert.ok(!catalog.some((r) => r.id === "Bottoms-129"));
  p.wear.Bottoms = "Bottoms-129";
  p.tints["Bottoms-129.0.primary"] = "#443322";
  const oat = normalizeOutfit(p);
  assert.equal(oat.wear.Bottoms, "Bottoms-104");
  assert.ok(!oat.tints["Bottoms-129.0.primary"]);
  p.wear.Bottoms = retired;
  p.tints[retired + ".0"] = "#707070";
  const migrated = normalizeOutfit(p);
  assert.equal(migrated.wear.Bottoms, "Bottoms-104");
  assert.ok(!migrated.tints[retired + ".0"]);
  p.wear.Tops = id;
  const old = normalizeOutfit(p);
  selectPiece(p, "Onepiece", id, catalog);
  assert.deepEqual(old.wear, p.wear);
  assert.ok(!p.wear.Tops && !p.wear.Bottoms && p.wear.InnerBottom);
});

test("poncho and lace panels have normalized weights without finger joints", async () => {
  const p = sculptStarter("Yvette-Proto");
  selectPiece(p, "Outerwear", "Outerwear-Initial_010", catalog);
  selectPiece(p, "Bottoms", "Bottoms-137", catalog);
  const model = readAvatar(await compose(p, lib, load));
  const { doc } = model;
  const body = doc.nodes.find((n) => n.name === "Body");
  const bones = doc.skins[body.skin].joints.map((i) => doc.nodes[i].name);
  let checked = 0;
  for (const q of doc.meshes[body.mesh].primitives) {
    const info = doc.materials[q.material].extras?.mazatFabric;
    if (!info || !["Bottoms", "Outerwear"].includes(info.slot)) continue;
    if (info.slot === "Bottoms") assert.ok(info.bell);
    const weights = stream(model, q.attributes.WEIGHTS_0);
    const joints = stream(model, q.attributes.JOINTS_0);
    for (const i of new Set(stream(model, q.indices))) {
      let sum = 0;
      for (let j = i * 4; j < i * 4 + 4; j++) {
        sum += weights[j];
        if (weights[j] > 0)
          assert.doesNotMatch(bones[joints[j]], /Thumb|Finger|Hand/);
      }
      assert.ok(Math.abs(sum - 1) < 0.001);
    }
    checked++;
  }
  assert.equal(checked, 4);
});

test("seamless suit takes the masked body surface and keeps its dye channel", async () => {
  const p = sculptStarter("Yvette-Proto");
  p.wear.Tops = "Tops-140";
  p.wear.InnerTop = "InnerTop-Initial_010";
  const key = p.wear.InnerTop + ".0";
  p.tints = { [key]: "#922838" };
  const model = readAvatar(await compose(p, lib, load));
  const { doc } = model;
  const parts =
    doc.meshes[doc.nodes.find((n) => n.name === "Body").mesh].primitives;
  const skin = parts.find((q) => /_Body_/.test(doc.materials[q.material].name));
  const suit = parts.find(
    (q) => doc.materials[q.material].extras?.mazatFabric?.key === key,
  );
  assert.deepEqual(suit.attributes, skin.attributes);
  const vertices = new Set(stream(model, suit.indices));
  assert.ok(vertices.size > 4000);
  const pos = stream(model, skin.attributes.POSITION);
  for (const j of stream(model, skin.indices))
    assert.ok(pos[j * 3 + 1] > 1.299);
  const { data, width, height } = decode(imageAt(model, suit.material));
  const sample = (u, v) =>
    4 * (Math.floor(v * height) * width + Math.floor(u * width));
  assert.equal(data[sample(0.55, 0.248) + 3], 0);
  const arm = sample(0.84, 0.349);
  assert.equal(data[arm + 3], 255);
  assert.ok(data[arm] > 2 * data[arm + 1]);
});
test("both Onyx outfits keep the forearms, wrists and hands visible", async () => {
  for (const id of ["Onepiece-109", "Onepiece-110"]) {
    const row = catalog.find((r) => r.id === id);
    const { data, width, height, channels } = decode(
      await load("pieces/" + row.mask[0]),
    );
    for (const [u, v] of [
      [0.79, 0.36],
      [0.6, 0.08],
      [0.63, 0.14],
      [0.66, 0.79],
    ]) {
      for (const x of [u, 1 - u])
        assert.ok(
          data[
            (Math.floor(v * height) * width + Math.floor(x * width)) * channels
          ] >= 128,
          id,
        );
    }
  }
});
test("butterfly panels follow the skirt on both rigs", async () => {
  const gown = catalog.find((r) => r.id === "Onepiece-112");
  for (const rig of ["Astrid", "Rimor"]) {
    const read = async (part) => {
      const { file, n } = gown.parts[part][rig];
      const buf = await load("pieces/" + file);
      return {
        pos: new Float32Array(buf.buffer, buf.byteOffset, 3 * n),
        joints: new Uint16Array(buf.buffer, buf.byteOffset + 32 * n, 4 * n),
        uv: new Float32Array(buf.buffer, buf.byteOffset + 24 * n, 2 * n),
      };
    };
    const skirt = await read(1);
    for (const part of [0, 2]) {
      const panel = await read(part);
      for (let i = 0; i < panel.pos.length / 3; i++) {
        if (panel.uv[2 * i + 1] < 0.82) continue;
        assert.ok(
          Math.abs(panel.pos[3 * i + 1] - skirt.pos[3 * i + 1]) < 0.035,
        );
        if ([97, 113, 287, 303].includes(Math.round(panel.uv[2 * i] * 400)))
          assert.deepEqual(
            panel.joints.slice(4 * i, 4 * i + 4),
            skirt.joints.slice(4 * i, 4 * i + 4),
          );
      }
    }
  }
});
test("retired robe outfits reopen with separates and without stale fabric edits", () => {
  for (const id of ["Tops-6742d2ec49e19676", "Tops-80d0c92afccac01a"]) {
    assert.ok(!catalog.some((x) => x.id === id));
    const p = normalizeOutfit({
      wear: { Onepiece: id, Shoes: "Shoes-011" },
      tints: { [id + ".1"]: "#aaccee" },
    });
    assert.deepEqual(p.wear, {
      Shoes: "Shoes-011",
      Tops: "Tops-001",
      Bottoms: "Bottoms-118",
    });
    assert.deepEqual(p.tints, {});
  }
});
test("hats, short cuts and shirts survive head binding and VRM export", async () => {
  assert.throws(() => validateTraits({ hat: "missing" }));
  assert.throws(() => validateTraits({ hatColors: { primary: "red" } }));
  assert.throws(() => validateTraits({ hatColors: { unknown: "#112233" } }));
  const cuts = ["caesar", "quiff", "ivy", "curtains", "tempest", "ronin"];
  const shirts = ["Combat", "Polo", "Oxford", "Henley"];
  for (const [i, hat] of Object.keys(traits.hat).entries()) {
    const p = sculptStarter(i % 2 ? "Yvette-Proto" : "Rimor");
    p.build = ["Sculpt", "Chibi", "PS2"][i % 3];
    p.hat = hat;
    p.hatColors = { primary: "#ba2077" };
    const id = "Tops-" + shirts[i % shirts.length];
    selectPiece(p, "Tops", id, catalog);
    selectPiece(p, "AllHair", i < cuts.length ? "AllHair-" + cuts[i] : bald, catalog);
    const model = readAvatar(await compose(p, lib, load));
    const { doc } = model;
    assert.ok(doc.materials.some(m => m.extras?.mazatFabric?.key?.startsWith(id + ".")), id);
    const head = doc.extensions.VRMC_vrm.humanoid.humanBones.head.node;
    const hair = doc.nodes.find(n => n.name === "Hair" && n.mesh != null);
    const part = doc.meshes[hair.mesh].primitives.find(q =>
      doc.materials[q.material].name.endsWith(traits.hat[hat]));
    assert.ok(part, hat);
    assert.ok(doc.materials[part.material].extensions?.VRMC_materials_mtoon, hat);
    const tex = decode(imageAt(model, part.material));
    assert.deepEqual([...tex.data.slice(0, 3)], [186, 32, 119], hat);
    const a = part.attributes;
    assert.ok(stream(model, a.POSITION).every(Number.isFinite), hat);
    const weights = stream(model, a.WEIGHTS_0);
    const joints = stream(model, a.JOINTS_0);
    assert.ok(joints.length > 0);
    for (let j = 0; j < joints.length; j += 4) {
      assert.equal(doc.skins[hair.skin].joints[joints[j]], head, hat);
      assert.equal(weights[j], 1, hat);
    }
  }
});

test("ear color overrides are optional and validated by channel", () => {
  validateTraits({ ears: "deer" });
  validateTraits({
    ears: "cat",
    earColors: { primary: "#142233", tertiary: "#FBCA13" },
  });
  assert.throws(() => validateTraits({ earColors: { shade: "#aaccee" } }));
  assert.throws(() => validateTraits({ earColors: { primary: "blue" } }));
});
test("male ribbed tank has a high back, covered straps and an open neckline", async () => {
  const { width, height, data } = decode(await load("pieces/ribbed-tank.png"));
  const alpha = (x, y) =>
    data[
      4 *
        (Math.floor((y * height) / 400) * width +
          Math.floor((x * width) / 400)) +
        3
    ];
  for (const [x, y] of [
    [100, 78],
    [300, 78],
    [225, 49],
    [175, 49],
    [281, 58],
    [119, 58],
  ])
    assert.ok(alpha(x, y) > 128, [x, y].join(","));
  assert.ok(alpha(200, 63) < 128);
});

const bun = "AllHair-9d94523aea539770";
const usedMaterials = ({ doc }) =>
  doc.meshes.flatMap((mesh) =>
    mesh.primitives.map((q) => doc.materials[q.material].name),
  );

test("shared bun tile preserves old projects and retired hime reopens as Side braid", () => {
  const coiled = "AllHair-d8ef7bb1655122d1";
  const retired = "AllHair-3ca2030c14e052a4";
  const rows = catalog.filter((r) => [bun, coiled].includes(r.id));
  assert.equal(rows.length, 2);
  assert.deepEqual(hairRack(rows).map((r) => r.id), [bun]);
  assert.deepEqual(hairRack(rows, coiled).map((r) => r.id), [coiled]);
  assert.ok(!catalog.some((r) => r.id === retired));
  const p = normalizeHair({ locks: { AllHair: retired, Base: "Base-001" } });
  assert.deepEqual(p.locks, { AllHair: "AllHair-229", Base: "Base-001" });
  assert.ok(catalog.some((r) => r.id === p.locks.AllHair));
});

test("automatic scalp uses the chosen color and Bald removes both hair layers", async () => {
  const p = sculptStarter("Yvette-Proto");
  p.hair = "Blue";
  selectPiece(p, "AllHair", bun);
  const cap = async () => {
    const model = readAvatar(await compose(p, lib, load));
    const i = model.doc.materials.findIndex((m) => /_HairBack_/.test(m.name));
    return imageAt(model, i);
  };
  const automatic = await cap();
  selectPiece(p, "Base", defaultScalp);
  assert.deepEqual(automatic, await cap());
  const { data } = decode(automatic);
  const a = data.findIndex((v, i) => i % 4 === 3 && v === 255);
  assert.ok(a > 0 && data[a - 1] > data[a - 3]);
  selectPiece(p, "AllHair", bald);
  assert.deepEqual(p.locks, { AllHair: bald });
  for (const build of ["Sculpt", "Chibi", "PS2"]) {
    const model = readAvatar(await compose({ ...p, build }, lib, load));
    assert.ok(model.doc.meshes.every((m) => m.primitives.length));
    assert.ok(!usedMaterials(model).some((n) => /_Hair(Back)?_/.test(n)));
  }
  const dog = readAvatar(await compose({ ...p, ears: "dog" }, lib, load));
  assert.ok(usedMaterials(dog).some((n) => /dog ears/.test(n)));
});

test("PS2 portrait fades across the forehead on both starters", async () => {
  for (const id of ["Rimor", "Yvette-Proto"]) {
    const p = { ...sculptStarter(id), build: "PS2" };
    const model = readAvatar(await compose(p, lib, load));
    const face = model.doc.materials.findIndex((m) => /_Face_.*SKIN/.test(m.name));
    const { data, width, height, channels } = decode(imageAt(model, face));
    const row = Math.floor((124 * height) / 400);
    const stride = width * channels;
    for (let j = row - 2; j <= row + 2; j++) {
      const k = j * stride + channels * Math.floor(width / 2);
      for (let c = 0; c < 3; c++)
        assert.ok(Math.abs(data[k + c] - data[k + c - stride]) < 16, id);
    }
  }
});

test("eyebrow color preserves alpha, follows hair on request and survives VRM export", async () => {
  const p = sculptStarter("Yvette-Proto");
  delete p.browColor; // Pre-picker projects use the original texture.
  assert.throws(() => validate({ ...p, browColor: "red" }, lib), /swatch/);
  const render = async (recipe) => {
    const model = readAvatar(await compose(recipe, lib, load));
    assert.ok(editableParts(model.doc).brows);
    const index = model.doc.materials.findIndex((m) => /_FaceBrow_/.test(m.name));
    return decode(imageAt(model, index)).data;
  };
  function checkColor(data, expected) {
    const peak = [0, 0, 0];
    const low = [255, 255, 255];
    for (let i = 0; i < data.length; i += 4)
      if (data[i + 3] > 140)
        for (let j = 0; j < 3; j++) {
          peak[j] = Math.max(peak[j], data[i + j]);
          low[j] = Math.min(low[j], data[i + j]);
        }
    assert.deepEqual(low, expected, "Baked dark strokes leaked into tint");
    assert.deepEqual(peak, expected);
  }
  const original = await render(p);
  const custom = await render({ ...p, browColor: "#ef6655" });
  checkColor(custom, [239, 102, 85]);
  const alpha = (data) => data.filter((_, i) => i % 4 === 3);
  assert.deepEqual(alpha(custom), alpha(original));
  assert.deepEqual(await render({ ...p, browColor: "" }), original);
  checkColor(
    await render({ ...p, build: "Chibi", brow: 153, browColor: "#ef6655" }),
    [239, 102, 85],
  );
  const linked = { ...sculptStarter("Rimor"), build: "PS2", brow: 110, browColor: "hair" };
  for (const hair of ["Red", "Black"]) {
    const hex = lib.hair.find((h) => h.label === hair).color;
    checkColor(await render({ ...linked, hair }), hex.match(/\w\w/g).map((v) => parseInt(v, 16)));
  }
});

test("all library brow textures fit inside each rig's brow triangles", async () => {
  const masks = new Map();
  for (const style of brows) {
    const { data, width, height } = decode(await load("features/brow-" + style + ".png"));
    const visible = [];
    for (let i = 0; i < data.length; i += 4)
      if (data[i + 3]) visible.push(i / 4);
    masks.set(style, { visible, width, height });
  }
  for (const rig of Object.keys(lib.rigs)) {
    const model = await loadRig(lib, load, rig, "Face");
    const face = model.doc.meshes[model.doc.nodes.find((n) => n.name === "Face").mesh];
    const q = face.primitives.find((p) =>
      /_FaceBrow_/.test(model.doc.materials[p.material].name),
    );
    const original = model.binary.slice();
    const count = model.doc.accessors[q.indices].count;
    for (const [style, { visible, width, height }] of masks) {
      model.binary.set(original);
      model.doc.accessors[q.indices].count = count;
      fitBrows(model, style);
      const uv = stream(model, q.attributes.TEXCOORD_0);
      const idx = stream(model, q.indices);
      const covered = new Uint8Array(width * height);
      const point = (i) => [uv[i * 2] * width, uv[i * 2 + 1] * height];
      const edge = ([a, b], [c, d], x, y) =>
        (c - a) * (y - b) - (x - a) * (d - b);
      for (let j = 0; j < idx.length; j += 3) {
        const [a, b, c] = Array.from(idx.subarray(j, j + 3), point);
        const left = Math.min(a[0], b[0], c[0]);
        const top = Math.min(a[1], b[1], c[1]);
        for (let y = Math.floor(top) + 0.5; y < Math.max(a[1], b[1], c[1]); y++)
          for (let x = Math.floor(left) + 0.5; x < Math.max(a[0], b[0], c[0]); x++) {
            const s = edge(a, b, x, y), t = edge(b, c, x, y), u = edge(c, a, x, y);
            if (s * t >= 0 && t * u >= 0 && u * s >= 0)
              covered[Math.floor(y) * width + Math.floor(x)] = 1;
          }
      }
      assert.ok(visible.every((i) => covered[i]), rig + " crops brow " + style);
    }
  }
});

test("a top hanging over trousers moves with their front panel", async () => {
  await Promise.all(
    [
      ["Tops-007", "Bottoms-004"],
      ["Tops-009", "Bottoms-010"],
    ].map(async ([Tops, Bottoms]) => {
      const recipe = fromTemplate("mika");
      const model = readAvatar(
        await compose({ ...recipe, build: "Sculpt", wear: { ...recipe.wear, Tops, Bottoms } }, lib, load),
      );
      const { doc } = model;
      const body = doc.nodes.find((n) => n.name === "Body");
      const { joints } = doc.skins[body.skin];
      const hips = joints.indexOf(doc.extensions.VRMC_vrm.humanoid.humanBones.hips.node);
      // Average pelvis influence on the cloth in front of the fly.
      const pelvis = (slot) => {
        let sum = 0,
          count = 0;
        for (const { attributes: a, indices, material } of doc.meshes[body.mesh].primitives) {
          if (doc.materials[material].extras?.mazatFabric?.slot !== slot) continue;
          const [pos, ids, weights] = [a.POSITION, a.JOINTS_0, a.WEIGHTS_0].map((i) => stream(model, i));
          for (const i of new Set(stream(model, indices))) {
            const [x, y, z] = pos.subarray(3 * i, 3 * i + 3);
            if (Math.abs(x) > 0.05 || y < 0.79 || y > 0.87 || z < 0.06) continue;
            const on = [0, 1, 2, 3].map((k) => weights[4 * i + k]);
            assert.ok(Math.abs(on.reduce((s, w) => s + w) - 1) < 1e-3);
            count++;
            on.forEach((w, k) => (sum += ids[4 * i + k] === hips ? w : 0));
          }
        }
        assert.ok(count, slot);
        return sum / count;
      };
      const gap = pelvis("Bottoms") - pelvis("Tops");
      assert.ok(Math.abs(gap) < 0.2, `${Tops} over ${Bottoms}: ${gap}`);
    }),
  );
});
