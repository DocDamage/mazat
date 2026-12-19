// Finger poses shared by the Motion preview and the grip clip in exported VRMs.
// Angles are degrees on the left hand's T-pose axes, and the right hand mirrors
// them. Each finger lists its proximal, intermediate and distal curl.
import { Euler, MathUtils, Matrix4, Quaternion, Vector3 } from "three";

export const fingers = ["Index", "Middle", "Ring", "Little"];
const joints = ["Proximal", "Intermediate", "Distal"];
const wrapped = [[17, 24, -20], [0, 36, 0], [0, 60, 0]];
const poses = {
  relaxed: {
    curl: [[16, 5, 11], [27, 13, 15], [33, 19, 24], [40, 25, 36]],
    thumb: [[7, 15, -14], [0, 25, 0], [0, -6, 0]],
  },
  open: {
    curl: [[2, 1, 1], [2, 1, 1], [2, 1, 1], [3, 1, 1]],
    thumb: [[5, 7, -12], [0, 10, 0], [0, -4, 0]],
  },
  fist: {
    curl: [[70, 81, 80], [73, 81, 80], [75, 78, 80], [76, 72, 78]],
    thumb: wrapped,
  },
  hold: {
    curl: [[58, 72, 42], [61, 74, 44], [63, 74, 44], [66, 70, 42]],
    thumb: wrapped,
  },
  trigger: {
    curl: [[22, 48, 24], [61, 74, 44], [63, 74, 44], [66, 70, 42]],
    thumb: [[12, 18, -18], [0, 26, 0], [0, 24, 0]],
  },
  point: {
    curl: [[0, 2, 2], [73, 81, 80], [75, 78, 80], [76, 72, 78]],
    thumb: wrapped,
  },
};
export const gripLabels = {
  relaxed: "Relaxed hand",
  open: "Open hand",
  fist: "Fist",
  hold: "Weapon grip",
  trigger: "Trigger finger",
  point: "Pointing",
};
const mirror = (side, q) => (side === "left" ? q : q.set(q.x, -q.y, -q.z, q.w));
const turn = (side, x, y, z) =>
  mirror(
    side,
    new Quaternion().setFromEuler(new Euler(...[x, y, z].map(MathUtils.degToRad))),
  );
export const fingerBones = (side) => [
  ...["Metacarpal", "Proximal", "Distal"].map((j) => side + "Thumb" + j),
  ...fingers.flatMap((f) => joints.map((j) => side + f + j)),
];
// Wrap one finger around a handle without entering it. Coordinates run from the
// handle's center out past the knuckles (x) and up toward the back of the hand
// (y). Each bone turns until it just touches the handle's circles, so short
// fingers close further along than long ones.
function wrapFinger([x, y], lengths, depths, handle) {
  const limits = [95, 110, 85].map(MathUtils.degToRad);
  let heading = 0;
  return lengths.map((length, i) => {
    const touch = Math.min(
      ...handle.map(([u, v, r]) => {
        const reach = Math.hypot(u - x, y - v);
        return Math.atan2(y - v, u - x) - Math.asin(Math.min(1, (r + depths[i]) / reach));
      }),
    );
    const bend = MathUtils.clamp(
      // Past the handle the angle wraps to the far side.
      touch < -Math.PI / 2 ? touch + 2 * Math.PI - heading : touch - heading,
      0,
      limits[i],
    );
    heading += bend;
    x += length * Math.cos(heading);
    y -= length * Math.sin(heading);
    return Math.round(10 * MathUtils.radToDeg(bend)) / 10;
  });
}
// hand lists each finger's knuckle, bone lengths and flesh depths in order. The
// trigger finger keeps its authored pose.
export const fitGrip = (id, hand, handle) =>
  hand.map(({ knuckle, lengths, depths }, i) =>
    id === "trigger" && !i ? poses[id].curl[0] : wrapFinger(knuckle, lengths, depths, handle),
  );

// The thumb closes the other way, under the handle and up its far side, and lies
// beside the index finger. points are its three joints at rest as [out, up,
// along], with along running past the thumb, and beside is where it should settle
// along the handle.
// Returns local rotations on the left hand's axes.
export function fitThumb(points, depths, handle, beside) {
  const [base, middle, last] = points.map((p) => new Vector3(...p));
  const at = base.clone();
  const bones = [middle.clone().sub(base), last.clone().sub(middle)];
  bones.push(bones[1].clone().multiplyScalar(0.8));
  const frame = (along, pad) => {
    const back = pad.clone().negate();
    return new Matrix4().makeBasis(along, back.clone().cross(along), back);
  };
  const world = [];
  let heading = null;
  bones.forEach((bone, i) => {
    const length = bone.length();
    const rise = MathUtils.clamp(beside - at.z, -0.5 * length, 0.5 * length),
      flat = Math.sqrt(length * length - rise * rise);
    const touch = Math.min(
      ...handle.map(([u, v, r]) => {
        const reach = Math.hypot(u - at.x, v - at.y);
        return (
          Math.atan2(v - at.y, u - at.x) - Math.asin(Math.min(1, (r + depths[i]) / reach))
        );
      }),
    );
    heading =
      heading == null ? touch : MathUtils.clamp(touch, heading - 0.1, heading + 1.2);
    const along = new Vector3(
      flat * Math.cos(heading),
      flat * Math.sin(heading),
      rise,
    ).divideScalar(length);
    // Roll the pad toward the handle, sharing the turn along the thumb.
    const roll = [0.45, 0.8, 1][i] * (Math.PI / 2);
    const up = new Vector3(-Math.sin(heading), Math.cos(heading), 0);
    const pad = new Vector3(0, 0, -1)
      .multiplyScalar(Math.cos(roll))
      .addScaledVector(up, Math.sin(roll));
    pad.addScaledVector(along, -pad.dot(along)).normalize();
    // At rest the thumb bends around the vertical axis, so its pad faces there.
    const rest = bone.clone().divideScalar(length);
    const restPad = new Vector3(0, 1, 0).cross(rest).normalize();
    world.push(
      new Quaternion().setFromRotationMatrix(
        frame(along, pad).multiply(frame(rest, restPad).transpose()),
      ),
    );
    at.addScaledVector(along, length);
  });
  return world.map((q, i) =>
    (i ? world[i - 1].clone().invert().multiply(q) : q.clone())
      .toArray()
      .map((v) => Math.round(1e5 * v) / 1e5),
  );
}

// VRM bone name to normalized local rotation. A held item brings its own curl.
export function gripPose(id, side, curl = poses[id].curl, thumb) {
  const turns = [
    ...(thumb
      ? thumb.map((q) => mirror(side, new Quaternion(...q).normalize()))
      : poses[id].thumb.map((t) => turn(side, ...t))),
    ...curl.flatMap((f) => f.map((a) => turn(side, 0, 0, -a))),
  ];
  return new Map(fingerBones(side).map((name, i) => [name, turns[i]]));
}
