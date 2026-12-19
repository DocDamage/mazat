import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readAvatar, readGlb } from "../src/avatar.js";
import { sculptStarter } from "../src/catalog.js";
import { compose } from "../src/compose.js";
import { glbProfile } from "../src/exporting/profiles.js";
import { geometryMetrics, modelMetrics, overBudget } from "../src/optimization/metrics.js";
import { fitDistance, orbitPositions } from "../src/render/camera-poses.js";
import { fromTemplate } from "../src/templates.js";
import { validateGLB } from "./validate.mjs";

const load = async (f) => new Uint8Array(readFileSync("public/library/" + f));
const lib = JSON.parse(readFileSync("public/library/index.json", "utf8"));
const cases = {
  Anime: {
    ...sculptStarter("Rimor"),
    wings: "bat",
    weapon: "sword",
    offhand: "shield",
    sculpt: { preset: "Athletic", values: { legLength: 60, armLength: -50 } },
  },
  PS2: { ...fromTemplate("mika"), build: "PS2" },
  Chibi: { ...fromTemplate("mika"), build: "Chibi" },
};

for (const [style, recipe] of Object.entries(cases))
  test(style + " exports pass the glTF validator as VRM and GLB", async () => {
    const vrm = await compose(recipe, lib, load);
    const glb = glbProfile(vrm);
    for (const [kind, bytes] of Object.entries({ vrm, glb })) {
      const { errors, messages } = await validateGLB(bytes);
      assert.equal(errors, 0, kind + " " + JSON.stringify(messages.filter((m) => !m.severity).slice(0, 5)));
    }
    const a = readAvatar(vrm),
      b = readGlb(glb);
    // Read before comparing, so the GLB step cannot have changed its input.
    assert.ok(a.doc.extensions.VRMC_vrm);
    assert.doesNotMatch(JSON.stringify(b.doc), /"VRMC_/);
    assert.deepEqual(b.doc.skins, a.doc.skins);
    assert.deepEqual(b.doc.animations, a.doc.animations);
    assert.deepEqual(Buffer.from(b.binary), Buffer.from(a.binary));
    const meta = a.doc.extensions.VRMC_vrm.meta;
    assert.equal(b.doc.asset.extras.vrmLicense.licenseUrl, meta.licenseUrl);
    const { head } = a.doc.extensions.VRMC_vrm.humanoid.humanBones;
    assert.equal(b.doc.asset.extras.humanoid.head, a.doc.nodes[head.node].name);
  });

test("metrics count real geometry", async () => {
  const doc = {
    accessors: [{ count: 10 }, { count: 12 }],
    meshes: [
      {
        primitives: [
          { attributes: { POSITION: 0 }, indices: 1 },
          { attributes: { POSITION: 0 } },
          { attributes: { POSITION: 0 }, mode: 5 },
          { attributes: { POSITION: 0 }, mode: 1 },
        ],
      },
    ],
  };
  assert.deepEqual(geometryMetrics(doc), { triangles: 15, vertices: 10, primitives: 4, materials: 0 });
  const full = modelMetrics(readAvatar(await compose(structuredClone(cases.Anime), lib, load)));
  const small = modelMetrics(readAvatar(await compose(structuredClone(cases.Chibi), lib, load)));
  assert.ok(small.triangles < full.triangles);
  assert.ok(full.drawCalls > full.primitives, "outlines draw again");
  assert.ok(full.bones > 50 && full.textureBytes > 2 ** 20 && !full.unmeasured);
  assert.deepEqual(overBudget({ triangles: 30000, drawCalls: 5 }, "Mobile"), ["triangles"]);
});

test("turnaround cameras start in front and keep their distance", () => {
  const places = orbitPositions([0, 1, 0], 3, 4);
  const near = (a, b) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-9));
  near(places[0], [0, 1, 3]);
  near(places[1], [3, 1, 0]);
  near(places[2], [0, 1, -3]);
  assert.throws(() => orbitPositions([0, 1], 3, 4));
  assert.throws(() => orbitPositions([0, 1, 0], 0, 4));
  assert.ok(fitDistance([0.5, 1.7, 0.4], 27, 2 / 3) > fitDistance([0.5, 1.7, 0.4], 27, 1) - 1e-9);
});
