// Fantasy race traits: pointed ears, horns, tusks and tails. Ears, horns and
// tusks ride the head like the other ornaments. A tail hangs from its own bone
// chain under the hips and sways on spring bones.
// Shapes are drawn in metres on the female head and moved onto the male one
// the same way ornaments.js moves ears and earrings.
import * as T from "three";
import { encode } from "fast-png";
import { enabled } from "./traits.js";
import { stream } from "./fit.js";

const { sin, cos, PI, abs, pow, max, min } = Math,
  tau = 2 * PI;
const V = (...a) => new T.Vector3(...a);
const rgb = (h) => h.slice(1).match(/../g).map((x) => parseInt(x, 16));
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * max(0, min(k, 1)));
const smooth = (a, b, x) => {
  const t = max(0, min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export const skinEars = new Set(["elf", "orc"]);
export const hornDefaults = {
  ram: { primary: "#d8c7a2", secondary: "#6a5843" },
  demon: { primary: "#5c1f26", secondary: "#1d1316" },
  dragon: { primary: "#d9c59b", secondary: "#86694a" },
  oni: { primary: "#ece3cf", secondary: "#a23b3b" },
};
export const tailDefaults = {
  devil: { primary: "#c0403a", secondary: "#1d1316" },
  dragon: { primary: "#a8322f", secondary: "#e3c28f" },
  wolf: { primary: "#8b8d94", secondary: "#e8e6e1" },
};
// Beast heads: primary is the nose (wolf) or spikes (dragon), secondary the
// lower jaw and cheeks. The upper muzzle always takes the skin tone.
export const beastDefaults = {
  wolf: { primary: "#25222a", secondary: "#e8e6e1" },
  dragon: { primary: "#d9c59b", secondary: "#e3c28f" },
};
const defaults = { hornColors: hornDefaults, tailColors: tailDefaults, beastColors: beastDefaults };
export const raceColors = (p, key, style) => ({ ...defaults[key][style], ...p[key] });

export function toonMaterial(doc, textures, name, shade, outline, paint, size = 64) {
  const m = {
    name: "Mazat · " + name,
    extras: { ornament: true },
    doubleSided: true,
    alphaMode: "OPAQUE",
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
        shadeMultiplyTexture: { index: 0 },
        shadeColorFactor: shade,
        shadingShiftFactor: -0.08,
        shadingToonyFactor: 0.96,
        giEqualizationFactor: 0.9,
        outlineWidthMode: "worldCoordinates",
        outlineWidthFactor: outline,
        outlineColorFactor: [0.045, 0.012, 0.005],
        outlineLightingMixFactor: 0.1,
      },
    },
  };
  const k = doc.materials.push(m) - 1;
  const data = new Uint8Array(size * size * 3);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++)
      data.set(
        paint((i + 0.5) / size, (j + 0.5) / size).map((v) => Math.round(max(0, min(255, v)))),
        (j * size + i) * 3,
      );
  textures.set(k, encode({ data, width: size, height: size, channels: 3 }));
  return k;
}

// Grow one primitive at a time from parametric patches.
export function builder(accessor) {
  let P = [],
    U = [],
    I = [],
    J = [],
    W = [];
  const acc = (a, n, type) => accessor(a, n === 1 ? "SCALAR" : "VEC" + n, type);
  return {
    // fn returns [position, u, v, joints?, weights?] for a grid point.
    surface(n, m, fn, flip = false, wrap = false) {
      const row = wrap ? n : n + 1;
      for (let j = 0; j <= m; j++)
        for (let i = 0; i < row; i++) {
          const [v, x, y, joints = [0, 0, 0, 0], weights = [1, 0, 0, 0]] = fn(
            i / n,
            j / m,
          );
          P.push(v.x, v.y, v.z);
          U.push(x, y);
          J.push(...joints);
          W.push(...weights);
          if (j > 0 && (wrap || i < n)) {
            const a = P.length / 3 - 1 - row,
              b = wrap && i === n - 1 ? a + 1 - n : a + 1,
              c = a + row,
              d = b + row;
            I.push(...(flip ? [a, c, b, c, d, b] : [a, b, c, c, b, d]));
          }
        }
    },
    get empty() {
      return !I.length;
    },
    flush(material, joint) {
      const count = P.length / 3;
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.Float32BufferAttribute(P, 3));
      g.setIndex(I);
      g.computeVertexNormals();
      const joints = new Uint16Array(count * 4),
        weights = new Float32Array(count * 4);
      for (let i = 0; i < count * 4; i++) {
        joints[i] = joint == null ? J[i] : i % 4 ? 0 : joint;
        weights[i] = joint == null ? W[i] : i % 4 ? 0 : 1;
      }
      const primitive = {
        material,
        indices: acc(new Uint16Array(I), 1, 5123),
        attributes: {
          POSITION: acc(g.attributes.position.array, 3, 5126),
          NORMAL: acc(g.attributes.normal.array, 3, 5126),
          TEXCOORD_0: acc(new Float32Array(U), 2, 5126),
          JOINTS_0: acc(joints, 4, 5123),
          WEIGHTS_0: acc(weights, 4, 5126),
        },
      };
      P = [];
      U = [];
      I = [];
      J = [];
      W = [];
      return primitive;
    },
  };
}

// The face texture's own skin at one point, so pointed ears and skin tails
// take the chosen tone, fantasy tones included, with no colour of their own.
function skinSpot(model, near) {
  const { doc } = model;
  let best = null,
    material = null,
    d = Infinity;
  for (const node of doc.nodes.filter((n) => n.mesh != null))
    for (const q of doc.meshes[node.mesh].primitives) {
      if (!/_Face_\d+_SKIN/.test(doc.materials[q.material]?.name ?? "")) continue;
      const a = doc.accessors[q.attributes.POSITION],
        view = doc.bufferViews[a.bufferView];
      if ((view.byteOffset || 0) + view.byteLength > model.binary.length) continue;
      const pos = stream(model, q.attributes.POSITION),
        uv = stream(model, q.attributes.TEXCOORD_0);
      for (const i of stream(model, q.indices)) {
        const e =
          (pos[3 * i] - near.x) ** 2 +
          (pos[3 * i + 1] - near.y) ** 2 +
          (pos[3 * i + 2] - near.z) ** 2;
        if (e < d) {
          d = e;
          best = [uv[2 * i], uv[2 * i + 1]];
          material = q.material;
        }
      }
    }
  return best && { material, uv: best };
}

function worlds(doc) {
  const world = [];
  function walk(i, p) {
    const n = doc.nodes[i];
    const local = new T.Matrix4().compose(
      V(...(n.translation ?? [0, 0, 0])),
      new T.Quaternion(...(n.rotation ?? [0, 0, 0, 1])),
      V(...(n.scale ?? [1, 1, 1])),
    );
    world[i] = p == null ? local : local.premultiply(world[p]);
    for (const c of n.children ?? []) walk(c, i);
  }
  for (const i of doc.scenes[doc.scene ?? 0].nodes) walk(i, null);
  return world;
}

// Head traits share the Hair node's skin, bound to the head bone.
export function raceHead({ model, wig, accessor, textures, p, rig }) {
  const { doc } = model;
  const male = rig === "Rimor" || rig === "Tio",
    scale = male ? 1.14 : 1;
  const place = (v) => {
    v.y = (male ? 1.527 : 1.311) + (v.y - 1.311) * scale;
    v.x *= scale;
    v.z *= scale;
    return v;
  };
  const hair = doc.nodes.find((n) => n.name === "Hair" && n.mesh != null);
  const head = doc.skins[hair.skin].joints.indexOf(
    doc.extensions.VRMC_vrm.humanoid.humanBones.head.node,
  );
  const b = builder(accessor);

  if (skinEars.has(p.ears)) {
    const spot = skinSpot(model, place(V(0, 1.462, 0.072)));
    if (spot) {
      const orc = p.ears === "orc";
      // Long enough to clear full hair at the sides, as pointed ears do.
      const length = orc ? 0.082 : 0.118,
        width = orc ? 0.028 : 0.024;
      for (const s of [-1, 1]) {
        const base = V(0.071 * s, 1.404, -0.028);
        const axis = (orc ? V(0.86 * s, 0.3, -0.4) : V(0.68 * s, 0.52, -0.5)).normalize();
        // The leaf's long edge runs up the ear, so its face looks outward.
        const out = V(s, 0, -0.08).normalize();
        const side = axis.clone().cross(out).normalize();
        const face = side.clone().cross(axis).normalize().multiplyScalar(s);
        for (const back of [false, true])
          b.surface(
            14,
            24,
            (u, t) => {
              const x = 2 * u - 1;
              const w =
                width * pow(1 - t, orc ? 0.8 : 1.05) * (0.78 + 0.32 * sin(PI * min(1, t * 1.6))) +
                0.0002;
              // Cupped front with a rolled rim, rounded back.
              const cup = back
                ? -0.32 * (1 - x * x)
                : 0.22 * pow(abs(x), 6) - 0.12 * (1 - x * x);
              const droop = orc ? -0.006 * t * t : 0.004 * sin(PI * t);
              const v = base
                .clone()
                .addScaledVector(axis, length * t)
                .addScaledVector(side, x * w + droop)
                .addScaledVector(face, w * cup)
                // Sink the root into the head behind the human ear.
                .addScaledVector(out, -0.012 * pow(1 - t, 3));
              return [place(v), spot.uv[0], spot.uv[1]];
            },
            back !== (s < 0),
          );
      }
      wig.push(b.flush(spot.material, head));
    }
  }

  if (enabled(p.horns)) {
    const colors = raceColors(p, "hornColors", p.horns);
    const [base, tip] = [rgb(colors.primary), rgb(colors.secondary)];
    const ridged = p.horns === "ram";
    const mat = toonMaterial(doc, textures, p.horns + " horns", [0.62, 0.55, 0.58], 0.0005, (u, v) => {
      let c = mix(base, tip, pow(v, 1.6));
      if (ridged && sin(v * 70) > 0.55) c = mix(c, [40, 28, 22], 0.35);
      return c;
    });
    const paths = {
      ram: [
        [0.044, 1.502, 0.008],
        [0.074, 1.516, -0.026],
        [0.104, 1.494, -0.058],
        [0.121, 1.448, -0.052],
        [0.118, 1.408, -0.012],
        [0.106, 1.404, 0.026],
        [0.099, 1.43, 0.04],
      ],
      demon: [
        [0.038, 1.498, 0.012],
        [0.066, 1.538, 0.002],
        [0.094, 1.578, -0.028],
        [0.102, 1.618, -0.066],
        [0.088, 1.642, -0.094],
      ],
      dragon: [
        [0.038, 1.5, 0.012],
        [0.058, 1.528, -0.036],
        [0.074, 1.544, -0.096],
        [0.084, 1.558, -0.156],
        [0.088, 1.578, -0.202],
      ],
      oni: [
        [0.034, 1.502, 0.03],
        [0.04, 1.538, 0.036],
        [0.047, 1.568, 0.03],
        [0.054, 1.59, 0.014],
      ],
    }[p.horns];
    const radius = { ram: 0.017, demon: 0.0125, dragon: 0.013, oni: 0.011 }[p.horns];
    for (const s of [-1, 1]) {
      const curve = new T.CatmullRomCurve3(paths.map(([x, y, z]) => V(x * s, y, z)));
      const frames = curve.computeFrenetFrames(48, false);
      b.surface(
        16,
        48,
        (u, t, i, j) => {
          const k = Math.round(t * 48);
          const r =
            radius * pow(1 - t, 0.82) * (ridged ? 1 + 0.07 * sin(t * 70) : 1) + 0.0007;
          const a = u * tau;
          const v = curve
            .getPointAt(t)
            .addScaledVector(frames.normals[k], r * cos(a))
            .addScaledVector(frames.binormals[k], r * sin(a));
          return [place(v), u, t];
        },
        s < 0,
        true,
      );
    }
    wig.push(b.flush(mat, head));
  }

  if (enabled(p.tusks)) {
    const mat = toonMaterial(doc, textures, "tusks", [0.7, 0.62, 0.55], 0.0003, (u, v) =>
      mix([250, 244, 226], [212, 190, 150], pow(1 - v, 2)),
    );
    const large = p.tusks === "large";
    for (const s of [-1, 1]) {
      const curve = new T.CatmullRomCurve3(
        (large
          ? [
              [0.013, 1.329, 0.057],
              [0.0155, 1.342, 0.065],
              [0.018, 1.35, 0.067],
              [0.019, 1.356, 0.065],
            ]
          : [
              [0.013, 1.331, 0.058],
              [0.015, 1.341, 0.065],
              [0.0165, 1.35, 0.066],
            ]
        ).map(([x, y, z]) => V(x * s, y, z)),
      );
      const frames = curve.computeFrenetFrames(20, false);
      const r0 = large ? 0.0038 : 0.003;
      b.surface(
        12,
        20,
        (u, t) => {
          const k = Math.round(t * 20);
          const r = r0 * pow(1 - t, 0.7) + 0.0003;
          const a = u * tau;
          const v = curve
            .getPointAt(t)
            .addScaledVector(frames.normals[k], r * cos(a))
            .addScaledVector(frames.binormals[k], r * sin(a));
          return [place(v), u, t];
        },
        s < 0,
        true,
      );
    }
    wig.push(b.flush(mat, head));
  }

  if (enabled(p.beast)) beastHead({ model, wig, textures, p, b, head, place });
}

// Superellipse point for a ring angle: n above 2 squares the section off.
const squircle = (a, n) => {
  const c = cos(a),
    s = sin(a);
  return [Math.sign(c) * pow(abs(c), 2 / n), Math.sign(s) * pow(abs(s), 2 / n)];
};
// Closes a tube smoothly at both ends of its length.
const ends = (s, s0, s1, back, front, blunt = 0.5) =>
  s < s0 + back
    ? pow(max(0, 1 - ((s0 + back - s) / back) ** 2), blunt)
    : s > s1 - front
      ? pow(max(0, 1 - ((s - s1 + front) / front) ** 2), blunt)
      : 1;

// Shapes in metres on the female face, which faces +Z. The muzzle starts
// inside the face between the eyes and leaves the anime eyes and brows
// uncovered, so the head keeps its expressions and blinks. The face skin
// takes the tone, which reads as the rest of the beast's head.
const beastShapes = {
  wolf: {
    length: 0.118,
    upper: (s) => ({ top: 1.398 - 0.038 * max(0, s), bot: 1.337 - 0.002 * s, wTop: 0.012 + 0.006 * s, wBot: 0.056 - 0.03 * s }),
    jaw: (s) => ({ top: 1.341 - 0.003 * s, bot: 1.313 + 0.013 * s, wTop: 0.045 - 0.024 * s, wBot: 0.03 - 0.015 * s }),
    square: 2.4,
    jawEnd: 0.86,
  },
  dragon: {
    length: 0.132,
    upper: (s) => ({ top: 1.401 - 0.028 * max(0, s), bot: 1.336, wTop: 0.013 + 0.005 * s, wBot: 0.055 - 0.03 * s }),
    jaw: (s) => ({ top: 1.34 - 0.002 * s, bot: 1.31 + 0.013 * s, wTop: 0.047 - 0.025 * s, wBot: 0.034 - 0.018 * s }),
    square: 3.2,
    jawEnd: 0.94,
  },
};

function beastHead({ model, wig, textures, p, b, head, place }) {
  const { doc } = model;
  const shape = beastShapes[p.beast];
  if (!shape) throw Error("Unknown beast head");
  const spot = skinSpot(model, place(V(0, 1.462, 0.072)));
  if (!spot) return;
  const wolf = p.beast === "wolf";
  const colors = raceColors(p, "beastColors", p.beast);
  const [accent, under] = [rgb(colors.primary), rgb(colors.secondary)];
  const z = (s) => 0.035 + shape.length * s;
  const skinUv = () => spot.uv;
  // A tube along +Z whose section is given per point along it.
  const tube = (s0, s1, section, uv = skinUv, inset = 1) =>
    b.surface(
      28,
      36,
      (u, t) => {
        const s = s0 + (s1 - s0) * t;
        const { top, bot, wTop, wBot, k } = section(s);
        const [cx, cy] = squircle(u * tau, shape.square);
        const w = (wBot + (wTop - wBot) * (cy + 1) / 2) * inset;
        const c = (top + bot) / 2,
          hh = ((top - bot) / 2) * inset;
        const v = V(cx * w * k, c + cy * hh * k, z(s));
        return [place(v), ...uv(u, t)];
      },
      false,
      true,
    );
  // A tapering cone, for fangs, teeth, spikes and fur tufts.
  const cone = (from, dir, length, radius, flat = 1) => {
    const d = dir.clone().normalize();
    const n = Math.abs(d.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0);
    const side = d.clone().cross(n).normalize(),
      up = side.clone().cross(d).normalize();
    b.surface(
      10,
      8,
      (u, t) => {
        const r = radius * pow(1 - t, 0.9) + 0.0002;
        const a = u * tau;
        const v = from
          .clone()
          .addScaledVector(d, length * t)
          .addScaledVector(side, r * cos(a))
          .addScaledVector(up, r * sin(a) * flat);
        return [place(v), u, t];
      },
      false,
      true,
    );
  };
  const blob = (centre, rx, ry, rz) =>
    b.surface(
      14,
      10,
      (u, t) => {
        const a = u * tau,
          e = PI * (t - 0.5);
        return [place(V(centre.x + rx * cos(e) * cos(a), centre.y + ry * sin(e), centre.z + rz * cos(e) * sin(a))), u, t];
      },
      true,
      true,
    );

  // Upper muzzle in the skin tone.
  const s0 = -0.14;
  tube(s0, 1, (s) => ({ ...shape.upper(s), k: ends(s, s0, 1, 0.14, wolf ? 0.2 : 0.16, wolf ? 0.45 : 0.32) }));
  wig.push(b.flush(spot.material, head));

  // Lower jaw and cheeks in the secondary colour. The jaw tucks up under the
  // muzzle, so the outline between them draws the mouth.
  const jaw = toonMaterial(
    doc,
    textures,
    p.beast + " jaw",
    [0.7, 0.64, 0.68],
    0.0005,
    (u, v) =>
      wolf
        ? mix(under, [30, 28, 34], 0.05 + 0.05 * sin(u * 41 + v * 17))
        : mix(under, [150, 92, 60], sin(v * 54) > 0.55 ? 0.22 : 0.04),
    64,
  );
  tube(s0, shape.jawEnd, (s) => ({ ...shape.jaw(s), k: ends(s, s0, shape.jawEnd, 0.12, 0.2, 0.4) }), (u, t) => [u, t]);
  if (wolf) {
    // A white ruff along each cheek, swept back towards the ears.
    for (const s of [-1, 1])
      for (let k = 0; k < 4; k++) {
        const t = k / 3;
        const root = V(s * (0.05 + 0.03 * t), 1.326 + 0.042 * t, 0.026 - 0.036 * t);
        cone(root, V(s * 0.8, -0.6 + 0.3 * t, -0.45), 0.024 - 0.004 * t, 0.015, 0.35);
      }
  } else {
    // Swept-back spikes along the jaw hinge.
    for (const s of [-1, 1])
      [
        [0.046, 1.318, 0.024, 0.022],
        [0.058, 1.334, 0.008, 0.027],
        [0.068, 1.352, -0.008, 0.023],
      ].forEach(([x, y, zz, len]) => cone(V(s * x, y, zz), V(s * 0.3, -0.06, -1), len, 0.0058));
  }
  wig.push(b.flush(jaw, head));

  // Teeth: two fangs for the wolf, a row along each side for the dragon.
  const ivory = toonMaterial(doc, textures, p.beast + " teeth", [0.78, 0.72, 0.66], 0.0002, (u, v) =>
    mix([252, 248, 236], [214, 196, 160], pow(1 - v, 2)),
  4);
  const teeth = wolf ? [[0.7, 0.014, 0.0028]] : [0.46, 0.58, 0.7, 0.82].map((s) => [s, 0.008, 0.0022]);
  for (const sgn of [-1, 1])
    for (const [s, len, r] of teeth) {
      const { bot, wBot } = shape.upper(s);
      cone(V(sgn * wBot * 0.82, bot + 0.002, z(s)), V(0, -1, 0.15), len, r);
    }
  wig.push(b.flush(ivory, head));

  // The nose (wolf) or nostrils, brow ridges and the spike colour (dragon).
  const dark = toonMaterial(doc, textures, p.beast + " nose", [0.6, 0.55, 0.6], 0.0004, (u, v) =>
    wolf ? mix(accent, [255, 255, 255], 0.12 * pow(max(0, sin(PI * v)), 6)) : accent,
  16);
  if (wolf) {
    const { top } = shape.upper(0.96);
    blob(V(0, top - 0.003, z(1) - 0.006), 0.0135, 0.0085, 0.011);
    wig.push(b.flush(dark, head));
  } else {
    const nostril = toonMaterial(doc, textures, "dragon nostrils", [0.6, 0.5, 0.5], 0, () => [40, 14, 18], 4);
    for (const s of [-1, 1]) blob(V(s * 0.0115, shape.upper(0.9).top - 0.001, z(0.9)), 0.004, 0.0025, 0.005);
    wig.push(b.flush(nostril, head));
    // Brow ridges above the anime brows and a short crest up the forehead.
    for (const s of [-1, 1]) {
      const curve = new T.CatmullRomCurve3(
        [
          [0.014, 1.449, 0.067],
          [0.036, 1.455, 0.063],
          [0.058, 1.45, 0.051],
          [0.075, 1.442, 0.03],
        ].map(([x, y, zz]) => V(x * s, y, zz)),
      );
      b.surface(
        10,
        16,
        (u, t) => {
          const point = curve.getPointAt(t),
            a = u * tau,
            r = 0.0055 * pow(sin(PI * min(1, 0.15 + t)), 0.6) + 0.0006;
          return [place(point.add(V(0, r * sin(a), r * cos(a)))), spot.uv[0], spot.uv[1]];
        },
        s < 0,
        true,
      );
    }
    wig.push(b.flush(spot.material, head));
    for (let k = 0; k < 4; k++) cone(V(0, 1.47 + 0.024 * k, 0.066 - 0.012 * k * k), V(0, 0.55, -0.8), 0.016 - 0.002 * k, 0.005, 0.5);
    wig.push(b.flush(dark, head));
  }
}

// Curves from the tail root, in metres on the female starter, facing -Z.
const tailShapes = {
  devil: {
    points: [
      [0, 0, 0],
      [0, -0.04, -0.07],
      [0.01, -0.17, -0.15],
      [0.05, -0.36, -0.2],
      [0.09, -0.54, -0.17],
      [0.11, -0.66, -0.11],
    ],
    radius: (t) => 0.0125 * (1 - 0.6 * t),
    spring: { stiffness: 1.8, gravityPower: 0.06, dragForce: 0.45 },
  },
  dragon: {
    points: [
      [0, 0, 0],
      [0, -0.06, -0.09],
      [0, -0.24, -0.21],
      [0, -0.47, -0.33],
      [0.03, -0.66, -0.5],
      [0.07, -0.72, -0.7],
    ],
    radius: (t) => 0.072 * pow(1 - t, 1.15) + 0.006,
    spring: { stiffness: 2.6, gravityPower: 0.08, dragForce: 0.6 },
  },
  wolf: {
    points: [
      [0, 0, 0],
      [0, -0.03, -0.07],
      [0, -0.14, -0.15],
      [0, -0.31, -0.2],
      [0, -0.47, -0.19],
    ],
    radius: (t) =>
      (0.022 + 0.05 * pow(sin(PI * min(1, t * 1.18)), 0.75)) * (t > 0.85 ? pow((1 - t) / 0.15, 0.6) : 1) +
      0.002,
    spring: { stiffness: 1.4, gravityPower: 0.1, dragForce: 0.5 },
  },
};
export const tailBones = 6;

// The back of the pelvis, in metres along +Z, from the source body only.
function seatDepth(model, hips) {
  const { doc } = model;
  const body = doc.nodes.find((n) => n.name === "Body" && n.mesh != null);
  let back = Infinity;
  for (const q of doc.meshes[body?.mesh]?.primitives ?? []) {
    if (!/_Body_\d+_SKIN/.test(doc.materials[q.material]?.name ?? "")) continue;
    const pos = stream(model, q.attributes.POSITION);
    for (const i of stream(model, q.indices)) {
      const x = abs(pos[3 * i]),
        dy = pos[3 * i + 1] - hips.y;
      if (x > 0.025 || dy < -0.09 || dy > -0.03) continue;
      back = min(back, pos[3 * i + 2]);
    }
  }
  return Number.isFinite(back) ? back : hips.z - 0.09;
}

export function addTail({ model, accessor, textures, p, color }) {
  if (!enabled(p.tail)) return;
  const shape = tailShapes[p.tail];
  if (!shape) throw Error("Unknown tail");
  const { doc } = model;
  const humanBones = doc.extensions.VRMC_vrm.humanoid.humanBones;
  const hipsNode = humanBones.hips.node;
  const world = worlds(doc);
  const hips = V().setFromMatrixPosition(world[hipsNode]);
  const scale = min(1.35, max(0.75, hips.y / 0.877));
  const root = V(0, hips.y - 0.058 * scale, seatDepth(model, hips) + 0.012);
  const curve = new T.CatmullRomCurve3(
    shape.points.map(([x, y, z]) => V(x, y, z).multiplyScalar(scale).add(root)),
  );
  // Bones run along the curve, parented in a chain under the hips.
  const first = doc.nodes.length;
  const at = [];
  for (let k = 0; k < tailBones; k++) {
    const point = curve.getPointAt(k / (tailBones - 1));
    at.push(point);
    const parent = k ? at[k - 1] : V().setFromMatrixPosition(world[hipsNode]);
    const local = k
      ? point.clone().sub(parent)
      : point.clone().applyMatrix4(world[hipsNode].clone().invert());
    doc.nodes.push({ name: "Tail_" + k, translation: local.toArray() });
    if (k) (doc.nodes[first + k - 1].children ??= []).push(first + k);
    else (doc.nodes[hipsNode].children ??= []).push(first);
  }
  const bind = new Float32Array(16 * tailBones);
  at.forEach((v, k) => new T.Matrix4().makeTranslation(-v.x, -v.y, -v.z).toArray(bind, 16 * k));
  const skin =
    doc.skins.push({
      name: "Tail",
      joints: at.map((_, k) => first + k),
      inverseBindMatrices: accessor(bind, "MAT4"),
      skeleton: hipsNode,
    }) - 1;
  const weigh = (t) => {
    const f = t * (tailBones - 1),
      j = min(tailBones - 2, Math.floor(f)),
      w = smooth(0, 1, f - j);
    return [
      [j, j + 1, 0, 0],
      [1 - w, w, 0, 0],
    ];
  };
  const b = builder(accessor);
  const steps = 64;
  const frames = curve.computeFrenetFrames(steps, false);
  // Turn every cross section the same way so the ridge stays on the back.
  const dorsal = V(0, 0.5, -1).normalize();
  const ring = (t) => {
    const tangent = curve.getTangentAt(t);
    const up = dorsal.clone().projectOnPlane(tangent).normalize();
    if (up.lengthSq() < 0.5) up.copy(frames.normals[Math.round(t * steps)]);
    return [up, tangent.clone().cross(up).normalize()];
  };
  const primitives = [];
  let material;
  if (p.tail === "wolf") {
    const colors = raceColors(p, "tailColors", "wolf");
    const fur = rgb(colors.primary),
      tip = rgb(colors.secondary);
    material = toonMaterial(
      doc,
      textures,
      "wolf tail",
      [0.66, 0.62, 0.66],
      0.0007,
      (u, v) => {
        const streak = 0.1 * sin(u * 37 + v * 9) + 0.06 * sin(u * 83);
        let c = mix(fur, [24, 22, 28], 0.12 + streak);
        if (v > 0.8 - 0.05 * sin(u * 29)) c = mix(tip, fur, 0.15 + streak);
        return c;
      },
      128,
    );
  } else {
    const spot = skinSpot(model, V(0, hips.y + 0.6 * scale, 0.07 * scale));
    material = spot?.material;
    if (material == null) return;
    var skinUv = spot.uv;
  }
  b.surface(
    18,
    steps,
    (u, t) => {
      const [up, side] = ring(t);
      const a = u * tau;
      let r = shape.radius(t);
      // Tufts break the wolf tail's outline.
      if (p.tail === "wolf") r *= 1 + 0.16 * pow(abs(sin(a * 4 + t * 23)), 3) * smooth(0.05, 0.3, t);
      const v = curve
        .getPointAt(t)
        .addScaledVector(up, r * cos(a))
        .addScaledVector(side, r * sin(a) * (p.tail === "dragon" ? 1.12 : 1));
      const [joints, weights] = weigh(t);
      return [v, skinUv ? skinUv[0] : u, skinUv ? skinUv[1] : t, joints, weights];
    },
    false,
    true,
  );
  primitives.push(b.flush(material));

  if (p.tail !== "wolf") {
    const colors = raceColors(p, "tailColors", p.tail);
    const dark = rgb(colors.secondary);
    const accent = toonMaterial(doc, textures, p.tail + " tail tip", [0.62, 0.55, 0.58], 0.0005, (u, v) =>
      mix(dark, [255, 240, 220], 0.12 * pow(v, 3)),
    );
    if (p.tail === "devil") {
      // A spade at the tip, flat across the tail's last section.
      const end = curve.getPointAt(1),
        [up, side] = ring(1),
        tangent = curve.getTangentAt(1);
      for (const back of [false, true])
        b.surface(
          16,
          16,
          (u, t) => {
            const x = 2 * u - 1;
            const w = 0.045 * scale * pow(sin(PI * min(1, t * 1.25)), 0.7) * pow(1 - t, 0.5);
            const v = end
              .clone()
              .addScaledVector(tangent, (0.07 * t - 0.012) * scale)
              .addScaledVector(side, x * w)
              .addScaledVector(up, (back ? -1 : 1) * 0.004 * scale * (1 - x * x) * (1 - t));
            const [joints, weights] = weigh(1);
            return [v, u, t, joints, weights];
          },
          back,
        );
    } else {
      // A row of plates down the dragon tail's spine.
      for (let k = 0; k < 9; k++) {
        const t0 = 0.08 + k * 0.1;
        const [up] = ring(t0),
          tangent = curve.getTangentAt(t0),
          base = curve.getPointAt(t0).addScaledVector(up, shape.radius(t0) * 0.9);
        const h = (0.034 - 0.0028 * k) * scale,
          len = (0.05 - 0.003 * k) * scale;
        for (const sgn of [-1, 1])
          b.surface(
            6,
            6,
            (u, t) => {
              const x = (u - 0.5) * len * (1 - t);
              const v = base
                .clone()
                .addScaledVector(tangent, x - 0.35 * h * t)
                .addScaledVector(up, h * t)
                .addScaledVector(tangent.clone().cross(up), sgn * 0.003 * scale * (1 - t));
              const [joints, weights] = weigh(t0);
              return [v, u, t, joints, weights];
            },
            sgn < 0,
          );
      }
    }
    primitives.push(b.flush(accent));
  }

  const mesh = doc.meshes.push({ name: "Tail", primitives }) - 1;
  const node =
    doc.nodes.push({
      name: "Tail",
      mesh,
      skin,
      extras: { mazatTail: { style: p.tail } },
    }) - 1;
  doc.scenes[doc.scene ?? 0].nodes.push(node);

  doc.extensions.VRMC_springBone ??= { specVersion: "1.0", springs: [] };
  const spring = doc.extensions.VRMC_springBone;
  if (!doc.extensionsUsed?.includes("VRMC_springBone"))
    (doc.extensionsUsed ??= []).push("VRMC_springBone");
  spring.springs ??= [];
  const colliderGroups = (spring.colliderGroups ?? []).flatMap((g, i) =>
    /UpperLeg|LowerLeg|Hips/.test(g.name ?? "") ? [i] : [],
  );
  spring.springs.push({
    name: "Tail",
    joints: at.map((_, k) =>
      k < tailBones - 1
        ? {
            node: first + k,
            hitRadius: shape.radius(k / (tailBones - 1)) * scale,
            ...shape.spring,
            gravityDir: [0, -1, 0],
          }
        : { node: first + k },
    ),
    ...(colliderGroups.length ? { colliderGroups } : {}),
  });
}
