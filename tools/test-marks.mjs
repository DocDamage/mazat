import { readFile } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";
import { decode, encode } from "fast-png";
import { readAvatar } from "../src/avatar.js";
import { compose, imageAt } from "../src/compose.js";
import { stream } from "../src/fit.js";
import { fromTemplate } from "../src/templates.js";
import { validate } from "../src/catalog.js";
import {
  bakeMarks,
  markRegions,
  maxMarks,
  skinJoints,
  validateMarks,
} from "../src/materials/marks.js";

const load = async (name) =>
  new Uint8Array(await readFile(new URL("../public/library/" + name, import.meta.url)));
const lib = JSON.parse(new TextDecoder().decode(await load("index.json")));
const catalog = JSON.parse(new TextDecoder().decode(await load("marks/index.json")));

test("every catalog mark has a stamp and a known body area", async () => {
  assert.ok(catalog.marks.length >= 150);
  const sets = new Set(catalog.sets.map((s) => s.id));
  for (const m of catalog.marks) {
    assert.ok(sets.has(m.set), m.id);
    assert.ok(markRegions[m.region], m.id);
    const png = decode(await load(m.file));
    assert.equal(png.channels, 4, m.id + " needs transparency");
    assert.ok(Math.max(png.width, png.height) <= 384, m.id);
    let opaque = 0;
    for (let i = 3; i < png.data.length; i += 4) if (png.data[i] > 128) opaque++;
    assert.ok(opaque > 200, m.id + " is nearly empty");
  }
});

test("mark settings are checked", () => {
  const ok = [
    { id: "tat-01-02", region: "chest" },
    { id: "scr-01-05", region: "forearm", side: "right", size: 140, rotate: -30, x: 10, y: -5, opacity: 60, flip: true },
  ];
  validateMarks(ok);
  validateMarks(undefined);
  for (const bad of [
    {},
    [{ id: "tat-01-02", region: "elbow" }],
    [{ id: "tat-01-02", region: "forearm" }],
    [{ id: "tat-01-02", region: "chest", side: "left" }],
    [{ id: "../x", region: "chest" }],
    [{ id: "tat-01-02", region: "chest", size: 900 }],
    [{ id: "tat-01-02", region: "chest", image: "x" }],
    Array.from({ length: maxMarks + 1 }, () => ({ id: "tat-01-02", region: "chest" })),
  ])
    assert.throws(() => validateMarks(bad));
  const p = fromTemplate("mika");
  validate({ ...p, marks: ok }, lib);
  assert.throws(() => validate({ ...p, marks: [{ id: "tat-01-02", region: "elbow" }] }, lib));
});

// A plain texture and an opaque square stamp make every painted texel visible.
const size = 1024;
const plain = encode({ width: size, height: size, channels: 3, data: new Uint8Array(size * size * 3).fill(200) });
const square = encode({ width: 64, height: 64, channels: 4, data: new Uint8Array(64 * 64 * 4).fill(255).map((v, i) => (i % 4 === 3 ? 255 : 30)) });

async function skinOf(id, node) {
  // No outfit: clothing trims away the skin it covers.
  const model = readAvatar(await compose({ ...fromTemplate(id), outfit: "none", wear: {} }, lib, load));
  const { doc } = model;
  const mesh = doc.meshes[doc.nodes.find((n) => n.name === node && n.mesh != null).mesh];
  const q = mesh.primitives.find((q) => /_(Body|Face)_00_SKIN/.test(doc.materials[q.material].name));
  return {
    joints: skinJoints(model),
    skin: {
      pos: stream(model, q.attributes.POSITION),
      uv: stream(model, q.attributes.TEXCOORD_0),
      indices: Uint32Array.from(stream(model, q.indices)),
    },
  };
}
// Resting positions of the triangles whose centre texel was painted.
function painted(png, { pos, uv, indices }) {
  const { data, channels } = decode(png);
  const hits = [];
  for (let t = 0; t < indices.length; t += 3) {
    const [a, b, c] = indices.subarray(t, t + 3);
    const u = (uv[2 * a] + uv[2 * b] + uv[2 * c]) / 3,
      v = (uv[2 * a + 1] + uv[2 * b + 1] + uv[2 * c + 1]) / 3;
    const i = (Math.floor(v * size) * size + Math.floor(u * size)) * channels;
    if (data[i] < 100) hits.push([0, 1, 2].map((k) => (pos[3 * a + k] + pos[3 * b + k] + pos[3 * c + k]) / 3));
  }
  return hits;
}

test("body areas land on the matching part of both bodies", async () => {
  for (const id of ["mika", "elio"]) {
    const { joints: J, skin } = await skinOf(id, "Body");
    const bake = (region, side) =>
      painted(bakeMarks(plain, skin, J, [{ id: "x", region, side, size: 60 }], { x: square }), skin);
    const L = J.leftLowerArm, H = J.leftHand, K = J.leftLowerLeg, F = J.leftFoot;
    const checks = {
      chest: ([, y, z]) => z > 0 && y > J.chest[1] - 0.1 && y < J.neck[1] + 0.03,
      back: ([, , z]) => z < 0,
      abdomen: ([, y, z]) => z > 0 && y < J.chest[1] + 0.05 && y > J.hips[1] - 0.06,
      forearm: ([x]) => x > L[0] - 0.02 && x < H[0] + 0.03,
      upperArm: ([x]) => x > J.leftUpperArm[0] - 0.01 && x < L[0] + 0.03,
      calf: ([x, y]) => x > 0 && y < K[1] + 0.04 && y > F[1] - 0.02,
      thigh: ([x, y]) => x > 0 && y < J.leftUpperLeg[1] + 0.02 && y > K[1] - 0.04,
      ribs: ([x, y]) => x > 0.03 && y < J.leftUpperArm[1] - 0.03,
      hand: ([x, y]) => x > H[0] - 0.02 && y > H[1] - 0.03,
      neck: ([, y, z]) => z > -0.035 && y > J.upperChest[1] - 0.05,
    };
    for (const [region, inside] of Object.entries(checks)) {
      const side = markRegions[region].sided ? "left" : undefined;
      const hits = bake(region, side);
      assert.ok(hits.length > 5, id + " " + region + " paints nothing");
      const stray = hits.filter((p) => !inside(p));
      assert.ok(stray.length <= hits.length * 0.03, id + " " + region + " strays " + stray.length + "/" + hits.length);
    }
    // The right side mirrors the left.
    for (const region of ["forearm", "calf", "shoulderBlade", "ribs"]) {
      const right = bake(region, "right");
      assert.ok(right.length > 5 && right.every(([x]) => x < 0.01), id + " right " + region);
    }
  }
});

test("face areas paint the face texture on the chosen side", async () => {
  const { joints, skin } = await skinOf("mika", "Face");
  for (const region of ["face", "eye", "cheek", "temple"]) {
    const side = markRegions[region].sided ? "left" : undefined;
    const hits = painted(bakeMarks(plain, skin, joints, [{ id: "x", region, side }], { x: square }), skin);
    assert.ok(hits.length > 3, region);
    // Angled areas sit on the side of the face; none reaches the back of the head.
    const back = region === "cheek" || region === "temple" ? -0.05 : -0.02;
    assert.ok(hits.every(([, , z]) => z > back), region + " reaches the back of the head");
    if (side) assert.ok(hits.filter(([x]) => x < -0.01).length <= hits.length * 0.05, region + " crosses sides");
  }
});

test("compose bakes marks into the skin and refreshes when they change", async () => {
  const build = async (marks) => {
    const model = readAvatar(await compose({ ...fromTemplate("elio"), outfit: "none", wear: {}, marks }, lib, load));
    const find = (re) => model.doc.materials.findIndex((m) => re.test(m.name));
    return {
      body: imageAt(model, find(/_Body_00_SKIN/)),
      face: imageAt(model, find(/_Face_00_SKIN/)),
    };
  };
  const bare = await build(undefined);
  const chest = await build([{ id: "tat-08-02", region: "chest" }]);
  const back = await build([{ id: "tat-08-02", region: "back" }]);
  const eye = await build([{ id: "scr-01-01", region: "eye", side: "left" }]);
  const same = (a, b) => Buffer.from(a).equals(Buffer.from(b));
  assert.ok(!same(bare.body, chest.body));
  assert.ok(!same(chest.body, back.body), "a moved mark reused a cached texture");
  assert.ok(same(bare.face, chest.face));
  assert.ok(!same(bare.face, eye.face));
  assert.ok(same(bare.body, eye.body));
  await assert.rejects(() =>
    compose({ ...fromTemplate("elio"), base: "import", marks: [{ id: "tat-08-02", region: "chest" }] }, lib, load),
  );
});
