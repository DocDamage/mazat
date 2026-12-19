// Reads the skin of a fitted starter rig as plain arrays, in the rig's own
// bind space. Astrid and Rimor share the skin's triangles and UVs, so a
// garment built on one maps vertex for vertex onto the other.
import { readFile } from "node:fs/promises";
import { loadRig } from "../../src/rig.js";
import { stream } from "../../src/fit.js";

export const root = new URL("../../", import.meta.url);
export const load = async (name) =>
  new Uint8Array(await readFile(new URL("public/library/" + name, root)));
export const units = { Astrid: 1, Rimor: 1.17 };

export async function readBody(rig) {
  const lib = JSON.parse(new TextDecoder().decode(await load("index.json")));
  const model = await loadRig(lib, load, rig);
  const { doc } = model;
  const node = doc.nodes.find((n) => n.name === "Body" && n.mesh != null);
  const skin = doc.meshes[node.mesh].primitives.find((q) =>
    /_Body_\d+_SKIN/.test(doc.materials[q.material].name),
  );
  const names = doc.skins[node.skin].joints.map((j) => doc.nodes[j].name);
  const tri = stream(model, skin.indices);
  const used = [...new Set(tri)].sort((a, b) => a - b);
  const local = new Map(used.map((v, i) => [v, i]));
  const all = {
    pos: stream(model, skin.attributes.POSITION),
    normal: stream(model, skin.attributes.NORMAL),
    uv: stream(model, skin.attributes.TEXCOORD_0),
    joints: stream(model, skin.attributes.JOINTS_0),
    weights: stream(model, skin.attributes.WEIGHTS_0),
  };
  const n = used.length;
  const body = {
    rig,
    names,
    pos: new Float64Array(3 * n),
    normal: new Float64Array(3 * n),
    uv: new Float64Array(2 * n),
    // Influences by joint name, so the rigs' different joint lists line up.
    skin: [],
    index: Uint32Array.from(tri, (v) => local.get(v)),
  };
  used.forEach((v, i) => {
    for (let k = 0; k < 3; k++) {
      body.pos[3 * i + k] = all.pos[3 * v + k];
      body.normal[3 * i + k] = all.normal[3 * v + k];
    }
    body.uv[2 * i] = all.uv[2 * v];
    body.uv[2 * i + 1] = all.uv[2 * v + 1];
    const influence = new Map();
    for (let k = 0; k < 4; k++) {
      const w = all.weights[4 * v + k];
      if (w > 0) {
        const name = names[all.joints[4 * v + k]];
        influence.set(name, (influence.get(name) ?? 0) + w);
      }
    }
    body.skin.push(influence);
  });
  return body;
}

export async function readBodies() {
  const [a, r] = await Promise.all([readBody("Astrid"), readBody("Rimor")]);
  if (a.index.length !== r.index.length || a.index.some((v, i) => v !== r.index[i]))
    throw Error("The fitted rigs no longer share their skin triangles.");
  if (a.uv.some((v, i) => Math.abs(v - r.uv[i]) > 1e-6))
    throw Error("The fitted rigs no longer share their skin UVs.");
  return { Astrid: a, Rimor: r };
}
