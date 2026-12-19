import { sculptSettings, usesSculpt } from "./physiques.js";

// Secondary motion for soft tissue. This module holds the settings, their VRM
// export and the simulation. tissue-preview.js applies it to a loaded model.
export const tissueRegions = { breast: "Breast", glutes: "Glutes" };
export const tissueModes = {
  breast: { rig: "VRM springs", simulated: "Simulated", off: "Off" },
  glutes: { off: "Off", simulated: "Simulated" },
};
export const tissueLabels = {
  intensity: "Intensity",
  mass: "Mass",
  stiffness: "Stiffness",
  elasticity: "Elasticity",
  damping: "Damping",
  gravity: "Gravity influence",
  inertia: "Inertia",
  vertical: "Vertical limit",
  lateral: "Lateral limit",
  depth: "Forward and back limit",
  attachment: "Attachment strength",
  compression: "Compression resistance",
  recovery: "Recovery speed",
  volume: "Volume preservation",
  collision: "Collision response",
};
export const tissueKeys = Object.keys(tissueLabels);
const row = (...v) => Object.fromEntries(tissueKeys.map((k, i) => [k, v[i]]));
export const tissuePresets = {
  Firm: row(45, 40, 75, 60, 70, 25, 45, 25, 18, 18, 75, 75, 65, 70, 60),
  Average: row(60, 45, 50, 50, 55, 40, 55, 45, 30, 30, 55, 55, 45, 60, 60),
  Soft: row(80, 60, 28, 60, 38, 60, 70, 70, 50, 50, 35, 35, 25, 60, 60),
  Athletic: row(45, 35, 65, 60, 65, 30, 50, 30, 20, 20, 70, 65, 60, 70, 60),
  Supported: row(30, 45, 80, 40, 80, 15, 35, 18, 12, 12, 90, 80, 75, 70, 70),
};
// Edited values start from Average, like a new region.
export const customPreset = "Custom";
const presetValues = (name) =>
  tissuePresets[name === customPreset ? "Average" : name];
// Fixed steps per second. Frame rate never changes the step.
export const tissueQualities = { Low: 60, Medium: 120, High: 240 };
export const defaultQuality = "Medium";
export const regionsFor = (body) =>
  body === "Female" ? ["breast", "glutes"] : ["glutes"];
export const usesTissue = (p) => usesSculpt(p.build);

const plain = (v) => !!v && typeof v === "object" && !Array.isArray(v);
function checkValues(values, where) {
  if (values === undefined) return {};
  if (!plain(values)) throw Error("Invalid soft-tissue values.");
  for (const [key, v] of Object.entries(values))
    if (!tissueKeys.includes(key) || !Number.isFinite(v) || v < 0 || v > 100)
      throw Error("Invalid soft-tissue control: " + where + "." + key);
  return values;
}
// Resolve a saved project's settings to complete left and right values.
export function tissueSettings(body, saved) {
  if (saved !== undefined && !plain(saved))
    throw Error("Invalid soft-tissue settings.");
  const regions = regionsFor(body);
  for (const key of Object.keys(saved ?? {}))
    if (key !== "quality" && !regions.includes(key))
      throw Error("Invalid soft-tissue region: " + key);
  const quality = saved?.quality ?? defaultQuality;
  if (!Object.hasOwn(tissueQualities, quality))
    throw Error("Invalid soft-tissue quality.");
  const result = { quality };
  for (const region of regions) {
    const own = saved?.[region] ?? {};
    if (
      !plain(own) ||
      Object.keys(own).some(
        (k) => !["mode", "preset", "values", "left", "right"].includes(k),
      )
    )
      throw Error("Invalid soft-tissue settings.");
    const mode = own.mode ?? Object.keys(tissueModes[region])[0],
      preset = own.preset ?? "Average";
    if (typeof mode !== "string" || !Object.hasOwn(tissueModes[region], mode))
      throw Error("Invalid soft-tissue mode.");
    if (
      typeof preset !== "string" ||
      (preset !== customPreset && !Object.hasOwn(tissuePresets, preset))
    )
      throw Error("Choose a soft-tissue preset.");
    const shared = {
      ...presetValues(preset),
      ...checkValues(own.values, region),
    };
    result[region] = {
      mode,
      preset,
      values: shared,
      left: { ...shared, ...checkValues(own.left, region + ".left") },
      right: { ...shared, ...checkValues(own.right, region + ".right") },
    };
  }
  return result;
}

// What a preview needs, resolved for this body. Null leaves the rig as it was.
export function tissueMeta(p, body) {
  if (!p.softTissue || !usesTissue(p)) return null;
  const settings = tissueSettings(body, p.softTissue);
  const regions = regionsFor(body);
  if (regions.every((r) => settings[r].mode === Object.keys(tissueModes[r])[0]))
    return null;
  const { values } = sculptSettings(body, p.sculpt);
  // Larger volumes travel further, within the same shape limits.
  const size = (v = 0) => 1 + 0.3 * Math.max(-1, Math.min(1, v / 100));
  return {
    version: 1,
    quality: settings.quality,
    ...Object.fromEntries(
      regions.map((r) => {
        const { mode, left, right } = settings[r];
        return [
          r,
          { mode, size: size(values[r === "breast" ? "bust" : "seat"]), left, right },
        ];
      }),
    ),
  };
}
// An opened VRM can carry anything here, so accept only complete, sane values.
export function readTissueMeta(doc) {
  const meta = doc.asset?.extras?.mazatSoftTissue;
  if (!plain(meta) || meta.version !== 1) return null;
  const result = {
    version: 1,
    quality: Object.hasOwn(tissueQualities, meta.quality)
      ? meta.quality
      : defaultQuality,
  };
  try {
    for (const region of Object.keys(tissueRegions)) {
      const own = meta[region];
      if (own === undefined) continue;
      if (!plain(own) || !Object.hasOwn(tissueModes[region], own.mode)) return null;
      for (const side of ["left", "right"])
        if (
          Object.keys(checkValues(own[side], region)).length !== tissueKeys.length
        )
          return null;
      if (!(own.size >= 0.5 && own.size <= 1.5)) return null;
      result[region] = own;
    }
  } catch {
    return null;
  }
  return result;
}

const bustBone = /^J_Sec_([LR])_Bust\d/;
export const isBustBone = (name) => bustBone.test(name ?? "");
// VRM springs only know stiffness and drag, so this is an approximation for
// other apps. VRM gravity would pull the baked shape down at rest. Leave it at
// zero. Glutes have no spring bones on these rigs and stay Mazat-only.
export function vrmSpring({ stiffness, mass, attachment, damping, intensity }) {
  const round = (v) => Math.round(v * 1000) / 1000;
  return {
    stiffness: round(
      (0.35 + 0.022 * stiffness + 0.008 * attachment) *
        (1.25 - 0.005 * mass) *
        (1.6 - 0.006 * intensity),
    ),
    dragForce: round(0.05 + 0.0085 * damping),
    gravityPower: 0,
  };
}
export function exportTissue(doc, meta) {
  if (!meta) {
    if (doc.asset.extras) delete doc.asset.extras.mazatSoftTissue;
    return;
  }
  doc.asset.extras = { ...doc.asset.extras, mazatSoftTissue: meta };
  const spring = doc.extensions.VRMC_springBone;
  const mode = meta.breast?.mode;
  if (!spring?.springs || !mode || mode === "rig") return;
  const side = (s) =>
    doc.nodes[s.joints[0]?.node]?.name?.match(bustBone)?.[1];
  if (mode === "off") {
    spring.springs = spring.springs.filter((s) => !side(s));
    return;
  }
  for (const s of spring.springs) {
    const k = side(s);
    if (!k) continue;
    const values = vrmSpring(k === "L" ? meta.breast.left : meta.breast.right);
    // The last joint only marks the end of the chain.
    for (const joint of s.joints.slice(0, -1)) Object.assign(joint, values);
  }
}

// Farthest travel in metres at 100, on a body of average volume.
export const reach = { lateral: 0.014, vertical: 0.022, depth: 0.012 };
const axes = ["lateral", "vertical", "depth"];
const maxFrame = 0.1,
  maxPull = 60, // m/s², past a hard landing
  jump = 6; // m/s, faster than any clip moves the torso
const unit = (v) => v / 100;
function coefficients(values, size) {
  const v = Object.fromEntries(
    Object.entries(values).map(([k, x]) => [k, unit(x)]),
  );
  const mass = 0.5 + v.mass;
  const k = (2 * Math.PI * (1.7 + 3.6 * v.stiffness)) ** 2 / mass;
  return {
    k,
    drag: 2 * (0.18 + 0.85 * v.damping) * Math.sqrt(k),
    recoil: 1.5 * (1 - v.elasticity),
    inertia: v.inertia,
    gravity: 9.81 * v.gravity,
    attachment: 5 * v.attachment,
    compression: 4 * v.compression,
    inward: 1 - 0.6 * v.compression,
    recovery: 7 * v.recovery,
    volume: v.volume,
    collision: v.collision,
    intensity: v.intensity,
    limits: axes.map((axis) => v[axis] * reach[axis] * size),
  };
}
const body = () => ({
  d: [0, 0, 0],
  v: [0, 0, 0],
  last: [0, 0, 0],
  out: [0, 0, 0],
});

// One region, left and right. Each side is a damped spring in its anchor
// bone's bind frame, driven by how that bone accelerates and tilts. Forces use
// implicit steps, so no setting can make it gain energy.
export function tissueSimulation({ left, right, size = 1, quality, into, gap }) {
  const step = 1 / (tissueQualities[quality] ?? tissueQualities[defaultQuality]);
  const sides = [left, right].map((values) => ({
    ...body(),
    c: coefficients(values, size),
    pull: [0, 0, 0],
    tilt: [0, 0, 0],
    at: null,
    speed: null,
  }));
  let spare = 0,
    awake = false;
  const g = [0, 0, 0],
    move = [0, 0, 0];
  function seat() {
    for (const s of sides) {
      s.at = s.speed = null;
      s.pull.fill(0);
    }
  }
  function reset() {
    seat();
    spare = 0;
    awake = false;
    for (const s of sides) for (const k of ["d", "v", "last", "out"]) s[k].fill(0);
  }
  function integrate(s, h, share) {
    const { c, d, v } = s;
    let near = 0;
    for (let i = 0; i < 3; i++) {
      const limit = c.limits[i];
      if (limit) near += (d[i] / limit) ** 2;
    }
    // Attached tissue stiffens as it stretches.
    const firm = 1 + c.attachment * Math.min(near, 9);
    const returning = d[0] * v[0] + d[1] * v[1] + d[2] * v[2] < 0;
    const drag = c.drag * (returning ? 1 + c.recoil : 1);
    const ease = Math.exp(-c.recovery * h);
    for (let i = 0; i < 3; i++) {
      const pressed = i === 2 && d[2] * into > 0;
      const k = c.k * firm * (pressed ? 1 + c.compression : 1);
      const push = s.pull[i] * share;
      s.pull[i] -= push;
      v[i] =
        (v[i] - c.inertia * push + h * (c.gravity * s.tilt[i] - k * d[i])) /
        (1 + h * drag + h * h * k);
      d[i] = (d[i] + h * v[i]) * ease;
    }
  }
  // The two sides meet at the midline instead of passing through each other.
  function collide() {
    const [l, r] = sides;
    const depth = r.d[0] - l.d[0] - gap;
    const response = (l.c.collision + r.c.collision) / 2;
    if (depth <= 0 || !response) return;
    l.d[0] += (depth * response) / 2;
    r.d[0] -= (depth * response) / 2;
    const closing = r.v[0] - l.v[0];
    if (closing <= 0) return;
    l.v[0] += (closing * response) / 2;
    r.v[0] -= (closing * response) / 2;
  }
  return {
    reset,
    // Keep the shape but forget where the anchor was, after a pose snaps.
    seat,
    nudge(x, y, z) {
      for (const [i, s] of sides.entries()) {
        s.v[0] += i ? -x : x;
        s.v[1] += y;
        s.v[2] += z;
      }
      awake = true;
    },
    // Change controls without restarting the motion.
    tune(next) {
      sides[0].c = coefficients(next.left, next.size ?? 1);
      sides[1].c = coefficients(next.right, next.size ?? 1);
      awake = true;
    },
    awake: () => awake,
    // anchors: [{ point, turn }] for left and right. point is the anchor in
    // world space. turn rotates a world vector into the bind frame, in place.
    update(dt, anchors) {
      if (!(dt > 0) || !Number.isFinite(dt)) return 0;
      for (const [i, s] of sides.entries()) {
        const { point, turn } = anchors[i];
        if (!point.every(Number.isFinite)) return 0;
        if (s.at) {
          for (let k = 0; k < 3; k++) move[k] = (point[k] - s.at[k]) / dt;
          const snapped = Math.hypot(...move) > jump;
          if (snapped) s.speed = null;
          else {
            if (s.speed) {
              for (let k = 0; k < 3; k++) g[k] = move[k] - s.speed[k];
              const size = Math.hypot(...g),
                cap = maxPull * dt;
              if (size > cap) for (let k = 0; k < 3; k++) g[k] *= cap / size;
              turn(g);
              for (let k = 0; k < 3; k++) s.pull[k] += g[k];
            } else s.speed = [0, 0, 0];
            for (let k = 0; k < 3; k++) s.speed[k] = move[k];
          }
        } else s.at = [0, 0, 0];
        for (let k = 0; k < 3; k++) s.at[k] = point[k];
        // The modelled shape already hangs in upright gravity. Only a tilt
        // away from that changes the load.
        g[0] = g[2] = 0;
        g[1] = -1;
        turn(g);
        s.tilt[0] = g[0];
        s.tilt[1] = g[1] + 1;
        s.tilt[2] = g[2];
        if (
          Math.hypot(...s.pull) * s.c.inertia > 1e-4 ||
          Math.hypot(...s.tilt) * s.c.gravity > 0.02
        )
          awake = true;
      }
      if (!awake) {
        for (const s of sides) s.pull.fill(0);
        return 0;
      }
      spare += Math.min(dt, maxFrame);
      let steps = 0;
      while (spare >= step - 1e-9) {
        for (const s of sides) {
          for (let k = 0; k < 3; k++) s.last[k] = s.d[k];
          integrate(s, step, Math.min(1, step / spare));
        }
        collide();
        spare = Math.max(0, spare - step);
        steps++;
      }
      const blend = spare / step;
      let still = true;
      for (const s of sides) {
        const { limits, intensity, inward } = s.c;
        for (let k = 0; k < 3; k++) {
          const d = s.last[k] + (s.d[k] - s.last[k]) * blend;
          const limit = limits[k] * (k === 2 && d * into > 0 ? inward : 1);
          s.out[k] = limit ? intensity * limit * Math.tanh(d / limit) : 0;
        }
        if (![...s.d, ...s.v].every(Number.isFinite)) {
          reset();
          return steps;
        }
        if (
          Math.hypot(...s.d) > 2e-5 ||
          Math.hypot(...s.v) > 4e-4 ||
          // A push can still be waiting for its step on a fast display.
          Math.hypot(...s.pull) * s.c.inertia > 1e-4 ||
          Math.hypot(...s.tilt) * s.c.gravity > 0.02
        )
          still = false;
      }
      if (still) {
        awake = false;
        spare = 0;
        for (const s of sides)
          for (const k of ["d", "v", "last", "out"]) s[k].fill(0);
      }
      return steps;
    },
    // Offset in metres, and how far volume preservation narrows or widens.
    offset: (i) => sides[i].out,
    volume: (i) => sides[i].c.volume,
  };
}

const bell = (d, w) => Math.exp(-(d * d) / (w * w));
function smooth(x, a, b) {
  const u = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
}
// Where each region sits on this body, read from the sculpted skin itself.
// scale is the shoulder height over the reference rig's, as in sculpt.js.
export function tissueShape(region, points, scale) {
  const front = region === "breast";
  const [low, high, inner, outer] = front
    ? [0.82, 0.905, 0.03, 0.12]
    : [0.61, 0.7, 0.04, 0.125];
  const into = front ? -1 : 1;
  let tip = null;
  for (let i = 0; i < points.length; i += 3) {
    const a = Math.abs(points[i]),
      t = points[i + 1] / scale,
      z = -into * points[i + 2];
    if (t < low || t > high || a < inner || a > outer) continue;
    if (!tip || z > tip[2]) tip = [a, points[i + 1], z];
  }
  if (!tip) return null;
  const middle = front ? 0.072 : 0.08;
  const x = Math.max(middle - 0.015, Math.min(middle + 0.015, tip[0])),
    y = scale * Math.max(low + 0.02, Math.min(high - 0.02, tip[1] / scale));
  const tall = (front ? 0.056 : 0.062) * scale;
  const height = 0.085;
  return {
    into,
    // Half a region's depth in from the surface, for the anchor.
    centre: [x, y, -into * (tip[2] - 0.045)],
    height,
    gap: 2 * Math.max(0.004, x - 0.062),
    // 1 over the fullest part, easing to 0 at the attachment. Every layer
    // samples this one field, so clothing moves with the skin beneath it.
    weight(px, py, pz) {
      const a = Math.abs(px);
      const w =
        bell(py - y, tall) *
        bell(a - x, 0.062) *
        smooth(a, 0.003, 0.05) *
        smooth(-into * pz, tip[2] - height, tip[2] - 0.015);
      return Math.max(0, (w - 0.012) / 0.988);
    },
  };
}
// Precompute one vertex set. Seven numbers each: index, side, weight, slope.
export function tissueVertices(shape, positions) {
  const index = [],
    side = [],
    weight = [],
    slope = [];
  const h = 1e-4;
  for (let i = 0; i < positions.length / 3; i++) {
    const x = positions[3 * i],
      y = positions[3 * i + 1],
      z = positions[3 * i + 2];
    const w = shape.weight(x, y, z);
    if (w < 1e-3) continue;
    index.push(i);
    side.push(x < 0 ? 1 : 0);
    weight.push(w);
    slope.push(
      (shape.weight(x + h, y, z) - shape.weight(x - h, y, z)) / (2 * h),
      (shape.weight(x, y + h, z) - shape.weight(x, y - h, z)) / (2 * h),
      (shape.weight(x, y, z + h) - shape.weight(x, y, z - h)) / (2 * h),
    );
  }
  return {
    index: Uint32Array.from(index),
    side: Uint8Array.from(side),
    weight: Float32Array.from(weight),
    slope: Float32Array.from(slope),
  };
}
// Write displaced positions and normals from the untouched rest streams.
export function deformTissue(set, shape, sim, rest, normals, position, normal) {
  const { index, side, weight, slope } = set;
  const [cx, cy, cz] = shape.centre;
  const push = [0, 1].map((i) => {
    const [x, y, z] = sim.offset(i);
    // Flattened tissue spreads sideways and stretched tissue narrows.
    const stretch = 1 + (-shape.into * z) / shape.height;
    const wide = sim.volume(i) * (1 / Math.sqrt(stretch) - 1);
    return [x, y, z, wide];
  });
  for (let n = 0; n < index.length; n++) {
    const i = 3 * index[n],
      s = side[n],
      w = weight[n],
      p = push[s];
    const ux = p[0] + p[3] * (rest[i] - (s ? -cx : cx)),
      uy = p[1] + p[3] * (rest[i + 1] - cy),
      uz = p[2];
    position[i] = rest[i] + w * ux;
    position[i + 1] = rest[i + 1] + w * uy;
    position[i + 2] = rest[i + 2] + w * uz;
    // Inverse transpose of I + u ∇wᵀ, so shading follows the moved surface.
    const gx = slope[3 * n],
      gy = slope[3 * n + 1],
      gz = slope[3 * n + 2];
    const f =
      (ux * normals[i] + uy * normals[i + 1] + uz * normals[i + 2]) /
      Math.max(0.2, 1 + ux * gx + uy * gy + uz * gz);
    const nx = normals[i] - f * gx,
      ny = normals[i + 1] - f * gy,
      nz = normals[i + 2] - f * gz;
    const size = Math.hypot(nx, ny, nz) || 1;
    normal[i] = nx / size;
    normal[i + 1] = ny / size;
    normal[i + 2] = nz / size;
  }
}
