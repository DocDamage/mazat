// Hand-held props for either hand. Each one hangs from a Weapon_R or Weapon_L
// socket bone under its hand, so it follows every animation, engine and body style without sliding.
// Shapes are lofted here in metres around the grip: +Y runs out past the thumb,
// +X points away from the forearm and +Z out of the back of the hand. The left
// hand mirrors them.
import { Matrix4, Quaternion, Vector3 } from "three";
import { encode } from "fast-png";
import { readAvatar, packAvatar } from "./avatar.js";
import { stream, syncBounds } from "./fit.js";
import { fingers, fitGrip, fitThumb, gripPose } from "./grips.js";
import { enabled, heldSlots, traits } from "./traits.js";

// Wrist to middle knuckle on the female starter the props are sized around.
const palm = 0.0608;
const V = (x, y, z) => new Vector3(x, y, z);

// Join rings of equal length with side walls and flat caps. A ring may wind
// either way, since the enclosed volume shows which side is out.
function loft(mesh, rings, color, smooth = false) {
  const n = rings[0].length;
  let volume = 0;
  const start = mesh.index.length;
  const face = (a, b, c) => b.clone().sub(a).cross(c.clone().sub(a)).normalize();
  function tri(points, normals) {
    const [a, b, c] = points;
    volume += a.dot(b.clone().cross(c));
    for (const [i, p] of points.entries()) {
      mesh.pos.push(...p.toArray());
      mesh.normal.push(...normals[i].toArray());
      mesh.uv.push((color + 0.5) / 8, 0.5);
      mesh.index.push(mesh.index.length);
    }
  }
  for (let r = 1; r < rings.length; r++) {
    const a = rings[r - 1],
      b = rings[r];
    const walls = a.map((p, i) => {
      const j = (i + 1) % n;
      // A pointed ring leaves only one triangle to measure.
      const up = face(p, b[i], b[j]);
      return up.lengthSq() ? up : face(p, b[j], a[j]);
    });
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const edge = (k) =>
        smooth ? walls[k].clone().add(walls[(k + n - 1) % n]).normalize() : walls[i];
      const [u, v] = [edge(i), edge(j)];
      if (b[i].distanceToSquared(b[j]) > 1e-12) tri([a[i], b[i], b[j]], [u, u, v]);
      if (a[i].distanceToSquared(a[j]) > 1e-12) tri([a[i], b[j], a[j]], [u, v, v]);
    }
  }
  for (const [ring, flip] of [[rings[0], false], [rings.at(-1), true]])
    for (let i = 1; i < n - 1; i++) {
      const points = flip ? [ring[0], ring[i + 1], ring[i]] : [ring[0], ring[i], ring[i + 1]];
      const normal = face(...points);
      if (normal.lengthSq()) tri(points, [normal, normal, normal]);
    }
  if (volume > 0) return;
  for (let i = start; i < mesh.index.length; i += 3)
    [mesh.index[i + 1], mesh.index[i + 2]] = [mesh.index[i + 2], mesh.index[i + 1]];
  for (let i = 3 * start; i < mesh.normal.length; i++) mesh.normal[i] *= -1;
}
const ring = (y, rx, rz = rx, n = 12, x = 0) =>
  Array.from({ length: n }, (_, i) => {
    const a = (2 * Math.PI * i) / n;
    return V(x + rx * Math.cos(a), y, rz * Math.sin(a));
  });
const round = (mesh, color, rows, n) =>
  loft(mesh, rows.map(([y, rx, rz]) => ring(y, rx, rz, n)), color, true);
const box = (mesh, color, [x0, x1], [y0, y1], z) =>
  loft(
    mesh,
    [y0, y1].map((y) => [V(x1, y, -z), V(x1, y, z), V(x0, y, z), V(x0, y, -z)]),
    color,
  );
// A bar running along +X, for barrels.
const bar = (mesh, color, [x0, x1], y, r, n = 10) =>
  loft(
    mesh,
    [x0, x1].map((x) => ring(0, r, r, n).map((p) => V(x, y - p.x, p.z))),
    color,
    true,
  );
const blade = (mesh, color, rows) =>
  loft(
    mesh,
    rows.map(([y, w, d]) => [V(w, y, 0), V(0, y, d), V(-w, y, 0), V(0, y, -d)]),
    color,
  );

// handle lists the circles fingers close around, as [out, up, radius] across the
// grip. A single circle is a round handle and bare points are a stock's corners.
const shapes = {
  sword: {
    grip: "hold",
    gripSurface: { min: -0.062, max: 0.056, radius: 0.0135 },
    handle: [[0, 0, 0.0134]],
    colors: ["#cfd8e6", "#c79a45", "#4a2d2a", "#9c2f3d"],
    build(m) {
      round(m, 2, [[-0.062, 0.0105], [-0.03, 0.0125], [0.02, 0.0125], [0.056, 0.011]]);
      for (const y of [-0.05, -0.02, 0.01, 0.04])
        round(m, 1, [[y - 0.0015, 0.0132], [y + 0.0015, 0.0132]]);
      round(m, 1, [[-0.092, 0.006], [-0.086, 0.015], [-0.076, 0.0185], [-0.066, 0.015], [-0.06, 0.009]]);
      // The cross guard thins and dips toward the blade at both ends.
      loft(
        m,
        [[-0.092, 0.007, 0.009], [-0.05, 0.006, 0.0075], [0, 0.009, 0.011], [0.05, 0.006, 0.0075], [0.092, 0.007, 0.009]]
          .map(([x, h, d]) => {
            const y = 0.064 + 1.6 * x * x;
            return [V(x, y - h, d), V(x, y - h, -d), V(x, y + h, -d), V(x, y + h, d)];
          }),
        1,
      );
      blade(m, 3, [[0.062, 0.012, 0.013], [0.082, 0.012, 0.013]]);
      blade(m, 0, [[0.068, 0.0235, 0.0058], [0.4, 0.0215, 0.005], [0.7, 0.018, 0.0042], [0.79, 0, 0]]);
    },
  },
  wand: {
    grip: "hold",
    gripSurface: { min: -0.055, max: 0.055, radius: 0.0113 },
    handle: [[0, 0, 0.0112]],
    colors: ["#f6efe4", "#e3b755", "#f58bb4", "#7fd0f2"],
    build(m) {
      round(m, 0, [[-0.07, 0.008], [-0.02, 0.011], [0.03, 0.011], [0.06, 0.009], [0.27, 0.0075]]);
      round(m, 1, [[-0.086, 0.004], [-0.08, 0.011], [-0.072, 0.012], [-0.066, 0.009]]);
      round(m, 2, [[0.056, 0.012], [0.07, 0.013], [0.074, 0.01]]);
      round(m, 1, [[0.262, 0.008], [0.272, 0.015], [0.282, 0.015], [0.29, 0.009]]);
      // A plump star faces out of the back of the hand.
      const star = (s, z) =>
        Array.from({ length: 10 }, (_, i) => {
          const a = (Math.PI * i) / 5,
            r = (i % 2 ? 0.026 : 0.055) * s;
          return V(r * Math.sin(a), 0.316 + r * Math.cos(a), z);
        });
      loft(m, [star(0, 0.019), star(1, 0.004), star(1, -0.004), star(0, -0.019)], 1);
      const gem = (s, z) =>
        ring(0, 0.013 * s, 0.013 * s, 8).map((p) => V(-p.x, 0.316 + p.z, z));
      for (const side of [1, -1]) {
        const rings = [gem(1, 0.008 * side), gem(0.75, 0.018 * side), gem(0, 0.0225 * side)];
        loft(m, rings, 3);
      }
    },
  },
  pistol: {
    grip: "trigger",
    handle: [[0.015, 0.011, 0], [0.015, -0.0085, 0], [-0.02, -0.0085, 0]],
    // The thumb rests along the side of the frame.
    thumb: [[-0.036, -0.0135, 0], [0.1, -0.0135, 0]],
    colors: ["#3d4350", "#6f7889", "#2a2422", "#c8ced8"],
    build(m) {
      // The stock leans back toward the palm as it drops.
      loft(
        m,
        [[-0.068, -0.026, 0.012], [-0.062, -0.028, 0.014], [0.03, -0.017, 0.015]].map(
          ([y, x0, x1]) => [V(x1, y, -0.0085), V(x1, y, 0.011), V(x0, y, 0.011), V(x0, y, -0.0085)],
        ),
        2,
      );
      box(m, 1, [-0.03, 0.118], [0.028, 0.046], 0.0115);
      box(m, 0, [-0.036, 0.138], [0.044, 0.072], 0.0135);
      bar(m, 3, [0.13, 0.146], 0.058, 0.0075);
      box(m, 0, [-0.034, -0.026], [0.072, 0.078], 0.006);
      box(m, 0, [0.122, 0.13], [0.072, 0.079], 0.003);
      // Trigger and its guard.
      box(m, 3, [0.034, 0.039], [0.01, 0.03], 0.003);
      box(m, 1, [0.06, 0.065], [0.001, 0.03], 0.005);
      box(m, 1, [0.016, 0.065], [-0.003, 0.002], 0.005);
    },
  },
  // Strapped along the forearm with its point past the fist.
  shield: {
    grip: "hold",
    gripSurface: { min: -0.056, max: 0.056, radius: 0.0121 },
    handle: [[0, 0, 0.012]],
    colors: ["#c9d1de", "#2f5f9e", "#e0b54c", "#4a2d2a"],
    build(m) {
      const half = [[0.3, 0], [0.25, 0.055], [0.17, 0.112], [0.06, 0.162], [-0.08, 0.185], [-0.2, 0.185], [-0.215, 0.09]];
      const outline = [...half, [-0.222, 0], ...half.slice(1).reverse().map(([x, y]) => [x, -y])];
      // The face bows around the arm.
      const face = (s, z) =>
        outline.map(([x, y]) => {
          const v = y * s;
          return V(-0.03 + (x - 0.02) * s + 0.02, v, z - 1.3 * v * v);
        });
      loft(m, [face(0.97, 0.07), face(1, 0.073), face(1, 0.084), face(0.9, 0.09), face(0.88, 0.084)], 0);
      loft(m, [face(0.9, 0.076), face(0.9, 0.086), face(0.5, 0.098), face(0.12, 0.102)], 1);
      const emblem = (s, z) =>
        [[0.1, 0], [0.018, 0.018], [0, 0.075], [-0.018, 0.018], [-0.1, 0], [-0.018, -0.018], [0, -0.075], [0.018, -0.018]]
          .map(([x, y]) => V(-0.02 + x * s, y * s, z - 1.3 * y * y * s));
      loft(m, [emblem(1, 0.088), emblem(1, 0.104), emblem(0.1, 0.114)], 2);
      // A bar through the fist, bracketed to the back of the shield.
      round(m, 3, [[-0.056, 0.0105], [0, 0.012], [0.056, 0.0105]]);
      for (const y of [-0.056, 0.056])
        loft(
          m,
          [[-0.008, 0.008], [0.076, 0.008]].map(([z, r]) =>
            [[r, -r], [r, r], [-r, r], [-r, -r]].map(([x, d]) => V(x, y + d * 0.6, z)),
          ),
          0,
        );
    },
  },
};
export function weaponMesh(id) {
  const mesh = { pos: [], normal: [], uv: [], index: [] };
  shapes[id].build(mesh);
  return mesh;
}
export function weaponGripSurface(id) {
  return shapes[id]?.gripSurface;
}

function worlds(doc) {
  const world = [],
    parent = [];
  function walk(i, p) {
    const n = doc.nodes[i];
    const local = new Matrix4().compose(
      V(...(n.translation ?? [0, 0, 0])),
      new Quaternion(...(n.rotation ?? [0, 0, 0, 1])),
      V(...(n.scale ?? [1, 1, 1])),
    );
    parent[i] = p;
    world[i] = p == null ? local : local.premultiply(world[p]);
    for (const c of n.children ?? []) walk(c, i);
  }
  for (const i of doc.scenes[doc.scene ?? 0].nodes) walk(i, null);
  return { world, parent };
}

function paint(colors, gray) {
  const data = new Uint8Array(8 * 8 * 3);
  for (let i = 0; i < 64; i++) {
    let c = (colors[i % 8] ?? colors[0]).match(/\w\w/g).map((h) => parseInt(h, 16));
    if (gray) c = c.fill(Math.round(0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]));
    data.set(c, 3 * i);
  }
  return encode({ width: 8, height: 8, channels: 3, data });
}

const clipName = (side) => "Weapon Grip " + (side === "left" ? "Left" : "Right");
export const heldNodes = (doc) =>
  doc.nodes.filter((n) => n.extras?.mazatWeapon && n.mesh != null);

// Take the prop out of an exported VRM that was opened again.
function dropWeapon(bytes, side) {
  const { doc, binary } = readAvatar(bytes);
  const at = doc.nodes.findIndex(
    (n) => n.extras?.mazatWeapon?.hand === side && n.mesh != null,
  );
  if (at < 0) return bytes;
  // Emptied entries keep every other index in the file valid.
  const gone = new Set([at, ...doc.skins[doc.nodes[at].skin].joints]);
  for (const list of [...doc.scenes.map((s) => s.nodes), ...doc.nodes.map((n) => n.children)])
    for (let i = (list?.length ?? 0) - 1; i >= 0; i--)
      if (gone.has(list[i])) list.splice(i, 1);
  for (const n of doc.nodes) if (n.children && !n.children.length) delete n.children;
  const { mesh, skin } = doc.nodes[at];
  doc.meshes.splice(mesh, 1);
  doc.skins.splice(skin, 1);
  for (const n of doc.nodes) {
    if (n.mesh > mesh) n.mesh--;
    if (n.skin > skin) n.skin--;
  }
  for (const i of gone) doc.nodes[i] = { name: "Unused" };
  doc.animations = doc.animations?.filter((a) => a.name !== clipName(side));
  if (!doc.animations?.length) delete doc.animations;
  return packAvatar(doc, [binary], binary.length);
}

// How far the palm side of each finger bone's flesh hangs below the bone in the
// T-pose, in metres. Bones run near the back of the finger, so this is most of it.
const phalanges = ["Proximal", "Intermediate", "Distal"];
function fingerDepths(model, side, at, size) {
  const { doc } = model;
  const bones = doc.extensions.VRMC_vrm.humanoid.humanBones;
  const typical = [0.012, 0.0095, 0.0085].map((v) => v * size);
  const heights = fingers.flatMap((f) => phalanges.map((j) => at(side + f + j).y));
  const below = heights.map(() => []);
  const body = doc.nodes.find((n) => n.name === "Body" && n.mesh != null);
  if (body) {
    const joints = doc.skins[body.skin].joints;
    const slots = fingers.flatMap((f) =>
      phalanges.map((j) => joints.indexOf(bones[side + f + j].node)),
    );
    for (const { attributes: a, indices, material } of doc.meshes[body.mesh].primitives) {
      if (!/_Body_\d+_SKIN/.test(doc.materials[material].name)) continue;
      const pos = stream(model, a.POSITION),
        ids = stream(model, a.JOINTS_0),
        weights = stream(model, a.WEIGHTS_0);
      for (const i of new Set(stream(model, indices)))
        for (let k = 4 * i; k < 4 * i + 4; k++) {
          const b = weights[k] > 0.5 ? slots.indexOf(ids[k]) : -1;
          if (b >= 0) below[b].push(heights[b] - pos[3 * i + 1]);
        }
    }
  }
  return fingers.map((_, f) =>
    typical.map((usual, k) => {
      const depth = Math.max(0, ...below[3 * f + k]);
      // Reduced meshes can leave a joint with too few points to measure.
      return depth > 0.6 * usual ? depth : usual;
    }),
  );
}

// Add the prop to a finished VRM, so each build measures its own final hand.
export function addWeapons(bytes, p) {
  for (const [side, slot] of Object.entries(heldSlots)) {
    if (enabled(p[slot])) {
      if (p.base === "import") throw Error("Weapons require a fitted starter.");
      bytes = addWeapon(bytes, p, side, p[slot]);
    } else if (p.base === "import" && p[slot] === "none") bytes = dropWeapon(bytes, side);
  }
  return bytes;
}
function addWeapon(bytes, p, side, id) {
  const model = readAvatar(bytes),
    { doc, binary } = model;
  const shape = shapes[id],
    label = traits.weapon[id],
    left = side === "left",
    out = left ? 1 : -1;
  const chunks = [binary];
  let length = binary.length;
  function view(data) {
    const byteOffset = Math.ceil(length / 4) * 4;
    chunks.push(
      new Uint8Array(byteOffset - length),
      new Uint8Array(data.buffer, data.byteOffset, data.byteLength),
    );
    length = byteOffset + data.byteLength;
    return doc.bufferViews.push({ buffer: 0, byteOffset, byteLength: data.byteLength }) - 1;
  }
  const widths = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
  const accessor = (data, type, componentType = 5126, extra = {}) =>
    doc.accessors.push({
      bufferView: view(data),
      componentType,
      count: data.length / widths[type],
      type,
      ...extra,
    }) - 1;

  const bones = doc.extensions.VRMC_vrm.humanoid.humanBones;
  const { world, parent } = worlds(doc);
  const at = (key) => new Vector3().setFromMatrixPosition(world[bones[key].node]);
  const hand = at(side + "Hand"),
    knuckle = at(side + "MiddleProximal"),
    index = at(side + "IndexProximal"),
    little = at(side + "LittleProximal");
  const size = knuckle.distanceTo(hand) / palm;
  // The handle crosses the palm just short of the knuckles.
  const center = knuckle.clone();
  center.z = (index.z + little.z) / 2;
  center.x -= out * 0.012 * size;
  // Rest the handle against the flesh under the knuckles.
  const flesh = fingerDepths(model, side, at, size);
  const top = Math.max(...shape.handle.map(([, v, r]) => v + r));
  center.y -= Math.max(...flesh.map(([base]) => base)) + top * size;
  const socketWorld = new Matrix4()
    .makeBasis(V(out, 0, 0), V(0, 0, 1), V(0, -out, 0))
    .setPosition(center);
  // A mirrored basis is no rotation, so the left prop mirrors its shape instead.
  const placed = new Matrix4()
    .makeBasis(V(out, 0, 0), V(0, 0, 1), V(0, 1, 0))
    .setPosition(center);
  const handNode = bones[side + "Hand"].node;
  const local = world[handNode].clone().invert().multiply(socketWorld);
  const t = V(0, 0, 0),
    q = new Quaternion(),
    s = V(1, 1, 1);
  local.decompose(t, q, s);
  const socket =
    doc.nodes.push({ name: left ? "Weapon_L" : "Weapon_R", translation: t.toArray(), rotation: q.toArray() }) - 1;
  (doc.nodes[handNode].children ??= []).push(socket);

  const mesh = weaponMesh(id);
  const count = mesh.pos.length / 3;
  const pos = new Float32Array(mesh.pos),
    normal = new Float32Array(mesh.normal);
  const v = V(0, 0, 0);
  for (let i = 0; i < count; i++) {
    v.fromArray(pos, 3 * i).multiplyScalar(size).applyMatrix4(placed).toArray(pos, 3 * i);
    v.fromArray(normal, 3 * i).transformDirection(placed).toArray(normal, 3 * i);
  }
  if (left) mesh.index.reverse();
  const curl = fitGrip(
    shape.grip,
    fingers.map((f, i) => {
      const [a, b, c] = phalanges.map((j) => at(side + f + j));
      const last = b.distanceTo(c);
      return {
        knuckle: [(out * (a.x - center.x)) / size, (a.y - center.y) / size],
        lengths: [a.distanceTo(b), last, 0.8 * last].map((v) => v / size),
        depths: flesh[i].map((v) => v / size),
      };
    }),
    shape.handle,
  );
  const joints = ["Metacarpal", "Proximal", "Distal"].map((j) => at(side + "Thumb" + j));
  const thick = flesh[0][1] / size;
  const thumb = fitThumb(
    joints.map((v) => [
      (out * (v.x - center.x)) / size,
      (v.y - center.y) / size,
      (v.z - center.z) / size,
    ]),
    [thick, 0.95 * thick, 0.85 * thick],
    shape.thumb ?? shape.handle,
    (index.z - center.z) / size + 1.9 * thick,
  );
  const weights = Float32Array.from({ length: 4 * count }, (_, i) => Number(i % 4 === 0));
  const attributes = {
    POSITION: accessor(pos, "VEC3"),
    NORMAL: accessor(normal, "VEC3"),
    TEXCOORD_0: accessor(new Float32Array(mesh.uv), "VEC2"),
    JOINTS_0: accessor(new Uint16Array(4 * count), "VEC4", 5123),
    WEIGHTS_0: accessor(weights, "VEC4"),
  };
  syncBounds(doc.accessors[attributes.POSITION], pos);
  const retro = p.build === "PS2";
  // The PS2 shader multiplies by baked occlusion, which the prop does not need.
  if (retro)
    attributes.COLOR_0 = accessor(new Uint8Array(4 * count).fill(255), "VEC4", 5121, {
      normalized: true,
    });
  const bufferView = view(paint(shape.colors, ["Manga", "Noir", "Clay"].includes(p.shading?.preset)));
  const source = (doc.images ??= []).push({ mimeType: "image/png", bufferView }) - 1;
  const sampler =
    (doc.samplers ??= []).push({ magFilter: 9728, minFilter: 9728, wrapS: 33071, wrapT: 33071 }) - 1;
  const texture = (doc.textures ??= []).push({ sampler, source }) - 1;
  const material =
    doc.materials.push({
      name: "Mazat · " + label,
      extras: { mazatWeapon: id },
      doubleSided: true,
      alphaMode: "OPAQUE",
      pbrMetallicRoughness: {
        baseColorTexture: { index: texture },
        baseColorFactor: [1, 1, 1, 1],
        metallicFactor: 0,
        roughnessFactor: 0.6,
      },
      extensions: {
        KHR_materials_unlit: {},
        VRMC_materials_mtoon: {
          specVersion: "1.0",
          shadeMultiplyTexture: { index: texture },
          shadeColorFactor: retro ? [0.42, 0.32, 0.43] : [0.62, 0.62, 0.72],
          shadingShiftFactor: retro ? -0.21 : -0.05,
          shadingToonyFactor: retro ? 0.04 : 0.9,
          giEqualizationFactor: 0.9,
          outlineWidthMode: retro ? "none" : "worldCoordinates",
          outlineWidthFactor: retro ? 0 : 0.0006,
          outlineColorFactor: [0.03, 0.02, 0.03],
          outlineLightingMixFactor: 0.1,
        },
      },
    }) - 1;
  const skin =
    doc.skins.push({
      name: left ? "Weapon Left" : "Weapon Right",
      joints: [socket],
      inverseBindMatrices: accessor(
        new Float32Array(socketWorld.clone().invert().toArray()),
        "MAT4",
      ),
      skeleton: socket,
    }) - 1;
  const meshIndex =
    doc.meshes.push({
      name: left ? "Weapon Left" : "Weapon Right",
      primitives: [
        {
          material,
          attributes,
          indices: accessor(new Uint16Array(mesh.index), "SCALAR", 5123),
        },
      ],
    }) - 1;
  const node =
    doc.nodes.push({
      name: left ? "Weapon Left" : "Weapon Right",
      mesh: meshIndex,
      skin,
      extras: { mazatWeapon: { id, hand: side, grip: shape.grip, curl, thumb, socket: doc.nodes[socket].name } },
    }) - 1;
  doc.scenes[doc.scene ?? 0].nodes.push(node);

  // A finger-only clip closes the hand in engines. Wing clips stay first.
  const input = accessor(new Float32Array([0, 1]), "SCALAR", 5126, { min: [0], max: [1] });
  const samplers = [],
    channels = [];
  for (const [name, turn] of gripPose(shape.grip, side, curl, thumb)) {
    const target = bones[name]?.node;
    if (target == null) continue;
    const around = new Quaternion().setFromRotationMatrix(world[parent[target]]);
    const raw = around
      .clone()
      .invert()
      .multiply(turn)
      .multiply(around)
      .multiply(new Quaternion(...(doc.nodes[target].rotation ?? [0, 0, 0, 1])));
    const output = accessor(
      new Float32Array([...raw.toArray(), ...raw.toArray()]),
      "VEC4",
    );
    channels.push({
      sampler: samplers.push({ input, output }) - 1,
      target: { node: target, path: "rotation" },
    });
  }
  (doc.animations ??= []).push({ name: clipName(side), samplers, channels });
  return packAvatar(doc, chunks, length);
}

// Sculpt can move the arm. Carry the prop's vertices and bind with its socket.
export function seatWeapons(model) {
  for (const node of heldNodes(model.doc)) seatWeapon(model, node);
}
function seatWeapon(model, node) {
  const { doc } = model;
  const skin = doc.skins[node.skin];
  const bind = stream4(model, skin.inverseBindMatrices);
  const now = worlds(doc).world[skin.joints[0]];
  const delta = new Vector3()
    .setFromMatrixPosition(now)
    .sub(new Vector3().setFromMatrixPosition(new Matrix4().fromArray(bind).invert()));
  if (delta.lengthSq() < 1e-14) return;
  const id = doc.meshes[node.mesh].primitives[0].attributes.POSITION;
  const pos = stream(model, id);
  for (let i = 0; i < pos.length; i++) pos[i] += delta.getComponent(i % 3);
  syncBounds(doc.accessors[id], pos);
  now.clone().invert().toArray(bind);
}
function stream4(model, index) {
  const v = model.doc.bufferViews[model.doc.accessors[index].bufferView];
  return new Float32Array(model.binary.buffer, model.binary.byteOffset + v.byteOffset, 16);
}
