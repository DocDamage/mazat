import { test } from "node:test";
import assert from "node:assert/strict";
import { Quaternion, Vector3 } from "three";
import { packGlb } from "../src/avatar.js";
import { checkTrack, sampleRotation } from "../src/animation/track.js";
import { readVrma } from "../src/animation/vrma.js";

const turn = (axis, angle) => new Quaternion().setFromAxisAngle(new Vector3(...axis), angle);
const same = (a, b, text) => assert.ok(Math.abs(Math.abs(a.dot(b)) - 1) < 1e-5, text);

// A three-bone file whose rest pose is turned, as files from other tools are.
function file({ cubic = false, change = () => {} } = {}) {
  const rest = { root: turn([0, 1, 0], Math.PI / 2), hips: turn([1, 0, 0], 0.4), spine: turn([0, 0, 1], -0.7) };
  const chunks = [],
    accessors = [],
    bufferViews = [];
  let length = 0;
  const add = (values, type) => {
    const data = new Uint8Array(Float32Array.from(values).buffer);
    bufferViews.push({ buffer: 0, byteOffset: length, byteLength: data.length });
    chunks.push(data);
    length += data.length;
    const width = { SCALAR: 1, VEC3: 3, VEC4: 4 }[type];
    accessors.push({ bufferView: bufferViews.length - 1, componentType: 5126, type, count: values.length / width });
    return accessors.length - 1;
  };
  const spineKeys = [rest.spine, rest.spine.clone().multiply(turn([0, 1, 0], 1))];
  const flat = spineKeys.flatMap((q) =>
    cubic ? [9, 9, 9, 9, ...q.toArray(), 9, 9, 9, 9] : q.toArray(),
  );
  const times = add([0, 2], "SCALAR");
  const doc = {
    asset: { version: "2.0" },
    buffers: [{ byteLength: 0 }],
    bufferViews,
    accessors,
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [
      { name: "root", children: [1], rotation: rest.root.toArray() },
      { name: "hips", children: [2], translation: [0, 0.8, 0], rotation: rest.hips.toArray() },
      { name: "spine", rotation: rest.spine.toArray() },
    ],
    animations: [
      {
        samplers: [
          { input: times, output: add(flat, "VEC4"), ...(cubic ? { interpolation: "CUBICSPLINE" } : {}) },
          { input: times, output: add([0, 0.8, 0, 0, 0.6, 0], "VEC3") },
        ],
        channels: [
          { sampler: 0, target: { node: 2, path: "rotation" } },
          { sampler: 1, target: { node: 1, path: "translation" } },
        ],
      },
    ],
    extensionsUsed: ["VRMC_vrm_animation"],
    extensions: {
      VRMC_vrm_animation: {
        specVersion: "1.0",
        humanoid: { humanBones: { hips: { node: 1 }, spine: { node: 2 } } },
      },
    },
  };
  change(doc);
  return { bytes: new Uint8Array(packGlb(doc, chunks, length)), rest };
}

for (const cubic of [false, true])
  test("an animation is freed from its own rest pose" + (cubic ? ", cubic keys" : ""), () => {
    const { bytes, rest } = file({ cubic });
    const clip = readVrma(bytes);
    assert.deepEqual(clip.bones, ["hips", "spine"]);
    assert.equal(clip.frames, 61);
    assert.equal(clip.duration, 2);
    assert.equal(clip.data.length, 61 * 3 * 4);
    const row = (f, b) => new Quaternion().fromArray(clip.data, 4 * (f * 3 + b));
    same(row(0, 0), new Quaternion(), "still hips");
    same(row(0, 1), new Quaternion(), "rest is identity");
    // The same local turn about +Y, seen along world axes.
    const world = rest.root.clone().multiply(rest.hips).multiply(rest.spine);
    const expected = world.clone().multiply(turn([0, 1, 0], 1)).multiply(world.clone().invert());
    same(row(60, 1), expected, "end pose");
    assert.ok(Math.abs(clip.height - 0.8) < 1e-6);
    assert.ok(Math.abs(clip.data[4 * (60 * 3 + 2) + 1] + 0.2) < 1e-6, "hips drop");
  });

test("rotation sampling takes the short way and clamps", () => {
  const a = turn([0, 1, 0], 0.2),
    b = turn([0, 1, 0], 0.6);
  const values = [...a.toArray(), ...b.toArray().map((v) => -v)];
  same(sampleRotation([0, 1], values, 0.5), turn([0, 1, 0], 0.4), "middle");
  same(sampleRotation([0, 1], values, 9), b, "after");
  same(sampleRotation([0, 1], values, 0.9, undefined, true), a, "step");
});

test("broken files are refused", () => {
  assert.throws(() => readVrma(new Uint8Array(8)), /vrma/);
  assert.throws(() => readVrma(file({ change: (d) => delete d.extensions }).bytes), /vrma/);
  assert.throws(() => readVrma(file({ change: (d) => (d.nodes[2].children = [0]) }).bytes));
  assert.throws(() => checkTrack([0, 0], [0, 0, 0, 1, 0, 0, 0, 1], 4));
  assert.throws(() => checkTrack([0], [0, 0, 0, 0], 4));
  assert.throws(() => checkTrack([0], [NaN, 0, 0], 3));
});
