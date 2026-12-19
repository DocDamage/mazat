import { Matrix4, Quaternion, Vector3 } from "three";
import { readGlb } from "../avatar.js";
import { stream } from "../fit.js";
import { checkTrack, locate, sampleRotation } from "./track.js";

const fps = 30,
  maxSeconds = 180,
  maxBytes = 64 * 2 ** 20;

// Read a VRM Animation (.vrma) into the same normalized clip format as
// public/library/motion. Body bones and the height of the hips are used.
// Expressions, gaze and travel across the floor are left out.
export function readVrma(bytes) {
  if (bytes.length > maxBytes) throw Error("This animation file is too large.");
  let model;
  try {
    model = readGlb(bytes);
  } catch {
    throw Error("Choose a .vrma animation file.");
  }
  const { doc } = model;
  const humans = doc.extensions?.VRMC_vrm_animation?.humanoid?.humanBones;
  const animation = doc.animations?.[0];
  if (!humans?.hips || !animation) throw Error("Choose a .vrma animation file.");

  const world = [],
    above = [];
  (function walk(list, parent) {
    for (const i of list ?? []) {
      if (world[i]) throw Error("Invalid animation skeleton");
      const n = doc.nodes[i];
      above[i] = parent;
      world[i] = new Matrix4().compose(
        new Vector3(...(n.translation ?? [0, 0, 0])),
        new Quaternion(...(n.rotation ?? [0, 0, 0, 1])),
        new Vector3(...(n.scale ?? [1, 1, 1])),
      );
      if (parent != null) world[i].premultiply(world[parent]);
      walk(n.children, i);
    }
  })(doc.scenes[doc.scene ?? 0].nodes, null);
  const turn = (i) =>
    i == null ? new Quaternion() : new Quaternion().setFromRotationMatrix(world[i]);

  const tracks = new Map();
  for (const { sampler, target } of animation.channels) {
    if (!["rotation", "translation"].includes(target.path)) continue;
    const { input, output, interpolation } = animation.samplers[sampler];
    const times = stream(model, input),
      width = target.path === "rotation" ? 4 : 3;
    let values = stream(model, output);
    // Cubic keys store tangents around each value. Keep the values.
    if (interpolation === "CUBICSPLINE")
      values = Float32Array.from({ length: values.length / 3 }, (_, i) => {
        const key = Math.floor(i / width);
        return values[(3 * key + 1) * width + (i % width)];
      });
    checkTrack(times, values, width);
    tracks.set(target.node + "." + target.path, { times, values, step: interpolation === "STEP" });
  }

  const bones = Object.entries(humans)
    .filter(([name, { node }]) => !/Eye$|^jaw$/.test(name) && world[node] && tracks.has(node + ".rotation"))
    .map(([name, { node }]) => ({ name, node }));
  const lift = tracks.get(humans.hips.node + ".translation");
  // The player reads the height from a row after the hips and other bones.
  const hips = bones.findIndex((b) => b.name === "hips");
  if (hips > 0) bones.unshift(...bones.splice(hips, 1));
  else if (hips < 0 && lift) bones.unshift({ name: "hips", node: humans.hips.node });
  if (!bones.length) throw Error("This animation does not move a humanoid.");

  const duration = Math.max(...[...tracks.values()].map((t) => t.times.at(-1)));
  if (!(duration <= maxSeconds)) throw Error("Choose an animation up to 3 minutes long.");
  const frames = Math.max(2, Math.round(duration * fps) + 1);
  const rows = bones.length + Number(!!lift);
  const data = new Float32Array(frames * rows * 4);
  const q = new Quaternion();
  for (const [b, { node }] of bones.entries()) {
    const track = tracks.get(node + ".rotation");
    const before = turn(above[node]),
      after = turn(node).invert();
    for (let f = 0; f < frames; f++) {
      const at = (f / (frames - 1)) * duration;
      if (track) sampleRotation(track.times, track.values, at, q, track.step);
      else q.fromArray(doc.nodes[node].rotation ?? [0, 0, 0, 1]);
      // Rotation away from the file's own rest pose, along world axes.
      q.premultiply(before).multiply(after).toArray(data, 4 * (f * rows + b));
    }
  }
  const height = new Vector3().setFromMatrixPosition(world[humans.hips.node]).y;
  if (lift) {
    const parent = above[humans.hips.node];
    const v = new Vector3(),
      w = new Vector3();
    for (let f = 0; f < frames; f++) {
      const [a, b, t] = locate(lift.times, (f / (frames - 1)) * duration, lift.step);
      v.fromArray(lift.values, 3 * a).lerp(w.fromArray(lift.values, 3 * b), t);
      if (parent != null) v.applyMatrix4(world[parent]);
      data[4 * (f * rows + bones.length) + 1] = v.y - height;
    }
  }
  if (!data.every(Number.isFinite)) throw Error("Invalid animation value");
  return {
    bones: bones.map((b) => b.name),
    frames,
    duration,
    offset: !!lift,
    // Scales the rise and fall of the hips to another character's legs.
    height: height > 0.05 ? height : undefined,
    data,
  };
}
