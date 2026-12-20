import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { compose } from "../src/compose.js";
import { readAvatar } from "../src/avatar.js";
import { fromTemplate } from "../src/templates.js";
import { traits, validateTraits } from "../src/traits.js";
import { physiques } from "../src/physiques.js";
import { tailBones } from "../src/races.js";

const load = async (name) =>
  new Uint8Array(await readFile(new URL("../public/library/" + name, import.meta.url)));
const lib = JSON.parse(new TextDecoder().decode(await load("index.json")));
const make = async (id, options) => readAvatar(await compose({ ...fromTemplate(id), ...options }, lib, load));
const hairMaterials = (model) => {
  const { doc } = model;
  const hair = doc.nodes.find((n) => n.name === "Hair" && n.mesh != null);
  return doc.meshes[hair.mesh].primitives.map((q) => doc.materials[q.material].name);
};

test("race traits and their colours validate", () => {
  for (const key of ["horns", "tusks", "tail"]) assert.ok(Object.keys(traits[key]).length);
  assert.ok(traits.ears.elf && traits.ears.orc && traits.facialHair.braided);
  validateTraits({ horns: "ram", hornColors: { primary: "#112233" }, tail: "wolf", tailColors: { secondary: "#ffffff" } });
  assert.throws(() => validateTraits({ horns: "unicorn" }));
  assert.throws(() => validateTraits({ hornColors: { tertiary: "#112233" } }));
  assert.throws(() => validateTraits({ tailColors: { primary: "red" } }));
  assert.ok(physiques.Male.Dwarf && physiques.Female.Dwarf);
});

test("pointed ears take the face skin, horns and tusks ride the head", async () => {
  for (const id of ["mika", "elio"]) {
    const plain = hairMaterials(await make(id, {}));
    const raced = hairMaterials(await make(id, { ears: "elf", horns: "demon", tusks: "large" }));
    assert.ok(raced.some((n) => /_Face_\d+_SKIN/.test(n)) && !plain.some((n) => /_Face_\d+_SKIN/.test(n)), id + " elf ears");
    assert.ok(raced.includes("Mazat · demon horns"), id + " horns");
    assert.ok(raced.includes("Mazat · tusks"), id + " tusks");
    // Fur ears are not drawn under skin ears.
    assert.ok(!raced.some((n) => n.endsWith(" ears")));
  }
});

test("beast heads add a skin-toned muzzle on every build", async () => {
  assert.throws(() => validateTraits({ beastColors: { primary: "#zzzzzz" } }));
  validateTraits({ beast: "wolf", beastColors: { secondary: "#ffffff" } });
  for (const beast of Object.keys(traits.beast))
    for (const [id, build] of [["mika", "Sculpt"], ["elio", "Sculpt"], ["nox", "PS2"], ["momo", "Chibi"]]) {
      const names = hairMaterials(await make(id, { beast, build }));
      assert.ok(names.includes(`Mazat · ${beast} jaw`), `${beast} ${id} jaw`);
      assert.ok(names.includes(`Mazat · ${beast} teeth`), `${beast} ${id} teeth`);
      assert.ok(names.some((n) => /_Face_\d+_SKIN/.test(n)), `${beast} ${id} muzzle`);
    }
});

test("a tail hangs from the hips on its own spring chain", async () => {
  for (const tail of Object.keys(traits.tail)) {
    const { doc } = await make("mika", { tail });
    const node = doc.nodes.find((n) => n.name === "Tail" && n.mesh != null);
    assert.equal(node.extras.mazatTail.style, tail);
    const joints = doc.skins[node.skin].joints;
    assert.equal(joints.length, tailBones);
    const hips = doc.extensions.VRMC_vrm.humanoid.humanBones.hips.node;
    assert.ok(doc.nodes[hips].children.includes(joints[0]));
    const spring = doc.extensions.VRMC_springBone.springs.find((s) => s.name === "Tail");
    assert.deepEqual(spring.joints.map((j) => j.node), joints);
  }
});

test("the Dwarf physique shortens legs and arms", async () => {
  const heights = async (sculpt) => {
    const { doc } = await make("elio", sculpt ? { sculpt } : {});
    const hb = doc.extensions.VRMC_vrm.humanoid.humanBones;
    // The hips hang straight from the root, so this is their height.
    return doc.nodes[hb.hips.node].translation[1];
  };
  const [normal, dwarf] = [await heights(), await heights({ preset: "Dwarf" })];
  assert.ok(dwarf < normal * 0.85, `hips ${dwarf} vs ${normal}`);
});
