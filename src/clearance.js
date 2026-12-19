// Keep a held weapon out of the body while a clip plays. Clips were authored
// with empty hands, so the blade can cross a leg or the chest. Before playback
// this samples the whole clip and picks the gentlest path of wrist, forearm and
// shoulder adjustments that stays clear, so the hand never snaps mid-motion.
import { Box3, Euler, MathUtils, Matrix4, Quaternion, Vector3 } from "three";

const solid = [
  "hips", "spine", "chest", "upperChest", "neck", "head",
  ...["UpperLeg", "LowerLeg", "Foot", "UpperArm", "LowerArm", "Hand"].flatMap((b) => [
    "left" + b,
    "right" + b,
  ]),
];
// Small bones move with the larger shape beside them.
const joined = (name) =>
  /Shoulder$/.test(name)
    ? "upperChest"
    : /Toes$/.test(name)
      ? name.replace("Toes", "Foot")
      : /^(left|right)(Thumb|Index|Middle|Ring|Little)/.test(name)
        ? name.replace(/(Thumb|Index|Middle|Ring|Little).*/, "Hand")
        : /^(jaw|leftEye|rightEye)$/.test(name)
          ? "head"
          : name;
const steps = (from, to, by) => {
  const list = [];
  for (let a = from; a <= to; a += by) list.push(MathUtils.degToRad(a));
  return list;
};
const raises = [0, 12, 24, 40].map(MathUtils.degToRad);
const turns = steps(-90, 90, 15),
  leans = steps(-60, 60, 15);
const states = raises.flatMap((raise) =>
  turns.flatMap((turn) => leans.map((lean) => ({ raise, turn, lean }))),
);
const effort = states.map(
  ({ raise, turn, lean }) => 0.1 * turn ** 2 + 0.3 * lean ** 2 + 0.8 * raise ** 2,
);
let change;
// Squared joint travel between every two states.
function changes() {
  if (change) return change;
  const n = states.length;
  change = new Float32Array(n * n);
  states.forEach((a, i) =>
    states.forEach((b, j) => {
      change[i * n + j] =
        (a.turn - b.turn) ** 2 + 2 * (a.lean - b.lean) ** 2 + 4 * (a.raise - b.raise) ** 2;
    }),
  );
  return change;
}
const about = (x, y) => new Quaternion().setFromEuler(new Euler(x, y, 0));

// Call with the normalized rig in its rest pose.
export function weaponClearance(model) {
  const { humanoid, scene } = model;
  const meshes = [],
    items = {};
  scene.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const item = o.userData.mazatWeapon;
    if (item) items[item.hand] ??= o;
    else if (!(o.name.startsWith("Wings") || o.parent?.name === "Wings")) meshes.push(o);
  });
  if (!items.right && !items.left) return null;
  scene.updateMatrixWorld(true);
  // Fit one elliptical cylinder per bone to the dressed body.
  const owner = new Map();
  for (const name of Object.keys(humanoid.humanBones)) {
    const raw = humanoid.getRawBoneNode(name);
    if (raw) owner.set(raw, joined(name));
  }
  const clouds = new Map(
    solid
      .filter((name) => humanoid.getNormalizedBoneNode(name))
      .map((name) => [name, [[], [], []]]),
  );
  const seen = new Set(),
    a = new Vector3();
  for (const mesh of meshes) {
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
    if (!skinIndex || seen.has(position)) continue;
    seen.add(position);
    const names = mesh.skeleton.bones.map((bone) => {
      while (bone && !owner.has(bone)) bone = bone.parent;
      const name = owner.get(bone);
      return clouds.has(name) ? name : name === "upperChest" ? "chest" : null;
    });
    const stride = Math.max(1, Math.floor(position.count / 6000));
    for (let i = 0; i < position.count; i += stride) {
      let best = 0;
      for (let k = 1; k < 4; k++)
        if (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, best)) best = k;
      const cloud = clouds.get(names[skinIndex.getComponent(i, best)]);
      if (!cloud) continue;
      a.fromBufferAttribute(position, i);
      for (let k = 0; k < 3; k++) cloud[k].push(a.getComponent(k));
    }
  }
  const shapes = [];
  for (const [name, cloud] of clouds) {
    if (cloud[0].length < 12) continue;
    const bone = humanoid.getNormalizedBoneNode(name);
    const at = new Vector3().setFromMatrixPosition(bone.matrixWorld);
    const center = [],
      half = [];
    cloud.forEach((list, k) => {
      list.sort((x, y) => x - y);
      const lo = list[Math.floor(0.01 * (list.length - 1))],
        hi = list[Math.ceil(0.99 * (list.length - 1))];
      center.push((lo + hi) / 2 - at.getComponent(k));
      half.push((hi - lo) / 2 + 0.012);
    });
    const axis = /Arm$|Hand$/.test(name) ? 0 : /Foot$/.test(name) ? 2 : 1;
    shapes.push({ name, bone, center, half, axis, inverse: new Matrix4() });
  }
  // The right arm settles first. The left then also avoids what it holds.
  const arms = [];
  for (const side of ["right", "left"]) {
    const arm = items[side] && clearArm(model, items[side], side, shapes);
    if (!arm) continue;
    arms.push(arm);
    shapes.push(arm.shape);
  }
  if (!arms.length) return null;
  const apply = (plans, time) =>
    plans.forEach((plan, i) => plan && arms[i].apply(plan, time));
  return {
    // Some clips leave the arms alone. Start each pose from where they rested.
    keep: () => arms.forEach((arm) => arm.keep()),
    restore: () => arms.forEach((arm) => arm.restore()),
    depth: () => arms.reduce((sum, arm) => sum + arm.depth(), 0),
    // pose(t) puts the rig into the clip at t seconds.
    solve(pose, duration) {
      const plans = [];
      for (const arm of arms)
        plans.push(
          arm.solve((t) => {
            pose(t);
            apply(plans, t);
          }, duration),
        );
      return plans.some(Boolean) ? plans : null;
    },
    apply,
  };
}

function clearArm({ humanoid, scene }, weapon, side, body) {
  const arm = ["UpperArm", "LowerArm", "Hand"].map((b) =>
    humanoid.getNormalizedBoneNode(side + b),
  );
  if (arm.some((b) => !b)) return null;
  const [upper, lower, hand] = arm;
  const shapes = body.filter((s) => s.name !== side + "LowerArm" && s.name !== side + "Hand");
  const handRest = new Vector3().setFromMatrixPosition(hand.matrixWorld);

  // Spread sample points over the weapon, past the part inside the fist.
  const p = weapon.geometry.attributes.position,
    index = weapon.geometry.index;
  const socket = new Vector3().setFromMatrixPosition(
    weapon.skeleton.boneInverses[0].clone().invert(),
  );
  const points = [];
  const a = new Vector3(),
    b = new Vector3();
  for (let i = 0; i < index.count; i++) {
    a.fromBufferAttribute(p, index.getX(i));
    b.fromBufferAttribute(p, index.getX(i % 3 === 2 ? i - 2 : i + 1));
    const n = Math.max(1, Math.ceil(a.distanceTo(b) / 0.04));
    for (let k = 0; k < n; k++) {
      const v = a.clone().lerp(b, k / n);
      if (v.distanceTo(socket) > 0.075) points.push(v.sub(handRest));
    }
  }
  const samples = [];
  const gap = points.map(() => Infinity);
  for (let next = 0; points.length && samples.length < 22; ) {
    samples.push(points[next]);
    points.forEach((v, i) => (gap[i] = Math.min(gap[i], v.distanceToSquared(points[next]))));
    next = gap.indexOf(Math.max(...gap));
    if (gap[next] < 1e-4) break;
  }
  if (!samples.length) return null;

  // What the other arm has to avoid: a rod for a sword, a disc for a shield.
  const size = new Box3().setFromPoints(points),
    half = size.getSize(new Vector3()).multiplyScalar(0.5).addScalar(0.012).toArray();
  const order = [0, 1, 2].sort((x, y) => half[x] - half[y]);
  const flat = half[order[1]] > 4 * half[order[0]] && half[order[1]] > 0.4 * half[order[2]];
  const shape = {
    name: side + "Item",
    bone: hand,
    center: size.getCenter(new Vector3()).toArray(),
    half,
    axis: order[flat ? 0 : 2],
    inverse: new Matrix4(),
  };
  const floor = 0.01;

  // Total depth of the samples inside the body, in metres.
  const turned = states
    .slice(0, turns.length * leans.length)
    .map(({ turn, lean }) =>
      samples.map((s) => s.clone().applyQuaternion(about(turn, 0).multiply(about(0, lean)))),
    );
  function depth(points, limit = Infinity) {
    const m = hand.matrixWorld.elements;
    let total = 0;
    for (const s of points) {
      const x = m[0] * s.x + m[4] * s.y + m[8] * s.z + m[12],
        y = m[1] * s.x + m[5] * s.y + m[9] * s.z + m[13],
        z = m[2] * s.x + m[6] * s.y + m[10] * s.z + m[14];
      let worst = Math.max(0, floor - y);
      for (const { center: c, half: h, axis, inverse } of shapes) {
        const e = inverse.elements;
        const u = [
          (e[0] * x + e[4] * y + e[8] * z + e[12] - c[0]) / h[0],
          (e[1] * x + e[5] * y + e[9] * z + e[13] - c[1]) / h[1],
          (e[2] * x + e[6] * y + e[10] * z + e[14] - c[2]) / h[2],
        ];
        const along = Math.abs(u[axis]);
        if (along >= 1) continue;
        const i = (axis + 1) % 3,
          j = (axis + 2) % 3;
        const r = Math.sqrt(u[i] * u[i] + u[j] * u[j]);
        if (r >= 1) continue;
        worst = Math.max(
          worst,
          Math.min((1 - r) * Math.min(h[i], h[j]), (1 - along) * h[axis]),
        );
      }
      total += worst;
      if (total > limit) break;
    }
    return total;
  }
  function settle() {
    scene.updateMatrixWorld(true);
    for (const s of shapes) s.inverse.copy(s.bone.matrixWorld).invert();
  }
  const lift = new Quaternion(),
    up = new Vector3(0, 0, 1);
  function raiseArm(angle) {
    upper.quaternion.premultiply(lift.setFromAxisAngle(up, side === "right" ? -angle : angle));
  }
  const neutral = turns.indexOf(0) * leans.length + leans.indexOf(0);

  let still = [];
  return {
    shape,
    keep: () => (still = arm.map((b) => b.quaternion.clone())),
    restore: () => still.forEach((q, i) => arm[i].quaternion.copy(q)),
    depth: () => (settle(), depth(samples)),
    solve(pose, duration) {
      const keys = duration ? Math.min(80, Math.max(8, Math.ceil(duration * 8))) : 1;
      const n = states.length,
        each = turned.length;
      const cost = [];
      let touched = false;
      for (let k = 0; k < keys; k++) {
        const row = new Float32Array(n);
        raises.forEach((angle, r) => {
          pose((k * duration) / keys);
          raiseArm(angle);
          settle();
          for (let i = 0; i < each; i++) {
            const inside = depth(turned[i], 2);
            if (!r && i === neutral && inside > 0) touched = true;
            row[r * each + i] = 250 * inside + effort[r * each + i];
          }
        });
        cost.push(row);
      }
      if (!touched) return null;
      // Run the loop twice and keep its middle, so the end meets the start.
      const far = changes(),
        pull = keys > 1 ? Math.min(3, (0.25 * keys) / duration / 2) : 0;
      const length = keys > 1 ? 2 * keys : 1;
      let total = cost[0].slice();
      const back = [];
      for (let k = 1; k < length; k++) {
        const next = new Float32Array(n),
          from = new Uint16Array(n),
          row = cost[k % keys];
        for (let j = 0; j < n; j++) {
          let best = Infinity,
            pick = 0;
          const base = j * n;
          for (let i = 0; i < n; i++) {
            const v = total[i] + pull * far[base + i];
            if (v < best) {
              best = v;
              pick = i;
            }
          }
          next[j] = best + row[j];
          from[j] = pick;
        }
        back.push(from);
        total = next;
      }
      let at = total.indexOf(Math.min(...total));
      const chosen = [];
      for (let k = length - 1; k >= 0; k--) {
        chosen[k] = at;
        if (k) at = back[k - 1][at];
      }
      const start = keys > 1 ? keys >> 1 : 0;
      const path = [];
      for (let k = start; k < start + keys; k++) path[k % keys] = states[chosen[k]];
      return { path, duration };
    },
    apply({ path, duration }, time) {
      const f = duration ? ((time % duration) / duration) * path.length : 0;
      const i = Math.floor(f) % path.length,
        u = f % 1,
        s = u * u * (3 - 2 * u);
      const from = path[i],
        to = path[(i + 1) % path.length];
      const mix = (k) => from[k] + (to[k] - from[k]) * s;
      const turn = mix("turn"),
        forearm = about(0.6 * turn, 0);
      raiseArm(mix("raise"));
      // Share the twist with the forearm, as a real arm does.
      lower.quaternion.multiply(forearm);
      hand.quaternion
        .premultiply(forearm.invert())
        .multiply(about(turn, 0))
        .multiply(about(0, mix("lean")));
    },
  };
}
