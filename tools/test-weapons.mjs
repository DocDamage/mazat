import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Bone, BoxGeometry, Float32BufferAttribute, Group, Matrix4, MeshBasicMaterial, Quaternion, Skeleton, SkinnedMesh, Uint16BufferAttribute, Vector3 } from "three";
import { compose } from "../src/compose.js";
import { readAvatar } from "../src/avatar.js";
import { fromTemplate } from "../src/templates.js";
import { stream } from "../src/fit.js";
import { bindMatrices, resculpt, sculptSource } from "../src/sculpt.js";
import { fingerBones, gripLabels, gripPose } from "../src/grips.js";
import { traits, validateTraits, weaponGroups } from "../src/traits.js";
import { weaponMesh, weaponShape } from "../src/weapons.js";
import { weaponClearance } from "../src/clearance.js";
import { project } from "../src/catalog.js";
import { packAvatar } from "../src/avatar.js";

const load = async (name) =>
  new Uint8Array(await readFile(new URL("../public/library/" + name, import.meta.url)));
const lib = JSON.parse(new TextDecoder().decode(await load("index.json")));
const make = async (id, build, options, source) =>
  readAvatar(await compose({ ...fromTemplate(id), build, ...options }, lib, load, source));

function worlds(doc, turns = new Map()) {
  const world = [];
  function walk(i, parent) {
    const n = doc.nodes[i];
    const m = new Matrix4().compose(
      new Vector3(...(n.translation ?? [0, 0, 0])),
      new Quaternion(...(turns.get(i) ?? n.rotation ?? [0, 0, 0, 1])),
      new Vector3(...(n.scale ?? [1, 1, 1])),
    );
    world[i] = parent ? m.premultiply(parent) : m;
    for (const c of n.children ?? []) walk(c, world[i]);
  }
  for (const i of doc.scenes[doc.scene ?? 0].nodes) walk(i, null);
  return world;
}

// The socket hangs from the hand, its bind matches the rest pose and the
// handle passes just under the knuckles.
function checkWeapon(model, id, hand = "right") {
  const { doc } = model;
  const node = doc.nodes.find((n) => n.extras?.mazatWeapon?.hand === hand && n.mesh != null);
  assert.equal(node.extras.mazatWeapon.id, id);
  const skin = doc.skins[node.skin];
  assert.equal(skin.joints.length, 1);
  const [socket] = skin.joints;
  const bones = doc.extensions.VRMC_vrm.humanoid.humanBones;
  assert.ok(doc.nodes[bones[hand + "Hand"].node].children.includes(socket));
  const world = worlds(doc);
  world[socket]
    .clone()
    .multiply(new Matrix4().fromArray(bindMatrices(model, skin)))
    .elements.forEach((v, i) => assert.ok(Math.abs(v - Number(i % 5 === 0)) < 1e-4));
  const at = (i) => new Vector3().setFromMatrixPosition(world[i]);
  const grip = at(socket),
    knuckle = at(bones[hand + "MiddleProximal"].node);
  assert.ok(grip.y < knuckle.y - 0.01 && grip.distanceTo(knuckle) < 0.05);
  const prim = doc.meshes[node.mesh].primitives[0];
  const pos = stream(model, prim.attributes.POSITION);
  let nearest = Infinity;
  for (let i = 0; i < pos.length; i += 3)
    nearest = Math.min(nearest, new Vector3().fromArray(pos, i).distanceTo(grip));
  assert.ok(nearest < 0.04, `${id} handle in the palm: ${nearest}`);
  const clip = doc.animations.find((a) => a.name === "Weapon Grip " + (hand === "left" ? "Left" : "Right"));
  assert.deepEqual(
    clip.channels.map((c) => c.target.node).sort(),
    fingerBones(hand).map((k) => bones[k].node).sort(),
  );
  return grip;
}

test("weapons are optional and validated", async () => {
  validateTraits({ weapon: "sword" });
  validateTraits({ weapon: "none" });
  assert.throws(() => validateTraits({ weapon: "spoon" }));
  const { doc } = await make("mika", "Sculpt", {});
  assert.ok(!doc.nodes.some((n) => /^Weapon/.test(n.name)));
});

test("weapon shapes are closed, finite and face outward", () => {
  for (const id of Object.keys(traits.weapon)) {
    const { pos, normal, index } = weaponMesh(id);
    assert.ok([...pos, ...normal].every(Number.isFinite), id);
    const at = (a, i) => new Vector3().fromArray(a, 3 * i);
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = index.slice(i, i + 3);
      const face = at(pos, b).sub(at(pos, a)).cross(at(pos, c).sub(at(pos, a)));
      for (const v of [a, b, c]) assert.ok(face.dot(at(normal, v)) >= 0, id);
    }
  }
});

test("weapons sit in the right hand on every build", async () => {
  await Promise.all(
    [
      ["mika", "Sculpt", "sword"],
      ["elio", "Sculpt", "pistol"],
      ["mika", "Chibi", "wand"],
      ["mika", "PS2", "sword"],
    ].map(async ([id, build, weapon]) =>
      checkWeapon(await make(id, build, { weapon }), weapon),
    ),
  );
});

test("every item in the arsenal sits in a hand, and glowing parts glow", async () => {
  const ids = Object.keys(traits.weapon);
  assert.deepEqual(Object.values(weaponGroups).flat().sort(), [...ids].sort());
  for (let i = 0; i < ids.length; i += 2) {
    const [weapon, offhand = ids[0]] = ids.slice(i, i + 2);
    const model = await make(i % 4 ? "elio" : "mika", "Sculpt", { weapon, offhand });
    checkWeapon(model, weapon);
    checkWeapon(model, offhand, "left");
    for (const id of [weapon, offhand]) {
      const material = model.doc.materials.find((m) => m.extras?.mazatWeapon === id);
      assert.equal(Boolean(material.emissiveTexture), Boolean(weaponShape(id).glow), id);
    }
  }
});

test("each hand holds its own item, mirrored", async () => {
  await Promise.all(
    [
      ["mika", "Sculpt", "sword", "shield"],
      ["elio", "PS2", "shield", "pistol"],
      ["mika", "Chibi", undefined, "shield"],
    ].map(async ([id, build, weapon, offhand]) => {
      const model = await make(id, build, { offhand, ...(weapon ? { weapon } : {}) });
      if (weapon) checkWeapon(model, weapon);
      checkWeapon(model, offhand, "left");
    }),
  );
  const model = await make("mika", "Sculpt", { weapon: "shield", offhand: "shield" });
  const right = checkWeapon(model, "shield"),
    left = checkWeapon(model, "shield", "left");
  assert.ok(Math.abs(right.x + left.x) < 1e-3 && Math.abs(right.y - left.y) < 1e-3);
  // Mirroring keeps every face pointing outward.
  for (const name of ["Weapon Right", "Weapon Left"]) {
    const node = model.doc.nodes.find((n) => n.name === name);
    const { attributes, indices } = model.doc.meshes[node.mesh].primitives[0];
    const [pos, normal, index] = [attributes.POSITION, attributes.NORMAL, indices].map((i) =>
      stream(model, i),
    );
    const at = (list, i) => new Vector3().fromArray(list, 3 * i);
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = index.subarray(i, i + 3);
      const face = at(pos, b).sub(at(pos, a)).cross(at(pos, c).sub(at(pos, a)));
      assert.ok(face.dot(at(normal, a)) > -1e-9, name);
    }
  }
});

test("fingers close around the handle, not through it", async () => {
  await Promise.all(
    [
      ["mika", "Sculpt"],
      ["elio", "Sculpt"],
      ["mika", "Chibi"],
    ].map(async ([id, build]) => {
      const model = await make(id, build, { weapon: "sword", offhand: "shield" });
      const { doc } = model;
      const bones = doc.extensions.VRMC_vrm.humanoid.humanBones;
      const rest = worlds(doc);
      const at = (k) => new Vector3().setFromMatrixPosition(rest[bones[k].node]);
      const body = doc.nodes.find((n) => n.name === "Body");
      const { joints } = doc.skins[body.skin];
      const binds = bindMatrices(model, doc.skins[body.skin]);
      for (const [side, name, radius] of [
        ["right", "Right", 0.0134],
        ["left", "Left", 0.012],
      ]) {
        const size = at(side + "Hand").distanceTo(at(side + "MiddleProximal")) / 0.0608;
        const clip = doc.animations.find((a) => a.name === "Weapon Grip " + name);
        const turns = new Map(
          clip.channels.map((c) => [
            c.target.node,
            stream(model, clip.samplers[c.sampler].output).slice(0, 4),
          ]),
        );
        const world = worlds(doc, turns);
        const item = doc.nodes.find((n) => n.extras?.mazatWeapon?.hand === side && n.mesh != null);
        const palm = world[doc.skins[item.skin].joints[0]].clone().invert();
        const fingers = new Set(
          fingerBones(side).filter((k) => !k.includes("Thumb")).map((k) => bones[k].node),
        );
        let checked = 0;
        for (const { attributes: a, indices, material } of doc.meshes[body.mesh].primitives) {
          if (!/_Body_\d+_SKIN/.test(doc.materials[material].name)) continue;
          const [pos, ids, weights] = [a.POSITION, a.JOINTS_0, a.WEIGHTS_0].map((i) =>
            stream(model, i),
          );
          for (const i of new Set(stream(model, indices))) {
            const slots = [0, 1, 2, 3].map((k) => 4 * i + k);
            if (!slots.some((k) => weights[k] > 0.5 && fingers.has(joints[ids[k]]))) continue;
            const v = new Vector3();
            for (const k of slots)
              if (weights[k])
                v.addScaledVector(
                  new Vector3()
                    .fromArray(pos, 3 * i)
                    .applyMatrix4(new Matrix4().fromArray(binds, 16 * ids[k]))
                    .applyMatrix4(world[joints[ids[k]]]),
                  weights[k],
                );
            v.applyMatrix4(palm);
            const gap = Math.hypot(v.x, v.z) / size - radius;
            assert.ok(gap > -0.0015, `${id} ${build} ${side}: ${gap}`);
            checked++;
          }
        }
        assert.ok(checked > 50);
      }
    }),
  );
});

test("the rest pose's wing clip stays ahead of the grip", async () => {
  const { doc } = await make("mika", "Sculpt", { weapon: "sword", wings: "bat" });
  assert.equal(doc.animations[0].name, "Wings Open");
  assert.equal(doc.animations.at(-1).name, "Weapon Grip Right");
});

test("live Sculpt carries the weapon with the arm", async () => {
  let source;
  const model = await make("elio", "Sculpt", { weapon: "sword" }, (m) => {
    source = sculptSource(m);
  });
  const recipe = fromTemplate("elio");
  resculpt(model, source, "Male", recipe.sculpt);
  const before = checkWeapon(model, "sword");
  resculpt(model, source, "Male", { preset: "Heavyweight" });
  assert.ok(checkWeapon(model, "sword").distanceTo(before) > 0.001);
  resculpt(model, source, "Male", recipe.sculpt);
  assert.ok(checkWeapon(model, "sword").distanceTo(before) < 1e-6);
});

test("grips cover every finger and mirror between hands", () => {
  for (const id of Object.keys(gripLabels)) {
    const left = [...gripPose(id, "left")],
      right = [...gripPose(id, "right")];
    assert.equal(left.length, 15);
    left.forEach(([name, q], i) => {
      assert.equal(right[i][0], name.replace("left", "right"));
      const m = right[i][1];
      assert.ok(Math.abs(q.length() - 1) < 1e-6);
      [m.x - q.x, m.y + q.y, m.z + q.z, m.w - q.w].forEach((d) =>
        assert.ok(Math.abs(d) < 1e-9),
      );
    });
  }
});

test("an opened VRM can drop the weapon it came with", async () => {
  const held = await make("mika", "Chibi", { weapon: "sword", offhand: "shield", wings: "bat" });
  const source = Buffer.from(
    packAvatar(held.doc, [held.binary], held.binary.length),
  ).toString("base64");
  const recipe = { ...project("import"), name: "Opened", source };
  const open = async (options) =>
    readAvatar(await compose({ ...recipe, ...options }, lib, load)).doc;
  assert.ok((await open({})).nodes.some((n) => n.name === "Weapon Right"));
  await assert.rejects(open({ weapon: "wand" }), /fitted starter/);
  const one = await open({ weapon: "none" });
  assert.ok(!one.nodes.some((n) => n.name === "Weapon Right" || n.name === "Weapon_R"));
  assert.ok(one.nodes.some((n) => n.name === "Weapon Left"));
  const doc = await open({ weapon: "none", offhand: "none" });
  assert.ok(!doc.nodes.some((n) => /^Weapon/.test(n.name)));
  assert.ok(!doc.animations.some((a) => a.name.startsWith("Weapon Grip")));
  assert.ok(doc.animations.some((a) => a.name === "Wings Open"));
  for (const n of doc.nodes) {
    if (n.mesh != null) assert.equal(doc.meshes[n.mesh].name ?? n.name, held.doc.meshes[held.doc.nodes.find((x) => x.name === n.name).mesh].name ?? n.name);
    if (n.skin != null) assert.ok(doc.skins[n.skin]);
  }
});

// A block figure with one hand at its side and a rod crossing its legs.
function figure() {
  const scene = new Group(),
    bones = {};
  const add = (name, parent, x, y, z = 0) => {
    const bone = new Bone();
    bone.name = name;
    bone.position.set(x, y, z);
    (bones[parent] ?? scene).add(bone);
    bones[name] = bone;
  };
  add("hips", null, 0, 1);
  add("rightUpperLeg", "hips", -0.1, 0);
  add("rightUpperArm", "hips", -0.2, 0.4);
  add("rightLowerArm", "rightUpperArm", -0.25, 0);
  add("rightHand", "rightLowerArm", -0.25, 0);
  scene.updateMatrixWorld(true);
  const solid = (name, size, at, extras) => {
    const geometry = new BoxGeometry(...size, 4, 4, 4).translate(...at);
    const n = geometry.attributes.position.count;
    geometry.setAttribute("skinIndex", new Uint16BufferAttribute(new Uint16Array(4 * n), 4));
    geometry.setAttribute(
      "skinWeight",
      new Float32BufferAttribute(Float32Array.from({ length: 4 * n }, (_, i) => Number(i % 4 === 0)), 4),
    );
    const mesh = new SkinnedMesh(geometry, new MeshBasicMaterial());
    mesh.bind(new Skeleton([bones[name]]));
    Object.assign(mesh.userData, extras);
    scene.add(mesh);
  };
  solid("hips", [0.3, 0.4, 0.2], [0, 1.1, 0]);
  solid("rightUpperLeg", [0.16, 0.9, 0.16], [-0.1, 0.5, 0]);
  solid("rightHand", [0.02, 0.02, 0.8], [-0.7, 1.4, 0.4], { mazatWeapon: { id: "rod", hand: "right" } });
  const humanoid = {
    humanBones: bones,
    getRawBoneNode: (k) => bones[k],
    getNormalizedBoneNode: (k) => bones[k] ?? null,
  };
  return { model: { scene, humanoid }, bones };
}

test("held weapons stay off the body without snapping", () => {
  const { model, bones } = figure();
  const clearance = weaponClearance(model);
  clearance.keep();
  // The arm hangs down while the palm swings the rod across the legs.
  const pose = (t) => {
    clearance.restore();
    bones.rightUpperArm.rotation.z = 1.35;
    bones.rightHand.rotation.x = 0.3 + 1.1 * Math.sin((Math.PI * t) / 2) ** 2;
  };
  const times = Array.from({ length: 60 }, (_, i) => i / 30);
  const worst = (f) => Math.max(...times.map((t) => (pose(t), f?.(t), clearance.depth())));
  const before = worst();
  assert.ok(before > 0.05, "the raw clip cuts through " + before);
  const plan = clearance.solve(pose, 2);
  const after = worst((t) => clearance.apply(plan, t));
  assert.ok(after < before * 0.1, before + " to " + after);
  let last;
  for (const t of [...times, 0]) {
    pose(t);
    clearance.apply(plan, t);
    const q = bones.rightHand.getWorldQuaternion(new Quaternion());
    if (last) assert.ok(q.angleTo(last) < 0.5, "smooth at " + t);
    last = q;
  }
  // A clip that is already clear plays exactly as authored.
  const clear = () => {
    clearance.restore();
    bones.rightUpperArm.rotation.z = 0;
    bones.rightHand.rotation.set(0, 0, 0);
  };
  assert.equal(clearance.solve(clear, 1), null);
});
