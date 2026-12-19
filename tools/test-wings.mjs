import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Matrix4, Quaternion, Vector3 } from "three";
import { compose } from "../src/compose.js";
import { readAvatar } from "../src/avatar.js";
import { fromTemplate } from "../src/templates.js";
import { traits, validateTraits, wingDefaults } from "../src/traits.js";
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
  const node = doc.nodes.find((n) => n.name === "Wings");
  assert.ok(node, "Wings node");
  assert.equal(node.extras.mazatWings.style, style);
  assert.equal(node.extras.mazatWings.pose, pose);
  const skin = doc.skins[node.skin];
  // Chibi and PS2 keep only weighted joints in the skin. The rest of the
  // skeleton stays in the hierarchy for springs and clips.
  const names = skin.joints.map((j) => doc.nodes[j].name);
  assert.ok(names.every((n) => wingIndex.bones.includes(n)));
  assert.ok(names.includes("Wing_L_Arm") && names.includes("Wing_R_Arm"));
  for (const name of wingIndex.bones)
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
  assert.equal(springs.length, 6);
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
    assert.equal(clip.channels.length, 14);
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

test("live Sculpt reseats the wings without drift", async () => {
  let source;
  const recipe = { ...fromTemplate("mika"), build: "Sculpt", wings: "bat" };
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
  checkWings(model, "bat", "open");
});
