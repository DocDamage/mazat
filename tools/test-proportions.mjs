import { readFile } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";
import { proportionKeys, proportionReach } from "../src/anatomy/proportions.js";
import { readAvatar } from "../src/avatar.js";
import { sculptStarter } from "../src/catalog.js";
import { compose } from "../src/compose.js";
import { stream } from "../src/fit.js";
import { bindMatrices, frame, resculpt, sculptSource } from "../src/sculpt.js";
import { tissueShape } from "../src/soft-tissue.js";
import { Matrix4, Quaternion, Vector3 } from "three";

const load = async (name) =>
  new Uint8Array(await readFile(new URL("../public/library/" + name, import.meta.url)));
const lib = JSON.parse(new TextDecoder().decode(await load("index.json")));
const rigs = {};
await Promise.all(
  [["Female", "Yvette-Proto"], ["Male", "Rimor"]].map(async ([body, id]) => {
    let source;
    const p = { ...sculptStarter(id), wings: "bat", weapon: "sword" };
    const model = readAvatar(await compose(p, lib, load, (m) => (source = sculptSource(m))));
    rigs[body] = { p, model, source };
  }),
);

function worlds(doc) {
  const out = [];
  (function walk(list, p) {
    for (const i of list ?? []) {
      const n = doc.nodes[i];
      out[i] = new Matrix4().compose(
        new Vector3(...(n.translation ?? [0, 0, 0])),
        new Quaternion(...(n.rotation ?? [0, 0, 0, 1])),
        new Vector3(...(n.scale ?? [1, 1, 1])),
      );
      if (p) out[i].premultiply(p);
      walk(n.children, out[i]);
    }
  })(doc.scenes[doc.scene ?? 0].nodes);
  return out;
}
const meshes = (doc) => doc.nodes.filter((n) => n.mesh != null && n.skin != null);
function snapshot({ model }) {
  const { doc } = model;
  const world = worlds(doc);
  const bones = doc.extensions.VRMC_vrm.humanoid.humanBones;
  return {
    at: (k) => new Vector3().setFromMatrixPosition(world[bones[k].node]),
    world,
    parts: meshes(doc).flatMap((n) =>
      doc.meshes[n.mesh].primitives.map((q) => ({
        mesh: n.name,
        material: doc.materials[q.material].name,
        pos: stream(model, q.attributes.POSITION).slice(),
        normal: stream(model, q.attributes.NORMAL).slice(),
        used: [...new Set(stream(model, q.indices))],
      })),
    ),
    nodes: structuredClone(doc.nodes.map((n) => n.translation)),
    binds: doc.skins.map((s) => bindMatrices(model, s).slice()),
    colliders: structuredClone(doc.extensions.VRMC_springBone.colliders),
  };
}
function shaped(body, values) {
  const rig = rigs[body];
  resculpt(rig.model, rig.source, body, { preset: "Athletic", values });
  return snapshot(rig);
}
// Largest difference between two structures of numbers.
function farthest(a, b) {
  if (typeof a === "number") return Math.abs(a - b);
  if (!a || typeof a !== "object") return a === b ? 0 : Infinity;
  let most = 0;
  for (const k of Object.keys(a)) most = Math.max(most, farthest(a[k], b[k]));
  return most;
}
const floor = (s) => {
  let low = Infinity;
  for (const p of s.parts) for (const i of p.used) low = Math.min(low, p.pos[3 * i + 1]);
  return low;
};

for (const body of ["Female", "Male"]) {
  test(body + ": each control changes its own length and keeps the feet down", () => {
    const base = shaped(body, {});
    const length = {
      legLength: (s) => s.at("leftUpperLeg").distanceTo(s.at("leftFoot")),
      torsoLength: (s) => s.at("spine").distanceTo(s.at("neck")),
      neckLength: (s) => s.at("neck").distanceTo(s.at("head")),
      armLength: (s) => s.at("leftUpperArm").distanceTo(s.at("leftHand")),
      handSize: (s) => s.at("leftHand").distanceTo(s.at("leftMiddleProximal")),
      footSize: (s) => s.at("leftFoot").distanceTo(s.at("leftToes")),
    };
    for (const key of proportionKeys)
      for (const v of [-100, 100]) {
        const next = shaped(body, { [key]: v });
        for (const [other, measure] of Object.entries(length)) {
          const ratio = measure(next) / measure(base);
          const want = other === key ? 1 + (v / 100) * proportionReach[key] : 1;
          assert.ok(Math.abs(ratio - want) < 0.006, `${key} ${v} changed ${other} by ${ratio}`);
        }
        assert.ok(Math.abs(floor(next) - floor(base)) < 0.006, key + " floor");
        assert.ok(
          Math.abs(next.at("leftHand").x + next.at("rightHand").x) < 1e-4,
          key + " symmetry",
        );
      }
  });

  test(body + ": extremes keep the bind pose, normals and triangles sound", () => {
    const base = shaped(body, {});
    for (const v of [-100, 100]) {
      const next = shaped(body, Object.fromEntries(proportionKeys.map((k) => [k, v])));
      const { doc } = rigs[body].model;
      // At rest, world × inverse bind must be the identity for every joint.
      doc.skins.forEach((skin, k) =>
        skin.joints.forEach((j, n) => {
          const m = next.world[j].clone().multiply(new Matrix4().fromArray(next.binds[k], 16 * n));
          m.elements.forEach((e, i) =>
            assert.ok(Math.abs(e - (i % 5 ? 0 : 1)) < 2e-4, doc.nodes[j].name),
          );
        }),
      );
      next.parts.forEach((p, n) => {
        const was = base.parts[n];
        for (const i of p.used) {
          const size = Math.hypot(...p.normal.subarray(3 * i, 3 * i + 3));
          assert.ok(Math.abs(size - 1) < 1e-3, p.material);
          // Blending between bones must not throw a vertex out of place.
          const moved = Math.hypot(...[0, 1, 2].map((c) => p.pos[3 * i + c] - was.pos[3 * i + c]));
          assert.ok(moved < 0.35, p.material + " moved " + moved);
        }
      });
      // The face stays rigid, so expressions fit it.
      const face = next.parts.find((p) => /_Face_\d+_SKIN/.test(p.material)),
        was = base.parts[next.parts.indexOf(face)];
      const [a, b] = [face.used[0], face.used.at(-1)];
      for (let c = 0; c < 3; c++)
        assert.ok(
          Math.abs(
            face.pos[3 * a + c] - face.pos[3 * b + c] - was.pos[3 * a + c] + was.pos[3 * b + c],
          ) < 1e-5,
        );
    }
  });

  test(body + ": edits never drift, neutral restores everything", () => {
    const first = shaped(body, {});
    const tall = { legLength: 80, armLength: -60, handSize: 50, footSize: 40, frame: 70 };
    const once = shaped(body, tall);
    for (let i = 0; i < 3; i++) shaped(body, { ...tall, torsoLength: -100 });
    const again = shaped(body, tall);
    const last = shaped(body, Object.fromEntries(proportionKeys.map((k) => [k, 0])));
    for (const [a, b] of [[once, again], [first, last]])
      for (const key of ["parts", "nodes", "binds", "colliders"])
        assert.ok(farthest(b[key], a[key]) < 1e-6, key + " drifted");
    assert.equal(rigs[body].model.doc.asset.extras.mazatProportions, undefined);
  });
}

test("live edits match a fresh build, weapon and wings included", async () => {
  for (const body of ["Female", "Male"]) {
    const values = { legLength: 60, torsoLength: 40, armLength: 50, footSize: -50, waist: 30 };
    const p = structuredClone(rigs[body].p);
    p.sculpt = { preset: "Athletic", values };
    const built = snapshot({ model: readAvatar(await compose(p, lib, load)) });
    const live = shaped(body, values);
    built.parts.forEach((q, n) => {
      for (const i of q.used)
        for (let c = 0; c < 3; c++)
          assert.ok(
            Math.abs(q.pos[3 * i + c] - live.parts[n].pos[3 * i + c]) < 2e-4,
            q.mesh + " " + q.material,
          );
    });
  }
});

test("soft tissue follows the body up and scales with the original shoulder", () => {
  for (const region of ["breast", "glutes"]) {
    const read = (values) => {
      const s = shaped("Female", values);
      const skin = s.parts.find((p) => /_Body_\d+_SKIN/.test(p.material));
      const points = Float32Array.from(skin.used.flatMap((i) => [...skin.pos.subarray(3 * i, 3 * i + 3)]));
      const own = rigs.Female.model.doc.asset.extras.mazatProportions;
      const scale = (own?.shoulder ?? frame(rigs.Female.model).arm.y) / 0.94;
      const lift = own?.[region === "breast" ? "chest" : "seat"] ?? 0;
      return { shape: tissueShape(region, points, scale, lift), lift };
    };
    const base = read({}),
      tall = read({ legLength: 100, torsoLength: 100 });
    assert.ok(tall.lift > 0.05);
    const moved = tall.shape.centre[1] - base.shape.centre[1];
    assert.ok(Math.abs(moved - tall.lift) < 0.012, region + " " + moved + " vs " + tall.lift);
  }
});

test("PS2 bakes proportions too", async () => {
  const height = async (values) => {
    const p = { ...sculptStarter("Yvette-Proto"), build: "PS2", sculpt: { values } };
    const model = readAvatar(await compose(p, lib, load));
    return Math.max(...model.doc.accessors.filter((a) => a.type === "VEC3" && a.max).map((a) => a.max[1]));
  };
  const [plain, tall] = await Promise.all([height({}), height({ legLength: 100 })]);
  assert.ok(tall - plain > 0.08, String(tall - plain));
});
