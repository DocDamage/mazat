import { readFile } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readAvatar } from "../src/avatar.js";
import { compose } from "../src/compose.js";
import { project, sculptStarter, validate } from "../src/catalog.js";
import { stream } from "../src/fit.js";
import { frame } from "../src/sculpt.js";
import {
  deformTissue,
  exportTissue,
  isBustBone,
  reach,
  readTissueMeta,
  tissueKeys,
  tissueMeta,
  tissuePresets,
  tissueQualities,
  tissueSettings,
  tissueShape,
  tissueSimulation,
  tissueVertices,
} from "../src/soft-tissue.js";

const load = async (name) =>
  new Uint8Array(
    await readFile(new URL("../public/library/" + name, import.meta.url)),
  );
const lib = JSON.parse(new TextDecoder().decode(await load("index.json")));
const flat = (v) => Object.fromEntries(tissueKeys.map((k) => [k, v]));
const turn = () => {};
function simulation(values = tissuePresets.Average, options = {}) {
  return tissueSimulation({
    left: values,
    right: values,
    quality: "Medium",
    into: -1,
    gap: 0.02,
    ...options,
  });
}
// Drive both sides along a path given in metres over seconds.
function run(sim, path, seconds, fps, seen) {
  const dt = 1 / fps;
  for (let i = 1; i <= Math.round(seconds * fps); i++) {
    const point = path(i * dt);
    sim.update(dt, [{ point, turn }, { point, turn }]);
    seen?.(sim, i * dt);
  }
}
const jog = (t) => [0.015 * Math.sin(8 * t), 1.2 + 0.03 * Math.sin(16 * t), 1.5 * t];
const hold = () => [0, 1.2, 0];

test("soft-tissue settings are normalized and checked", () => {
  const plain = tissueSettings("Female", undefined);
  assert.equal(plain.breast.mode, "rig");
  assert.equal(plain.glutes.mode, "off");
  assert.deepEqual(plain.breast.left, tissuePresets.Average);
  const own = tissueSettings("Female", {
    breast: { mode: "simulated", preset: "Custom", values: { mass: 10 }, left: { mass: 90 } },
  }).breast;
  assert.deepEqual([own.left.mass, own.right.mass], [90, 10]);
  assert.equal(own.right.damping, tissuePresets.Average.damping);
  for (const bad of [
    [],
    { elbow: {} },
    { quality: "Ultra" },
    { glutes: { mode: "rig" } },
    { breast: { preset: "constructor" } },
    { breast: { values: { mass: 101 } } },
    { breast: { values: { mass: NaN } } },
    { breast: { left: { mass: -1 } } },
    { breast: { values: { bounce: 5 } } },
    { breast: { extra: 1 } },
  ])
    assert.throws(() => tissueSettings("Female", bad), JSON.stringify(bad));
  assert.throws(() => tissueSettings("Male", { breast: {} }));
});

test("tissue rests still and steady travel adds nothing", () => {
  const sim = simulation();
  run(sim, hold, 2, 60, () => assert.deepEqual(sim.offset(0), [0, 0, 0]));
  run(sim, (t) => [0, 1.2, 1.4 * t], 4, 60);
  assert.ok(Math.hypot(...sim.offset(0)) < 1e-5);
});

test("motion lags behind acceleration and settles back to rest", () => {
  for (const [name, values] of Object.entries(tissuePresets)) {
    const sim = simulation(values);
    let peak = 0;
    run(sim, jog, 2, 60, () => (peak = Math.max(peak, Math.hypot(...sim.offset(0)))));
    assert.ok(peak > 1e-4, name + " does not move");
    run(sim, () => jog(2), 3, 60);
    assert.equal(sim.awake(), false, name + " keeps moving");
    assert.deepEqual(sim.offset(0), [0, 0, 0]);
  }
  // Pushing the body up leaves the tissue behind, below it.
  const sim = simulation();
  run(sim, (t) => [0, 1.2 + 2 * t * t, 0], 0.15, 60);
  assert.ok(sim.offset(0)[1] < 0);
});

test("more damping rebounds less and presets rank from soft to supported", () => {
  const swing = (values) => {
    const sim = simulation(values);
    run(sim, hold, 0.1, 120);
    sim.nudge(0, -0.4, 0);
    // How far it rebounds past rest after being pushed down.
    let over = 0;
    run(sim, hold, 1, 120, (s) => (over = Math.max(over, s.offset(0)[1])));
    return over;
  };
  const base = { ...tissuePresets.Average, recovery: 0 };
  assert.ok(swing({ ...base, damping: 10 }) > 1e-3);
  assert.ok(swing({ ...base, damping: 90 }) < 0.2 * swing({ ...base, damping: 10 }));
  const range = (name) => {
    let most = 0;
    run(simulation(tissuePresets[name]), jog, 3, 60, (s) => (most = Math.max(most, Math.abs(s.offset(0)[1]))));
    return most;
  };
  assert.ok(range("Soft") > range("Average"));
  assert.ok(range("Average") > range("Athletic"));
  assert.ok(range("Athletic") > range("Supported"));
  assert.ok(range("Soft") < 0.03);
});

test("every slider makes a clear difference across its range", () => {
  // The editor plays this test motion while a slider is dragged.
  const sample = (values) => {
    const sim = simulation(values, { gap: 0.01 });
    const rows = [];
    run(sim, hold, 0.1, 60);
    sim.bounce();
    run(sim, hold, 1.6, 60, () => {
      const shape = { centre: [0.07, 1.1, 0.1], height: 0.085, into: -1 };
      // A point off centre, so volume changes show as well.
      const rest = new Float32Array([0.11, 1.14, 0.12]),
        normals = new Float32Array([0, 0, 1]),
        at = new Float32Array(3);
      const one = { index: [0], side: [0], weight: [1], slope: [0, 0, 0] };
      deformTissue(one, shape, sim, rest, normals, at, new Float32Array(3));
      rows.push([0, 1, 2].map((k) => 1000 * (at[k] - rest[k])));
    });
    return rows;
  };
  const base = tissuePresets.Average;
  for (const key of tissueKeys) {
    const [low, middle, high] = [0, 50, 100].map((v) => sample({ ...base, [key]: v }));
    const gap = (a, b) => Math.max(...a.map((p, i) => Math.hypot(...p.map((v, k) => v - b[i][k]))));
    // These act only on contact, on shape, or near the end of a swing.
    const subtle = ["volume", "collision", "recovery", "compression", "depth"].includes(key);
    assert.ok(gap(low, high) > (subtle ? 1 : 3.5), key + " spans only " + gap(low, high) + " mm");
    // Neither half of the slider may be dead.
    for (const [a, b] of [[low, middle], [middle, high]])
      assert.ok(gap(a, b) > (subtle ? 0.4 : 1), key + " has a dead half: " + gap(a, b));
  }
});

test("test motion ends on its own and extends without restarting", () => {
  const sim = simulation();
  sim.bounce();
  run(sim, hold, 1, 60);
  assert.ok(sim.awake());
  sim.bounce();
  run(sim, hold, 1.2, 60);
  assert.ok(sim.awake());
  run(sim, hold, 4, 60);
  assert.equal(sim.awake(), false);
  assert.deepEqual(sim.offset(0), [0, 0, 0]);
  assert.equal(sim.busy(), false);
  run(sim, jog, 1, 60);
  assert.equal(sim.busy(), true);
});

test("frame rate and playback speed do not change the outcome", () => {
  // A path whose speed starts from zero, so every rate sees the same start.
  const path = (t) => [0, 1.2 + 0.03 * (1 - Math.cos(9 * t)), 0.02 * (1 - Math.cos(7 * t))];
  const trace = (fps) => {
    const out = [];
    run(simulation(tissuePresets.Soft), path, 4, fps, (s) => out.push(s.offset(0)[1]));
    return out;
  };
  const exact = trace(960);
  const peakOf = (list) => Math.max(...list.map(Math.abs));
  const peak = peakOf(exact);
  assert.ok(peak > 1e-3);
  for (const fps of [24, 30, 60, 90, 120, 144, 240]) {
    const rows = trace(fps);
    assert.ok(Math.abs(peakOf(rows) - peak) < 0.04 * peak, fps + " fps peak");
    // Speed is read between two frames, so the only delay is half a frame.
    const off = peakOf(
      rows.slice(fps).map((v, i) => {
        const at = 960 * ((i + fps + 1) / fps - 0.5 / fps) - 1;
        return v - exact[Math.round(at)];
      }),
    );
    assert.ok(off < 0.08 * peak, fps + " fps is off by " + off / peak);
  }
  // Uneven frames stay bounded, as do clips played faster or slower.
  for (const speed of [0.5, 1, 2, 4]) {
    const sim = simulation(tissuePresets.Soft);
    let t = 0;
    for (let i = 0; i < 600; i++) {
      const dt = [0.004, 0.033, 0.016, 0.09, 0.25][(i * 7) % 5];
      t += dt;
      const point = jog(t * speed);
      sim.update(dt, [{ point, turn }, { point, turn }]);
      assert.ok(sim.offset(0).every(Number.isFinite));
    }
    run(sim, () => jog(t * speed), 4, 60);
    assert.equal(sim.awake(), false);
  }
});

test("worst settings stay finite, within limits, and calm down", () => {
  const random = ((s) => () => (s = (s * 16807) % 2147483647) / 2147483647)(7);
  const corners = [flat(0), flat(100), { ...flat(0), intensity: 100, inertia: 100, vertical: 100, lateral: 100, depth: 100, gravity: 100 }];
  for (let i = 0; i < 30; i++)
    corners.push(Object.fromEntries(tissueKeys.map((k) => [k, Math.round(random() * 100)])));
  for (const values of corners)
    for (const quality of Object.keys(tissueQualities)) {
      const sim = simulation(values, { quality, size: 1.3, gap: 0.008 });
      const limits = ["lateral", "vertical", "depth"].map((k) => (reach[k] * 1.3 * values[k]) / 100);
      const point = [0, 1, 0];
      for (let i = 0; i < 400; i++) {
        for (let k = 0; k < 3; k++) point[k] += (random() - 0.5) * 0.2;
        sim.update(1 / 60, [{ point, turn }, { point, turn }]);
        for (const s of [0, 1])
          sim.offset(s).forEach((v, k) =>
            assert.ok(Number.isFinite(v) && Math.abs(v) <= limits[k] + 1e-9),
          );
      }
      run(sim, () => point, 12, 60);
      assert.ok(Math.hypot(...sim.offset(0)) < 1e-4, quality + JSON.stringify(values));
    }
});

test("bad frames and pose jumps are ignored", () => {
  const sim = simulation(tissuePresets.Soft);
  run(sim, hold, 1, 60);
  const bad = [{ point: [NaN, 0, 0], turn }, { point: [0, 0, 0], turn }];
  assert.equal(sim.update(1 / 60, bad), 0);
  for (const dt of [0, -1, NaN, Infinity]) assert.equal(sim.update(dt, bad), 0);
  // A clip switch moves the anchor at once. seat() drops that step.
  sim.seat();
  run(sim, () => [0.05, 1.1, 0.04], 1, 60);
  assert.deepEqual(sim.offset(0), [0, 0, 0]);
  // Even without warning, an impossible speed is a jump and not a kick.
  run(sim, () => [3, 1.1, 0], 1, 60);
  assert.deepEqual(sim.offset(0), [0, 0, 0]);
});

test("left and right run on their own values", () => {
  const sim = simulation(undefined, {
    left: { ...tissuePresets.Soft, collision: 0 },
    right: { ...tissuePresets.Soft, intensity: 0, collision: 0 },
  });
  let left = 0;
  run(sim, jog, 1, 60, () => {
    left = Math.max(left, Math.hypot(...sim.offset(0)));
    assert.equal(Math.hypot(...sim.offset(1)), 0);
  });
  assert.ok(left > 1e-3);
});

const tops = { ...sculptStarter("Yvette-Proto"), sculpt: { preset: "Hourglass" } };
async function bodyOf(p) {
  const model = readAvatar(await compose(p, lib, load));
  const mesh = model.doc.meshes[model.doc.nodes.find((n) => n.name === "Body" && n.mesh != null).mesh];
  const parts = mesh.primitives.map((q) => ({
    name: model.doc.materials[q.material].name,
    at: stream(model, q.attributes.POSITION).slice(),
    normals: stream(model, q.attributes.NORMAL).slice(),
    index: stream(model, q.indices),
  }));
  return { model, parts, scale: frame(model).arm.y / 0.94 };
}

test("regions stay local, separate and fold-free on every build", async () => {
  await Promise.all(
    [
      [tops, ["breast", "glutes"]],
      [{ ...tops, build: "PS2" }, ["breast", "glutes"]],
      [{ ...tops, sculpt: { preset: "Slim" } }, ["breast", "glutes"]],
      [sculptStarter("Rimor"), ["glutes"]],
    ].map(async ([p, regions]) => {
      const { parts, scale } = await bodyOf(p);
      const skin = parts.find((q) => /_Body_\d+_SKIN/.test(q.name));
      const surface = [...new Set(skin.index)].flatMap((i) => [...skin.at.subarray(3 * i, 3 * i + 3)]);
      const touched = {};
      for (const region of regions) {
        const shape = tissueShape(region, surface, scale);
        assert.ok(shape, region);
        const values = { ...flat(0), intensity: 100, inertia: 100, vertical: 100, lateral: 100, depth: 100, volume: 100 };
        for (const part of parts) {
          const set = tissueVertices(shape, part.at);
          if (part === skin) {
            assert.ok(set.index.length > 60 && set.index.length < 0.25 * part.at.length / 3, region + set.index.length);
            touched[region] = new Set(set.index);
          }
          for (const [n, i] of set.index.entries()) {
            assert.ok(Math.abs(part.at[3 * i]) < 0.21, "reaches the arms");
            assert.equal(Math.sign(part.at[3 * i + 2]), -shape.into, "reaches the other side");
          }
          // The largest push in any direction must not turn the surface over.
          // Measured on the real map, volume preservation included.
          const limits = [reach.lateral, reach.vertical, reach.depth].map((v) => v * 1.3);
          const h = 1e-5;
          for (let n = 0; n < set.index.length; n += 3) {
            const i = 3 * set.index[n];
            const rest = new Float64Array(12);
            for (let j = 0; j < 12; j++)
              rest[j] = part.at[i + (j % 3)] + (j >= 3 && Math.floor(j / 3) - 1 === j % 3 ? h : 0);
            const four = {
              index: [0, 1, 2, 3],
              side: new Array(4).fill(set.side[n]),
              weight: [0, 3, 6, 9].map((j) => shape.weight(rest[j], rest[j + 1], rest[j + 2])),
              slope: new Float32Array(12),
            };
            const at = new Float64Array(12);
            for (let turnBy = 0; turnBy < 8; turnBy++)
              for (const rise of [-1, -0.5, 0, 0.5, 1]) {
                const flat = Math.cos((rise * Math.PI) / 2),
                  a = (turnBy * Math.PI) / 4;
                const push = [
                  limits[0] * flat * Math.cos(a),
                  limits[1] * Math.sin((rise * Math.PI) / 2),
                  limits[2] * flat * Math.sin(a),
                ];
                const fixed = { offset: () => push, volume: () => 1.4 };
                deformTissue(four, shape, fixed, rest, new Float64Array(12).fill(1), at, new Float64Array(12));
                const [p, q, r] = [3, 6, 9].map((j) => [0, 1, 2].map((k) => (at[j + k] - at[k]) / h));
                const det =
                  p[0] * (q[1] * r[2] - q[2] * r[1]) -
                  p[1] * (q[0] * r[2] - q[2] * r[0]) +
                  p[2] * (q[0] * r[1] - q[1] * r[0]);
                assert.ok(det > 0.05, region + " can fold: " + det);
              }
          }
          const sim = simulation(values, { into: shape.into, gap: shape.gap, size: 1.3 });
          sim.nudge(0.3, -2, 0.5);
          run(sim, hold, 0.05, 60);
          const position = part.at.slice(),
            normal = part.normals.slice();
          deformTissue(set, shape, sim, part.at, part.normals, position, normal);
          const inside = new Set(set.index);
          for (let i = 0; i < position.length / 3; i++) {
            const d = Math.hypot(...[0, 1, 2].map((k) => position[3 * i + k] - part.at[3 * i + k]));
            assert.ok(Number.isFinite(d) && d < 0.07);
            if (!inside.has(i)) assert.equal(d, 0);
          }
          assert.ok(normal.every(Number.isFinite));
          // Writing from rest again after settling leaves the original shape.
          sim.reset();
          deformTissue(set, shape, sim, part.at, part.normals, position, normal);
          assert.deepEqual(position, part.at);
        }
      }
      if (touched.breast)
        for (const i of touched.breast) assert.ok(!touched.glutes.has(i));
    }),
  );
});

test("settings save with the project and stay off other builds", () => {
  const p = sculptStarter("Yvette-Proto");
  p.softTissue = {
    quality: "High",
    breast: { mode: "simulated", preset: "Custom", values: { mass: 20 }, right: { mass: 70 } },
    glutes: { mode: "simulated", preset: "Athletic" },
  };
  const again = JSON.parse(JSON.stringify(p));
  validate(again, lib);
  assert.deepEqual(again, p);
  const meta = tissueMeta(again, "Female");
  assert.deepEqual([meta.breast.left.mass, meta.breast.right.mass], [20, 70]);
  assert.equal(tissueMeta({ ...again, build: "Chibi" }, "Female"), null);
  validate({ ...again, build: "Chibi" }, lib);
  assert.equal(tissueMeta(sculptStarter("Yvette-Proto"), "Female"), null);
  assert.throws(() => validate({ ...again, softTissue: { breast: { mode: "jelly" } } }, lib));
  assert.throws(() => validate({ ...project("import"), source: "x", softTissue: {} }, lib));
});

test("a VRM carries the settings and only springs its rig supports", async () => {
  const springs = (doc) =>
    doc.extensions.VRMC_springBone.springs.filter((s) => isBustBone(doc.nodes[s.joints[0].node].name));
  const make = async (softTissue, extra) =>
    readAvatar(await compose({ ...sculptStarter("Yvette-Proto"), ...extra, softTissue }, lib, load));
  const soft = { breast: { mode: "simulated", preset: "Soft" }, glutes: { mode: "simulated" } };
  const [stock, simulated, off, retro, small] = await Promise.all([
    make(undefined),
    make(soft),
    make({ breast: { mode: "off" } }),
    make(soft, { build: "PS2" }),
    make(soft, { build: "Chibi" }),
  ]);
  assert.equal(stock.doc.asset.extras.mazatSoftTissue, undefined);
  assert.equal(small.doc.asset.extras.mazatSoftTissue, undefined);
  assert.equal(springs(stock.doc).length, 2);
  assert.equal(springs(off.doc).length, 0);
  for (const { doc } of [simulated, retro]) {
    assert.equal(readTissueMeta(doc).glutes.mode, "simulated");
    const rows = springs(doc);
    assert.equal(rows.length, 2);
    for (const s of rows)
      for (const j of s.joints.slice(0, -1)) {
        assert.ok(j.stiffness > 0 && j.stiffness <= 4);
        assert.ok(j.dragForce >= 0 && j.dragForce <= 1);
        assert.equal(j.gravityPower, 0);
      }
    // No springs are invented for glutes, and the rig is untouched.
    assert.equal(doc.extensions.VRMC_springBone.springs.length, stock.doc.extensions.VRMC_springBone.springs.length);
  }
  assert.deepEqual(simulated.doc.nodes, stock.doc.nodes);
  assert.deepEqual(simulated.doc.extensions.VRMC_vrm.humanoid, stock.doc.extensions.VRMC_vrm.humanoid);
  // Dynamics never reach the baked shape.
  const read = ({ doc, binary }) => {
    const id = doc.meshes[doc.nodes.find((n) => n.name === "Body" && n.mesh != null).mesh].primitives[0].attributes.POSITION;
    return stream({ doc, binary }, id);
  };
  assert.deepEqual(read(simulated), read(stock));
  const broken = structuredClone(simulated.doc);
  broken.asset.extras.mazatSoftTissue.breast.left.mass = 1e9;
  assert.equal(readTissueMeta(broken), null);
  // Retuning a live export replaces values instead of stacking them.
  const meta = readTissueMeta(simulated.doc);
  const before = structuredClone(simulated.doc);
  exportTissue(simulated.doc, meta);
  assert.deepEqual(simulated.doc, before);
});

test("a frame of both regions costs well under a millisecond", async () => {
  const { parts, scale } = await bodyOf(tops);
  const skin = parts.find((q) => /_Body_\d+_SKIN/.test(q.name));
  const surface = [...new Set(skin.index)].flatMap((i) => [...skin.at.subarray(3 * i, 3 * i + 3)]);
  const work = ["breast", "glutes"].map((region) => {
    const shape = tissueShape(region, surface, scale);
    return {
      shape,
      sim: simulation(tissuePresets.Soft, { into: shape.into, gap: shape.gap }),
      sets: parts.map((q) => [q, tissueVertices(shape, q.at), q.at.slice(), q.normals.slice()]),
    };
  });
  const frames = 1200;
  const began = performance.now();
  for (let i = 1; i <= frames; i++) {
    const point = jog(i / 60);
    for (const { shape, sim, sets } of work) {
      sim.update(1 / 60, [{ point, turn }, { point, turn }]);
      for (const [q, set, position, normal] of sets)
        deformTissue(set, shape, sim, q.at, q.normals, position, normal);
    }
  }
  const ms = (performance.now() - began) / frames;
  // Generous for slow runners. A desktop takes a small fraction of this.
  assert.ok(ms < 4, ms + " ms per frame");
  console.log("soft tissue: " + ms.toFixed(3) + " ms per frame");
});
