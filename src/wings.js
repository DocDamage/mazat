// Wings authored in Blender (art/wings) and stored in public/library/wings.
// Each style is one skinned mesh on its own 26-bone skeleton under the upper
// chest. The chosen rest pose is baked into the bind, so every engine sees the
// same shape before animation. Spring chains bend the outer finger joints, and
// the flight modes ship as glTF animations for engines and the editor preview.
import { Matrix4, Quaternion, Vector3 } from "three";
import { convertIndexedToRgb, decode, encode } from "fast-png";
import { enabled, wingDefaults, wingModes } from "./traits.js";
import { stream, syncBounds } from "./fit.js";

// Upper-chest height of the female starter the wings are authored around.
const reference = 1.1405;
// Each fitted rig wears its clothes about this far outside the skin.
const allowance = 0.018;
const springs = {
  feathered: { stiffness: 1.4, dragForce: 0.55, gravityPower: 0.04 },
  bat: { stiffness: 1.1, dragForce: 0.5, gravityPower: 0.05 },
  fairy: { stiffness: 2.4, dragForce: 0.7, gravityPower: 0.01 },
  dragon: { stiffness: 1.0, dragForce: 0.5, gravityPower: 0.06 },
};
// Character Lab's surface finishes: opacity, gloss and glow for each strip.
const finishes = {
  crystal: { gloss: 0.3 },
  silk: { gloss: 0.04 },
  steel: { gloss: 0.3 },
  satin: { gloss: 0.18 },
  shell: { gloss: 0.03 },
  light: { glow: 0.05 },
  mist: { opacity: 0.48 },
  glass: { opacity: 0.77, gloss: 0.12 },
  glow: { opacity: 0.26, glow: 0.12 },
};
// The bones that hang straight off the chest.
export const topJoint = /^Wing_[LR]_(Root|Mount)$/;
const json = (bytes) => JSON.parse(new TextDecoder().decode(bytes));
const hex = (h) => h.match(/[\da-f]{2}/gi).map((x) => parseInt(x, 16));

export function wingColors(p) {
  const base = wingDefaults[p.wings];
  return Object.fromEntries(
    Object.keys(base).map((k) => [k, p.wingColors?.[k] ?? base[k]]),
  );
}

// Mix the three chosen colors through the channel paint. Red, green and blue
// already include the painted shade, so recoloring keeps the artwork.
export function paintWings(png, colors) {
  const im = decode(png);
  const data = im.palette ? convertIndexedToRgb(im) : im.data;
  const channels = data.length / (im.width * im.height);
  const c = [colors.primary, colors.secondary, colors.tertiary].map(hex);
  const out = new Uint8Array(im.width * im.height * 4);
  for (let i = 0, j = 0; i < out.length; i += 4, j += channels) {
    const r = data[j] / 255,
      g = data[j + 1] / 255,
      b = data[j + 2] / 255;
    for (let k = 0; k < 3; k++)
      out[i + k] = Math.min(
        255,
        Math.round(r * c[0][k] + g * c[1][k] + b * c[2][k]),
      );
    out[i + 3] = channels === 4 ? data[j + 3] : 255;
  }
  return encode(
    { width: im.width, height: im.height, data: out, channels: 4 },
    { zlib: { level: 6 } },
  );
}

// Character Lab wings store their finished colors. Shift each pixel by how far
// its nearest picker colors moved, so the original paint survives untouched
// until a color changes.
export function tintWings(png, base, colors) {
  const keys = Object.keys(base);
  if (keys.every((k) => base[k].toLowerCase() === colors[k].toLowerCase()))
    return png;
  const im = decode(png);
  const from = keys.map((k) => hex(base[k])),
    to = keys.map((k) => hex(colors[k]));
  const light = (c) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
  const out = new Uint8Array(im.data);
  for (let i = 0; i < out.length; i += im.channels) {
    const px = im.data.subarray(i, i + 3);
    const w = from.map(
      (c) => 1 / (1 + c.reduce((s, v, k) => s + (v - px[k]) ** 2, 0)) ** 1.5,
    );
    const total = w[0] + w[1] + w[2];
    const mix = (set, k) =>
      (set[0][k] * w[0] + set[1][k] * w[1] + set[2][k] * w[2]) / total;
    const a = [0, 1, 2].map((k) => mix(from, k));
    const shade = Math.min(1.6, (light(px) + 8) / (light(a) + 8));
    for (let k = 0; k < 3; k++)
      out[i + k] = Math.max(
        0,
        Math.min(255, Math.round(px[k] + (mix(to, k) - a[k]) * shade)),
      );
  }
  return encode({ ...im, data: out }, { zlib: { level: 6 } });
}

// Each style names its own skeleton. Character Lab sets add a still clasp.
export const wingRig = (index, style) =>
  style.lab ? { ...index, ...index.lab } : index;

// One half and the clasp are stored. Mirror the half and return full streams.
function unpackLab(bytes, { n, half, count, span, parts }, bones) {
  const at = (Type, offset, length) =>
    new Type(bytes.buffer.slice(bytes.byteOffset + offset, bytes.byteOffset + offset + length * Type.BYTES_PER_ELEMENT));
  const p = at(Int16Array, 0, 3 * n),
    t = at(Uint16Array, 6 * n, 2 * n),
    nor = at(Int8Array, 10 * n, 3 * n),
    j = at(Uint8Array, 13 * n, 4 * n),
    w = at(Uint8Array, 17 * n, 4 * n),
    index = at(Uint16Array, 21 * n, count);
  const total = n + half,
    side = bones / 2;
  const src = new Float32Array(3 * total),
    srcNormal = new Float32Array(3 * total),
    uv = new Float32Array(2 * total),
    joints = new Uint16Array(4 * total),
    weights = new Float32Array(4 * total);
  for (let i = 0; i < total; i++) {
    const from = i < n ? i : i - n,
      flip = i < n ? 1 : -1;
    for (let k = 0; k < 3; k++) {
      src[3 * i + k] = (p[3 * from + k] / 32767) * span * (k ? 1 : flip);
      srcNormal[3 * i + k] = (nor[3 * from + k] / 127) * (k ? 1 : flip);
    }
    uv[2 * i] = t[2 * from] / 65535;
    uv[2 * i + 1] = t[2 * from + 1] / 65535;
    const right = flip < 0 || (from >= half && p[3 * from] < 0);
    for (let k = 0; k < 4; k++) {
      weights[4 * i + k] = w[4 * from + k] / 255;
      joints[4 * i + k] = j[4 * from + k] + (right ? side : 0);
    }
  }
  let offset = 0;
  const groups = parts.map(({ mode, counts }) => {
    const wing = index.subarray(offset, (offset += counts[0])),
      mount = index.subarray(offset, (offset += counts[1]));
    const all = new Uint16Array(2 * wing.length + mount.length);
    all.set(wing);
    for (let i = 0; i < wing.length; i += 3) {
      all[wing.length + i] = wing[i + 2] + n;
      all[wing.length + i + 1] = wing[i + 1] + n;
      all[wing.length + i + 2] = wing[i] + n;
    }
    all.set(mount, 2 * wing.length);
    return { mode, indices: all };
  });
  return { n: total, src, srcNormal, uv, joints, weights, groups };
}
function unpack(mesh, { n, count }) {
  const f = (at, size) =>
    new Float32Array(mesh.buffer, mesh.byteOffset + at, size);
  return {
    n,
    src: f(0, n * 3),
    srcNormal: f(n * 12, n * 3),
    uv: f(n * 24, n * 2).slice(),
    joints: new Uint16Array(mesh.buffer, mesh.byteOffset + n * 32, n * 4).slice(),
    weights: f(n * 40, n * 4).slice(),
    groups: [
      { indices: new Uint16Array(mesh.buffer, mesh.byteOffset + n * 56, count).slice() },
    ],
  };
}

function worlds(doc) {
  const world = [],
    parent = [];
  function walk(i, p) {
    const n = doc.nodes[i];
    const local = new Matrix4().compose(
      new Vector3(...(n.translation ?? [0, 0, 0])),
      new Quaternion(...(n.rotation ?? [0, 0, 0, 1])),
      new Vector3(...(n.scale ?? [1, 1, 1])),
    );
    parent[i] = p;
    world[i] = p == null ? local : local.premultiply(world[p]);
    for (const c of n.children ?? []) walk(c, i);
  }
  for (const i of doc.scenes[doc.scene ?? 0].nodes) walk(i, null);
  return { world, parent };
}

// The outermost skin behind the shoulder blades, in metres along +Z.
function backDepth(model, chest, scale) {
  const { doc } = model;
  const body = doc.nodes.find((n) => n.name === "Body" && n.mesh != null);
  if (!body) return null;
  const prims = doc.meshes[body.mesh].primitives;
  const skin = prims.filter((q) =>
    /_Body_\d+_SKIN/.test(doc.materials[q.material].name),
  );
  // Garments appended in this pass are not in the source buffer yet.
  const inside = (q) => {
    const a = doc.accessors[q.attributes.POSITION],
      v = doc.bufferViews[a.bufferView];
    return (v.byteOffset || 0) + v.byteLength <= model.binary.length;
  };
  let back = Infinity;
  for (const q of (skin.length ? skin : prims).filter(inside)) {
    // Primitives share one vertex stream, so visit only this one's triangles.
    const pos = stream(model, q.attributes.POSITION);
    for (const j of stream(model, q.indices)) {
      const i = 3 * j,
        x = Math.abs(pos[i]),
        dy = pos[i + 1] - chest.y;
      if (x < 0.015 * scale || x > 0.07 * scale) continue;
      if (dy < 0.03 * scale || dy > 0.09 * scale) continue;
      back = Math.min(back, pos[i + 2]);
    }
  }
  return Number.isFinite(back) ? back : null;
}

export async function addWings({ model, accessor, textures, p, rig, load }) {
  if (!enabled(p.wings)) return;
  const { doc } = model;
  const get = (name) => load("wings/" + name);
  const library = json(await get("index.json"));
  const style = library.styles.find((s) => s.id === p.wings);
  if (!style) throw Error("Unknown wings");
  const index = wingRig(library, style);
  const [mesh, paint, motion] = await Promise.all([
    get(style.mesh.file),
    get(style.texture),
    get(style.modes.file),
  ]);
  const bones = doc.extensions.VRMC_vrm.humanoid.humanBones;
  const chestNode = (bones.upperChest ?? bones.chest).node;
  const { world } = worlds(doc);
  const chest = new Vector3().setFromMatrixPosition(world[chestNode]);
  const basis = new Quaternion()
    .setFromRotationMatrix(world[chestNode])
    .invert();
  const scale = Math.min(1.35, Math.max(0.75, chest.y / reference));
  // Seat both roots just outside the clothes behind the shoulder blades.
  const heads = style.heads.map((h) => new Vector3(...h));
  const back = backDepth(model, chest, scale);
  const anchor = heads[0].clone().multiplyScalar(scale).add(chest);
  const offset = new Vector3(
    0,
    0,
    back == null ? 0 : back - (allowance + (style.seat ?? 0)) * scale - anchor.z,
  );
  const placed = heads.map((h) =>
    h.clone().multiplyScalar(scale).add(chest).add(offset),
  );
  // Frame 0 of the chosen mode gives the rest pose of the animated bones.
  const frames = new Float32Array(
    motion.buffer,
    motion.byteOffset,
    motion.byteLength / 4,
  );
  const stride = index.animated.length * 4;
  const pose = p.wingPose === "folded" ? "folded" : "open";
  const rest = new Map(
    index.animated.map((name, k) => [
      name,
      new Quaternion().fromArray(frames, style.modes[pose].offset * stride + 4 * k),
    ]),
  );
  // Add the skeleton under the upper chest.
  const first = doc.nodes.length;
  const posed = [];
  for (const [b, name] of index.bones.entries()) {
    const up = index.parents[b];
    const q = rest.get(name)?.clone() ?? new Quaternion();
    let t;
    if (up < 0) {
      t = placed[b].clone().applyMatrix4(world[chestNode].clone().invert());
      q.premultiply(basis);
    } else t = placed[b].clone().sub(placed[up]);
    const node = { name, translation: t.toArray() };
    if (Math.abs(q.w) < 0.999999) node.rotation = q.toArray();
    doc.nodes.push(node);
    const parentWorld = up < 0 ? world[chestNode] : posed[up];
    posed[b] = new Matrix4()
      .compose(t, q, new Vector3(1, 1, 1))
      .premultiply(parentWorld);
    if (up < 0) (doc.nodes[chestNode].children ??= []).push(first + b);
    else (doc.nodes[first + up].children ??= []).push(first + b);
  }
  // Skin the authored mesh into the rest pose, then bind it there.
  const { n, src, srcNormal, uv, joints, weights, groups } = style.lab
    ? unpackLab(mesh, style.mesh, index.bones.length)
    : unpack(mesh, style.mesh);
  const deform = placed.map((h, b) =>
    posed[b].clone().multiply(new Matrix4().makeTranslation(-h.x, -h.y, -h.z)),
  );
  const pos = new Float32Array(n * 3),
    normal = new Float32Array(n * 3);
  const v = new Vector3(),
    out = new Vector3(),
    nv = new Vector3(),
    nout = new Vector3(),
    tmp = new Vector3();
  for (let i = 0; i < n; i++) {
    v.fromArray(src, 3 * i).multiplyScalar(scale).add(chest).add(offset);
    nv.fromArray(srcNormal, 3 * i);
    out.set(0, 0, 0);
    nout.set(0, 0, 0);
    for (let k = 0; k < 4; k++) {
      const w = weights[4 * i + k];
      if (!w) continue;
      const m = deform[joints[4 * i + k]];
      out.addScaledVector(tmp.copy(v).applyMatrix4(m), w);
      nout.addScaledVector(tmp.copy(nv).transformDirection(m), w);
    }
    out.toArray(pos, 3 * i);
    nout.normalize().toArray(normal, 3 * i);
  }
  const bind = new Float32Array(16 * posed.length);
  posed.forEach((m, b) => m.clone().invert().toArray(bind, 16 * b));
  const skin =
    doc.skins.push({
      name: "Wings",
      joints: index.bones.map((_, b) => first + b),
      inverseBindMatrices: accessor(bind, "MAT4"),
      skeleton: chestNode,
    }) - 1;
  const colors = wingColors(p);
  const image = style.lab
    ? tintWings(paint, wingDefaults[style.id], colors)
    : paintWings(paint, colors);
  // Character Lab's texels are packed edge to edge, so mipmaps would mix strips.
  const map = style.lab
    ? doc.textures.push({
        sampler:
          (doc.samplers ??= []).push({
            magFilter: 9729,
            minFilter: 9729,
            wrapS: 33071,
            wrapT: 33071,
          }) - 1,
        source: 0,
      }) - 1
    : 0;
  // All finishes share one vertex stream.
  const attributes = {
    POSITION: accessor(pos, "VEC3"),
    NORMAL: accessor(normal, "VEC3"),
    TEXCOORD_0: accessor(uv, "VEC2"),
    JOINTS_0: accessor(joints, "VEC4", 5123),
    WEIGHTS_0: accessor(weights, "VEC4"),
  };
  const primitives = groups.map(({ mode, indices }) => {
    const material =
      doc.materials.push(
        mode ? labMaterial(style, mode, map) : wingMaterial(style, colors),
      ) - 1;
    textures.set(material, image);
    return {
      material,
      indices: accessor(indices, "SCALAR", 5123),
      attributes: { ...attributes },
    };
  });
  const meshIndex =
    doc.meshes.push({
      name: "Wings",
      primitives,
    }) - 1;
  const wings =
    doc.nodes.push({
      name: "Wings",
      mesh: meshIndex,
      skin,
      extras: {
        mazatWings: {
          style: style.id,
          pose,
          basis: basis.toArray(),
          root: index.bones.filter((_, b) => index.parents[b] < 0),
        },
      },
    }) - 1;
  doc.scenes[doc.scene ?? 0].nodes.push(wings);
  addSprings(doc, index, first, style.id, scale);
  addClips(doc, accessor, index, style, frames, first, basis, pose);
}

function wingMaterial(style, colors) {
  const outline = hex(colors.tertiary).map((v) => (v / 255) * 0.18);
  return {
    name: "Mazat · " + style.label + " wings",
    extras: { mazatWings: style.id },
    doubleSided: true,
    alphaMode: style.transparent ? "BLEND" : "OPAQUE",
    pbrMetallicRoughness: {
      baseColorTexture: { index: 0 },
      baseColorFactor: [1, 1, 1, 1],
      metallicFactor: 0,
      roughnessFactor: 0.94,
    },
    extensions: {
      KHR_materials_unlit: {},
      VRMC_materials_mtoon: {
        specVersion: "1.0",
        transparentWithZWrite: !!style.transparent,
        renderQueueOffsetNumber: style.transparent ? 1 : 0,
        shadeMultiplyTexture: { index: 0 },
        shadeColorFactor: [0.72, 0.7, 0.78],
        shadingShiftFactor: -0.05,
        shadingToonyFactor: 0.95,
        giEqualizationFactor: 0.9,
        outlineWidthMode: style.transparent ? "none" : "worldCoordinates",
        outlineWidthFactor: style.transparent ? 0 : 0.0006,
        outlineColorFactor: outline,
        outlineLightingMixFactor: 0.2,
      },
    },
  };
}

// Smooth studio shading instead of Mazat's cel steps, without ink outlines.
function labMaterial(style, mode, map) {
  const { opacity = 1, gloss = 0, glow = 0 } = finishes[mode];
  const clear = opacity < 1;
  return {
    name: "Mazat · " + style.label + " wings · " + mode,
    extras: { mazatWings: style.id },
    doubleSided: true,
    alphaMode: clear ? "BLEND" : "OPAQUE",
    ...(glow
      ? { emissiveFactor: [glow, glow, glow], emissiveTexture: { index: map } }
      : {}),
    pbrMetallicRoughness: {
      baseColorTexture: { index: map },
      baseColorFactor: [1, 1, 1, opacity],
      metallicFactor: 0,
      roughnessFactor: 0.5,
    },
    extensions: {
      KHR_materials_unlit: {},
      VRMC_materials_mtoon: {
        specVersion: "1.0",
        transparentWithZWrite: false,
        renderQueueOffsetNumber: clear ? 1 : 0,
        shadeMultiplyTexture: { index: map },
        shadeColorFactor: [0.6, 0.62, 0.68],
        shadingShiftFactor: 0,
        shadingToonyFactor: 0,
        giEqualizationFactor: 0.2,
        parametricRimColorFactor: [gloss, gloss, gloss * 1.1],
        parametricRimFresnelPowerFactor: 2.5,
        parametricRimLiftFactor: 0,
        rimLightingMixFactor: 0.5,
        outlineWidthMode: "none",
        outlineWidthFactor: 0,
      },
    },
  };
}

function addSprings(doc, index, first, style, scale) {
  const node = (name) => first + index.bones.indexOf(name);
  doc.extensions.VRMC_springBone ??= { specVersion: "1.0", springs: [] };
  const spring = doc.extensions.VRMC_springBone;
  if (!doc.extensionsUsed?.includes("VRMC_springBone"))
    (doc.extensionsUsed ??= []).push("VRMC_springBone");
  spring.springs ??= [];
  // Keep folded tips outside the legs, arms and torso.
  const colliderGroups = (spring.colliderGroups ?? []).flatMap((g, i) =>
    /Spine|Chest|UpperArm|LowerArm|UpperLeg|Hips/.test(g.name ?? "") ? [i] : [],
  );
  const settings = springs[style];
  for (const chain of index.springs)
    spring.springs.push({
      name: chain[0].replace(/_Flex$/, "").replaceAll("_", " "),
      joints: chain.map((name, k) =>
        k < chain.length - 1
          ? {
              node: node(name),
              hitRadius: 0.018 * scale,
              ...settings,
              gravityDir: [0, -1, 0],
            }
          : { node: node(name) },
      ),
      ...(colliderGroups.length ? { colliderGroups } : {}),
    });
}

// Flight modes as glTF animations on the animated bones. Each root carries
// the upper chest's inverse rest rotation, like the bound rest pose. Some
// importers apply the first clip, so the rest pose's own mode leads.
function addClips(doc, accessor, index, style, frames, first, basis, pose) {
  const stride = index.animated.length * 4;
  const q = new Quaternion();
  doc.animations ??= [];
  for (const mode of [pose, ...index.modes.filter((m) => m !== pose)]) {
    const { offset, frames: count } = style.modes[mode];
    const times = Float32Array.from({ length: count }, (_, i) => i / index.fps);
    const input = accessor(times, "SCALAR");
    Object.assign(doc.accessors[input], { min: [0], max: [times.at(-1)] });
    const samplers = [],
      channels = [];
    for (const [k, name] of index.animated.entries()) {
      const b = index.bones.indexOf(name);
      const out = new Float32Array(count * 4);
      for (let i = 0; i < count; i++) {
        q.fromArray(frames, (offset + i) * stride + 4 * k);
        if (index.parents[b] < 0) q.premultiply(basis);
        q.toArray(out, 4 * i);
      }
      channels.push({
        sampler: samplers.push({ input, output: accessor(out, "VEC4") }) - 1,
        target: { node: first + b, path: "rotation" },
      });
    }
    doc.animations.push({ name: "Wings " + wingModes[mode], samplers, channels });
  }
}

// Sculpt moves the back. Carry each wing root with the warp at its anchor and
// rebind the moved skeleton and vertices, so the wings stay seated.
export function seatWings(model, warp) {
  const { doc } = model;
  const node = doc.nodes.find((n) => n.name === "Wings" && n.mesh != null);
  if (!node) return;
  const { world, parent } = worlds(doc);
  const skin = doc.skins[node.skin];
  const prim = doc.meshes[node.mesh].primitives[0];
  const pos = stream(model, prim.attributes.POSITION),
    joints = stream(model, prim.attributes.JOINTS_0);
  const a = doc.accessors[skin.inverseBindMatrices],
    view = doc.bufferViews[a.bufferView];
  const bind = new Float32Array(
    model.binary.buffer,
    model.binary.byteOffset + (view.byteOffset || 0) + (a.byteOffset || 0),
    16 * a.count,
  );
  const half = skin.joints.length / 2;
  const at = new Vector3(),
    moved = new Vector3();
  for (const [side, root] of [skin.joints[0], skin.joints[half]].entries()) {
    at.setFromMatrixPosition(world[root]);
    warp(at.x, at.y, at.z, undefined, moved);
    const delta = moved.sub(at);
    if (delta.lengthSq() < 1e-12) continue;
    const local = at
      .clone()
      .add(delta)
      .applyMatrix4(world[parent[root]].clone().invert());
    // A clasp bone shares its hinge's position.
    for (const j of skin.joints.slice(side * half, (side + 1) * half))
      if (parent[j] === parent[root]) doc.nodes[j].translation = local.toArray();
    const shift = new Matrix4().makeTranslation(-delta.x, -delta.y, -delta.z);
    for (let j = side * half; j < (side + 1) * half; j++)
      new Matrix4().fromArray(bind, 16 * j).multiply(shift).toArray(bind, 16 * j);
    for (let i = 0; i < pos.length / 3; i++) {
      if ((joints[4 * i] >= half) !== (side === 1)) continue;
      pos[3 * i] += delta.x;
      pos[3 * i + 1] += delta.y;
      pos[3 * i + 2] += delta.z;
    }
  }
  syncBounds(doc.accessors[prim.attributes.POSITION], pos);
}

// Sculpt restores these before every drag, like the body streams.
export function wingSource(model) {
  const { doc } = model;
  const node = doc.nodes.find((n) => n.name === "Wings" && n.mesh != null);
  if (!node) return null;
  const skin = doc.skins[node.skin];
  const id = doc.meshes[node.mesh].primitives[0].attributes.POSITION;
  const roots = skin.joints.filter((i) => topJoint.test(doc.nodes[i].name));
  return {
    id,
    positions: stream(model, id).slice(),
    roots: roots.map((i) => [i, [...doc.nodes[i].translation]]),
  };
}
export function restoreWings(model, source) {
  if (!source) return;
  stream(model, source.id).set(source.positions);
  for (const [i, t] of source.roots) model.doc.nodes[i].translation = [...t];
}
