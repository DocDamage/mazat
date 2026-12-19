import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Matrix4, Quaternion, Vector3 } from "three";
import { compose } from "../src/compose.js";
import { readAvatar } from "../src/avatar.js";
import { fromTemplate } from "../src/templates.js";
import { traits, validateTraits, wingDefaults, wingGroups } from "../src/traits.js";
import { decode } from "fast-png";
import { tintWings, wingRig } from "../src/wings.js";
import { bindMatrices, resculpt, sculptSource } from "../src/sculpt.js";

const load = async (name) =>
  new Uint8Array(
    await readFile(new URL("../public/library/" + name, import.meta.url)),
  );
const lib = JSON.parse(new TextDecoder().decode(await load("index.json")));
const wingIndex = JSON.parse(
  new TextDecoder().decode(await load("wings/index.json")),
);

function worlds(doc) {
  const world = [];
  function walk(i, parent) {
    const n = doc.nodes[i];
    const m = new Matrix4().compose(
      new Vector3(...(n.translation ?? [0, 0, 0])),
      new Quaternion(...(n.rotation ?? [0, 0, 0, 1])),
      new Vector3(...(n.scale ?? [1, 1, 1])),
    );
    world[i] = parent ? m.premultiply(parent) : m;
    for (const c of n.children ?? []) walk(c, world[i]);
  }
  for (const i of doc.scenes[doc.scene ?? 0].nodes) walk(i, null);
  return world;
}
const at = (world, i) => new Vector3().setFromMatrixPosition(world[i]);

// The rest pose must equal the bind pose, with roots seated behind the
// shoulder blades, springs on the outer joints and every flight clip.
function checkWings(model, style, pose) {
  const { doc } = model;
  const rig = wingRig(wingIndex, wingIndex.styles.find((s) => s.id === style));
  const node = doc.nodes.find((n) => n.name === "Wings");
  assert.ok(node, "Wings node");
  assert.equal(node.extras.mazatWings.style, style);
  assert.equal(node.extras.mazatWings.pose, pose);
  const skin = doc.skins[node.skin];
  // Chibi and PS2 keep only weighted joints in the skin. The rest of the
  // skeleton stays in the hierarchy for springs and clips.
  const names = skin.joints.map((j) => doc.nodes[j].name);
  assert.ok(names.every((n) => rig.bones.includes(n)));
  assert.ok(names.includes("Wing_L_Arm") && names.includes("Wing_R_Arm"));
  for (const name of rig.bones)
    assert.ok(doc.nodes.some((n) => n.name === name), name);
  const world = worlds(doc);
  const binds = bindMatrices(model, skin);
  skin.joints.forEach((j, k) => {
    const m = world[j].clone().multiply(new Matrix4().fromArray(binds, 16 * k));
    m.elements.forEach((v, i) =>
      assert.ok(Math.abs(v - (i % 5 === 0 ? 1 : 0)) < 1e-4, doc.nodes[j].name),
    );
  });
  const bones = doc.extensions.VRMC_vrm.humanoid.humanBones;
  const chest = at(world, bones.upperChest.node);
  const roots = ["Wing_L_Root", "Wing_R_Root"].map((n) =>
    doc.nodes.findIndex((x) => x.name === n),
  );
  for (const [side, root] of roots.entries()) {
    const p = at(world, root);
    assert.ok(p.z < chest.z - 0.03 && p.z > chest.z - 0.2, "root depth " + p.z);
    assert.ok(Math.abs(p.y - chest.y - 0.06) < 0.06, "root height " + p.y);
    assert.ok(Math.sign(p.x) === (side ? -1 : 1) && Math.abs(p.x) < 0.1);
  }
  const springs = doc.extensions.VRMC_springBone.springs.filter((s) =>
    s.name.startsWith("Wing "),
  );
  // Character Lab's motion drives every joint, so its wings have no springs.
  assert.equal(springs.length, rig.springs.length);
  for (const s of springs) {
    assert.match(doc.nodes[s.joints[0].node].name, /_Flex$/);
    assert.match(doc.nodes[s.joints.at(-1).node].name, /_Tip$/);
  }
  const clips = doc.animations.filter((a) => a.name.startsWith("Wings "));
  assert.deepEqual(clips.map((a) => a.name).sort(), [
    "Wings Flap",
    "Wings Folded",
    "Wings Glide",
    "Wings Open",
  ]);
  assert.equal(clips[0].name, pose === "open" ? "Wings Open" : "Wings Folded");
  for (const clip of clips) {
    assert.equal(clip.channels.length, rig.animated.length);
    const input = doc.accessors[clip.samplers[0].input];
    assert.equal(input.min[0], 0);
    assert.ok(input.max[0] > 0.5);
  }
  const position = doc.accessors[
    doc.meshes[node.mesh].primitives[0].attributes.POSITION
  ];
  assert.ok([...position.min, ...position.max].every(Number.isFinite));
  return position.max[0] - position.min[0];
}

test("wing options are optional and validated", () => {
  validateTraits({ wings: "bat" });
  validateTraits({
    wings: "dragon",
    wingColors: { primary: "#112233", tertiary: "#FFEECC" },
    wingPose: "folded",
  });
  assert.throws(() => validateTraits({ wings: "angel" }));
  assert.throws(() => validateTraits({ wingColors: { accent: "#aabbcc" } }));
  assert.throws(() => validateTraits({ wingColors: { primary: "red" } }));
  assert.throws(() => validateTraits({ wingPose: "spread" }));
});

test("library wing styles match the editor's palettes", () => {
  assert.deepEqual(
    wingIndex.styles.map((s) => s.id),
    Object.keys(traits.wings),
  );
  for (const s of wingIndex.styles)
    assert.deepEqual(s.colors, Object.values(wingDefaults[s.id]), s.id);
});

test("wings bind in their rest pose on Sculpt, Chibi and PS2", async () => {
  const build = async (id, build, wings, wingPose) =>
    readAvatar(
      await compose(
        { ...fromTemplate(id), build, wings, ...(wingPose ? { wingPose } : {}) },
        lib,
        load,
      ),
    );
  const anime = checkWings(await build("mika", "Sculpt", "feathered"), "feathered", "open");
  checkWings(await build("elio", "Sculpt", "dragon", "folded"), "dragon", "folded");
  const chibi = checkWings(await build("mika", "Chibi", "feathered"), "feathered", "open");
  assert.ok(chibi < anime * 0.95, "Chibi wings scale with the body");
  checkWings(await build("mika", "PS2", "fairy"), "fairy", "open");
});

test("every Character Lab set is listed once and has sound geometry", async () => {
  const lab = wingIndex.styles.filter((s) => s.lab);
  assert.equal(lab.length, 60);
  assert.equal(new Set(lab.map((s) => s.lab)).size, 60);
  assert.deepEqual(Object.values(wingGroups).flat().sort(), Object.keys(traits.wings).sort());
  for (const s of lab) {
    const { n, half, count, parts } = s.mesh;
    const bytes = await load("wings/" + s.mesh.file);
    const index = new Uint16Array(bytes.slice(21 * n).buffer, 0, count);
    assert.ok(n + half <= 65535, s.id);
    assert.equal(parts.flatMap((p) => p.counts).reduce((a, b) => a + b), count);
    let at = 0;
    for (const { counts } of parts)
      counts.forEach((size, clasp) => {
        for (const i of index.subarray(at, (at += size)))
          assert.ok(clasp ? i >= half && i < n : i < half, s.id);
      });
    for (let i = 0; i < n; i++) {
      const w = bytes.subarray(17 * n + 4 * i, 17 * n + 4 * i + 4);
      assert.equal(w[0] + w[1] + w[2] + w[3], 255, s.id);
    }
  }
});

test("Character Lab wings bind on every body style", async () => {
  for (const [template, build, wings, wingPose] of [
    ["mika", "Sculpt", "blazing-fire"],
    ["elio", "Sculpt", "cyber-jet-thruster", "folded"],
    ["mika", "Chibi", "monarch-butterfly"],
    ["mika", "PS2", "pit-fiend"],
  ])
    checkWings(
      readAvatar(
        await compose(
          { ...fromTemplate(template), build, wings, ...(wingPose ? { wingPose } : {}) },
          lib,
          load,
        ),
      ),
      wings,
      wingPose ?? "open",
    );
});

test("Character Lab paint is untouched until a color changes", async () => {
  const png = await load("wings/angelic-white.png");
  const base = wingDefaults["angelic-white"];
  assert.equal(tintWings(png, base, { ...base }), png);
  const before = decode(png).data,
    after = decode(tintWings(png, base, { ...base, primary: "#d04060" })).data;
  const mean = (d, k) => d.reduce((s, v, i) => s + (i % 3 === k ? v : 0), 0);
  assert.ok(mean(after, 1) < mean(before, 1) * 0.95);
});

for (const wings of ["bat", "blazing-fire"]) test("live Sculpt reseats the wings without drift: " + wings, async () => {
  let source;
  const recipe = { ...fromTemplate("mika"), build: "Sculpt", wings };
  const model = readAvatar(
    await compose(recipe, lib, load, (m) => (source = sculptSource(m))),
  );
  const root = () => {
    const i = model.doc.nodes.findIndex((n) => n.name === "Wing_L_Root");
    return [...model.doc.nodes[i].translation];
  };
  const before = root();
  resculpt(model, source, "Female", recipe.sculpt);
  resculpt(model, source, "Female", recipe.sculpt);
  root().forEach((v, i) => assert.ok(Math.abs(v - before[i]) < 1e-6));
  resculpt(model, source, "Female", { preset: "Curvy" });
  checkWings(model, wings, "open");
});
