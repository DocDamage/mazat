import { Matrix3, Matrix4, Quaternion, Vector3 } from "three";
import { stream, syncBounds } from "../fit.js";

// Limb and torso lengths, hand and foot size. Each bone gets an affine map in
// the rig's bind space, and every vertex follows its own skin weights through
// them. Clothes, hair, wings and collars move with the body that carries them.
export const proportionReach = {
  legLength: 0.14,
  torsoLength: 0.12,
  neckLength: 0.3,
  armLength: 0.14,
  handSize: 0.2,
  footSize: 0.15,
};
export const proportionKeys = Object.keys(proportionReach);
const grow = (values, key) => ((values[key] ?? 0) / 100) * proportionReach[key];
export const hasProportions = (values) =>
  proportionKeys.some((k) => grow(values, k) !== 0);

const heldSkin = /^Weapon (Left|Right)$/,
  socket = /^Weapon_[LR]$/;

// Nodes of a glTF scene, parents first, with their bind-pose world matrices.
function hierarchy(doc) {
  const order = [],
    world = [],
    parent = [];
  (function walk(list, p) {
    for (const i of list ?? []) {
      const n = doc.nodes[i];
      parent[i] = p;
      world[i] = new Matrix4().compose(
        new Vector3(...(n.translation ?? [0, 0, 0])),
        new Quaternion(...(n.rotation ?? [0, 0, 0, 1])),
        new Vector3(...(n.scale ?? [1, 1, 1])),
      );
      if (p != null) world[i].premultiply(world[p]);
      order.push(i);
      walk(n.children, i);
    }
  })(doc.scenes[doc.scene ?? 0].nodes, null);
  return { order, world, parent };
}
function binds(model, skin) {
  const a = model.doc.accessors[skin.inverseBindMatrices],
    v = model.doc.bufferViews[a.bufferView];
  return new Float32Array(
    model.binary.buffer,
    model.binary.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0),
    16 * a.count,
  );
}

// Scale per world axis for each humanoid bone. Arms lie along X and legs along
// Y in the T-pose. Hands and feet scale evenly with everything below them.
function scales(values, bones) {
  const of = new Map();
  const set = (name, scale, inherit = false) => {
    if (bones[name]) of.set(bones[name].node, { scale, inherit });
  };
  const leg = 1 + grow(values, "legLength"),
    torso = 1 + grow(values, "torsoLength"),
    arm = 1 + grow(values, "armLength"),
    hand = 1 + grow(values, "handSize"),
    foot = 1 + grow(values, "footSize");
  for (const name of ["spine", "chest", "upperChest"]) set(name, [1, torso, 1]);
  set("neck", [1, 1 + grow(values, "neckLength"), 1]);
  for (const side of ["left", "right"]) {
    for (const part of ["UpperLeg", "LowerLeg"]) set(side + part, [1, leg, 1]);
    for (const part of ["UpperArm", "LowerArm"]) set(side + part, [arm, 1, 1]);
    set(side + "Hand", [hand, hand, hand], true);
    set(side + "Foot", [foot, foot, foot], true);
  }
  return { of, leg, foot };
}

// Everything stretch() changes outside the streams sculpt.js already saves, so
// a live edit can start over from the same numbers.
export function proportionSource(model) {
  const { doc } = model;
  const ids = new Set();
  for (const node of doc.nodes) {
    if (node.mesh == null || node.skin == null) continue;
    if (["Body", "Wings"].includes(node.name) || heldSkin.test(doc.skins[node.skin].name))
      continue;
    for (const { attributes: a } of doc.meshes[node.mesh].primitives)
      for (const id of [a.POSITION, a.NORMAL]) if (id != null) ids.add(id);
  }
  return {
    buffers: Array.from(ids, (id) => [id, stream(model, id).slice()]),
    nodes: doc.nodes.map((n) => n.translation && [...n.translation]),
    colliders: structuredClone(doc.extensions.VRMC_springBone?.colliders),
  };
}
export function restoreProportions(model, source) {
  const { doc } = model;
  for (const [id, data] of source.buffers) stream(model, id).set(data);
  source.nodes.forEach((t, i) => {
    if (t) doc.nodes[i].translation = [...t];
  });
  if (source.colliders)
    doc.extensions.VRMC_springBone.colliders = structuredClone(source.colliders);
}

export function stretch(model, values) {
  const { doc } = model;
  if (doc.asset.extras) delete doc.asset.extras.mazatProportions;
  if (!hasProportions(values)) return;
  const bones = doc.extensions.VRMC_vrm.humanoid.humanBones;
  const { order, world, parent } = hierarchy(doc);
  const at = (i) => new Vector3().setFromMatrixPosition(world[i]);
  const { of, leg, foot } = scales(values, bones);
  const hip = at(bones.leftUpperLeg.node).y,
    ankle = at(bones.leftFoot.node).y;
  // Longer legs and bigger feet lift the body, so the soles stay on the floor.
  const lift = (leg - 1) * (hip - ankle) + (foot - 1) * ankle;

  // p -> scale * (p - from) + to
  const maps = [];
  const apply = (m, v) =>
    v.set(
      m.scale[0] * (v.x - m.from.x) + m.to.x,
      m.scale[1] * (v.y - m.from.y) + m.to.y,
      m.scale[2] * (v.z - m.from.z) + m.to.z,
    );
  const none = [1, 1, 1];
  for (const i of order) {
    const p = parent[i] == null ? null : maps[parent[i]];
    const from = at(i);
    const to = p ? apply(p, from.clone()) : from.clone();
    if (i === bones.hips.node) to.y += lift;
    const own = of.get(i) ?? (p?.inherit ? p : null);
    maps[i] = { from, to, scale: own?.scale ?? none, inherit: !!own?.inherit };
  }

  const seen = new Set();
  const v = new Vector3(),
    sum = new Vector3(),
    n = new Vector3();
  for (const node of doc.nodes) {
    if (node.mesh == null || node.skin == null) continue;
    const skin = doc.skins[node.skin];
    if (heldSkin.test(skin.name)) continue;
    for (const { attributes: a } of doc.meshes[node.mesh].primitives) {
      if (seen.has(a.POSITION)) continue;
      seen.add(a.POSITION);
      const pos = stream(model, a.POSITION),
        normal = stream(model, a.NORMAL),
        joints = stream(model, a.JOINTS_0),
        weights = stream(model, a.WEIGHTS_0);
      for (let i = 0; i < pos.length / 3; i++) {
        sum.set(0, 0, 0);
        const scale = [0, 0, 0];
        let total = 0;
        for (let k = 4 * i; k < 4 * i + 4; k++) {
          const w = weights[k];
          if (!w) continue;
          const m = maps[skin.joints[joints[k]]];
          if (!m) continue;
          sum.addScaledVector(apply(m, v.fromArray(pos, 3 * i)), w);
          for (let c = 0; c < 3; c++) scale[c] += w * m.scale[c];
          total += w;
        }
        if (!total) continue;
        sum.divideScalar(total).toArray(pos, 3 * i);
        // The maps only scale along axes, so the inverse transpose is 1 / scale.
        n.fromArray(normal, 3 * i);
        n.set(n.x / scale[0], n.y / scale[1], n.z / scale[2])
          .normalize()
          .toArray(normal, 3 * i);
      }
      syncBounds(doc.accessors[a.POSITION], pos);
    }
  }

  const bindDone = new Set();
  const shift = new Matrix4();
  for (const skin of doc.skins) {
    if (heldSkin.test(skin.name) || bindDone.has(skin.inverseBindMatrices)) continue;
    bindDone.add(skin.inverseBindMatrices);
    const data = binds(model, skin);
    skin.joints.forEach((j, k) => {
      const m = maps[j];
      if (!m) return;
      shift.makeTranslation(m.from.x - m.to.x, m.from.y - m.to.y, m.from.z - m.to.z);
      new Matrix4().fromArray(data, 16 * k).multiply(shift).toArray(data, 16 * k);
    });
  }

  // Colliders sit in bone space. Carry each one to the same spot on the limb.
  const turn = new Matrix3();
  for (const { node, shape } of doc.extensions.VRMC_springBone?.colliders ?? []) {
    const m = maps[node];
    if (!m || m.scale.every((s) => s === 1)) continue;
    turn.setFromMatrix4(world[node]);
    const back = turn.clone().invert();
    for (const part of Object.values(shape))
      for (const key of ["offset", "tail"])
        if (part[key]) {
          v.fromArray(part[key]).applyMatrix3(turn);
          v.set(v.x * m.scale[0], v.y * m.scale[1], v.z * m.scale[2]);
          part[key] = v.applyMatrix3(back).toArray();
        }
  }

  // Bone rotations stay, so only the offsets between joints change.
  for (const i of order) {
    if (parent[i] == null) {
      if (maps[i].to.distanceToSquared(maps[i].from) > 1e-16)
        doc.nodes[i].translation = maps[i].to.toArray();
      continue;
    }
    const p = maps[parent[i]];
    const moved = maps[i].to.clone().sub(p.to),
      before = maps[i].from.clone().sub(p.from);
    // A weapon socket was already placed on the finished hand.
    if (moved.distanceToSquared(before) < 1e-16 || socket.test(doc.nodes[i].name))
      continue;
    doc.nodes[i].translation = moved
      .applyMatrix3(new Matrix3().setFromMatrix4(world[parent[i]]).invert())
      .toArray();
  }

  // Tools that look for features at a fixed height read the lift from here.
  const shoulder = at(bones.leftUpperArm.node).y;
  const moved = (bone, y) => maps[bones[bone].node].scale[1] *
    (y - maps[bones[bone].node].from.y) + maps[bones[bone].node].to.y - y;
  doc.asset.extras = {
    ...doc.asset.extras,
    mazatProportions: {
      shoulder,
      chest: moved("upperChest", (0.86 * shoulder) / 0.94),
      seat: moved("leftUpperLeg", (0.657 * shoulder) / 0.94),
    },
  };
}
