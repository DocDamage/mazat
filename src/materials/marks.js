// Scars and tattoos from the library's marks catalog, baked into the body and
// face textures. Each mark is projected from a body area onto the resting
// skin mesh, so one stamp fits every base and follows its proportions.
import { decode, encode, convertIndexedToRgb } from "fast-png";
import { Matrix4, Quaternion, Vector3 } from "three";

// "plane" areas project straight onto the skin; "tube" areas wrap a limb.
// Sided areas take a left or right side. Sizes are in metres for a torso of
// 0.39 m from hips to neck and scale with the avatar.
export const markRegions = {
  face: { target: "face", kind: "plane" },
  eye: { target: "face", kind: "plane", sided: true },
  cheek: { target: "face", kind: "plane", sided: true },
  temple: { target: "face", kind: "plane", sided: true },
  neck: { target: "body", kind: "plane" },
  chest: { target: "body", kind: "plane" },
  abdomen: { target: "body", kind: "plane" },
  torso: { target: "body", kind: "plane" },
  ribs: { target: "body", kind: "plane", sided: true },
  back: { target: "body", kind: "plane" },
  spine: { target: "body", kind: "plane" },
  shoulderBlade: { target: "body", kind: "plane", sided: true },
  shoulder: { target: "body", kind: "tube", sided: true },
  upperArm: { target: "body", kind: "tube", sided: true },
  forearm: { target: "body", kind: "tube", sided: true },
  wrist: { target: "body", kind: "tube", sided: true },
  hand: { target: "body", kind: "plane", sided: true },
  thigh: { target: "body", kind: "tube", sided: true },
  knee: { target: "body", kind: "plane", sided: true },
  calf: { target: "body", kind: "tube", sided: true },
  ankle: { target: "body", kind: "tube", sided: true },
};
export const maxMarks = 24;
const id = /^(scr|tat)-\d{2}-\d{2}$/;
const ranges = {
  size: [25, 250],
  rotate: [-180, 180],
  x: [-100, 100],
  y: [-100, 100],
  opacity: [0, 100],
};

export function validateMarks(marks) {
  if (marks === undefined) return;
  if (!Array.isArray(marks)) throw Error("Invalid marks.");
  if (marks.length > maxMarks) throw Error("Use at most " + maxMarks + " marks.");
  for (const m of marks) {
    const bad = () => Error("Invalid mark: " + (m?.id ?? "?"));
    if (!m || typeof m !== "object" || Array.isArray(m)) throw bad();
    for (const k of Object.keys(m))
      if (!["id", "region", "side", "flip", ...Object.keys(ranges)].includes(k))
        throw bad();
    if (typeof m.id !== "string" || !id.test(m.id)) throw bad();
    const region = markRegions[m.region];
    if (!region) throw bad();
    if (region.sided ? !["left", "right"].includes(m.side) : m.side !== undefined)
      throw bad();
    if (m.flip !== undefined && typeof m.flip !== "boolean") throw bad();
    for (const [k, [lo, hi]] of Object.entries(ranges))
      if (m[k] !== undefined && !(typeof m[k] === "number" && m[k] >= lo && m[k] <= hi))
        throw bad();
  }
}

// Marks that land on one texture, in the order they are painted.
export function marksFor(marks, target) {
  return (marks ?? []).filter((m) => markRegions[m.region]?.target === target);
}
export function marksKey(marks, target) {
  const own = marksFor(marks, target);
  return own.length ? JSON.stringify(own) : "";
}

// World positions of the humanoid joints in the resting pose.
export function skinJoints(model) {
  const { doc } = model;
  const bones = doc.extensions.VRMC_vrm.humanoid.humanBones;
  const world = [];
  const walk = (list, parent) => {
    for (const i of list) {
      const n = doc.nodes[i];
      const m = new Matrix4().compose(
        new Vector3(...(n.translation ?? [0, 0, 0])),
        new Quaternion(...(n.rotation ?? [0, 0, 0, 1])),
        new Vector3(...(n.scale ?? [1, 1, 1])),
      );
      world[i] = parent ? m.premultiply(parent) : m;
      walk(n.children ?? [], world[i]);
    }
  };
  walk(doc.scenes[doc.scene ?? 0].nodes, null);
  const joints = {};
  for (const [key, { node }] of Object.entries(bones))
    joints[key] = new Vector3().setFromMatrixPosition(world[node]).toArray();
  return joints;
}

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a) => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

// Where a body area sits on this avatar. Mazat avatars face +Z with the left
// side on +X, in a T-pose.
export function regionFrame(region, side, J) {
  const s = side === "right" ? -1 : 1;
  const L = side === "right" ? "right" : "left";
  const k = (J.neck[1] - J.hips[1]) / 0.39;
  const X = [s, 0, 0],
    up = [0, 1, 0];
  const plane = (c, n, w, h, near = 0.05, far = 0.12, upv = up) => {
    n = unit(n);
    const u = unit(sub(upv, n.map((v) => v * dot(upv, n))));
    // Seen from outside the right-hand direction is up × normal.
    return { kind: "plane", c, n, up: u, right: cross(u, n), w: w * k, h: h * k, near: near * k, far: far * k };
  };
  const tube = (a, b, r, arc, reach, front = [0, 0, 1]) => {
    const axis = unit(sub(b, a));
    const f = unit(sub(front, axis.map((v) => v * dot(front, axis))));
    return {
      kind: "tube", a, axis, len: Math.hypot(...sub(b, a)), front: f, side: cross(axis, f),
      r: r * k, arc, reach: reach * k, sign: s,
    };
  };
  const uc = J.upperChest ?? J.chest;
  const eye = J.leftEye && J.rightEye ? (J.leftEye[1] + J.rightEye[1]) / 2 : J.head[1] + 0.06 * k;
  const arm = J[L + "UpperArm"], elbow = J[L + "LowerArm"], hand = J[L + "Hand"];
  const hip = J[L + "UpperLeg"], knee = J[L + "LowerLeg"], foot = J[L + "Foot"];
  switch (region) {
    case "face": return plane([0, eye - 0.01 * k, 0], [0, 0, 1], 0.15, 0.17, 0.02, 0.12);
    case "eye": return plane([s * 0.035 * k, eye + 0.004 * k, 0], [0, 0, 1], 0.07, 0.1, 0.02, 0.12);
    case "cheek": return plane([s * 0.045 * k, eye - 0.04 * k, 0], [s * 0.5, 0, 1], 0.06, 0.06, 0.04, 0.12);
    case "temple": return plane([s * 0.055 * k, eye + 0.05 * k, 0], [s * 0.8, 0.3, 0.5], 0.08, 0.08, 0.04, 0.14);
    case "neck": return plane([0, J.neck[1] - 0.025 * k, 0], [0, 0, 1], 0.15, 0.13, 0.04, 0.16);
    case "chest": return plane([0, uc[1] - 0.035 * k, 0], [0, 0, 1], 0.24, 0.2, 0, 0.2);
    case "abdomen": return plane([0, J.hips[1] + (J.chest[1] - J.hips[1]) * 0.45, 0], [0, 0, 1], 0.19, 0.18, 0, 0.2);
    case "torso": return plane([0, J.chest[1], 0], [0, 0, 1], 0.28, 0.38, 0, 0.2);
    case "back": return plane([0, J.chest[1] + 0.03 * k, 0], [0, 0, -1], 0.26, 0.4, 0, 0.2);
    case "spine": return plane([0, J.chest[1] + 0.02 * k, 0], [0, 0, -1], 0.07, 0.36, 0, 0.2);
    case "shoulderBlade": return plane([s * 0.065 * k, uc[1] - 0.02 * k, 0], [0, 0, -1], 0.12, 0.13, 0, 0.2);
    case "ribs": return plane([s * 0.09 * k, J.chest[1] - 0.03 * k, 0], X, 0.14, 0.18, 0.06, 0.1);
    case "hand": return plane(add(hand, X, 0.055 * k), [0, 1, 0], 0.09, 0.13, 0.02, 0.06, X);
    case "knee": return plane([hip[0], knee[1], 0], [0, 0, 1], 0.11, 0.13, 0.03, 0.16);
    case "shoulder": return tube(add(arm, X, -0.03 * k), add(arm, X, 0.09 * k), 0.05, 1.4 * Math.PI, 0.09, [0, 1, 0.4]);
    case "upperArm": return tube(add(arm, X, 0.015 * k), elbow, 0.04, 1.7 * Math.PI, 0.08);
    case "forearm": return tube(elbow, add(hand, X, -0.01 * k), 0.035, 1.7 * Math.PI, 0.07);
    case "wrist": return tube(add(hand, X, -0.045 * k), add(hand, X, 0.01 * k), 0.028, 2 * Math.PI, 0.06);
    case "thigh": return tube(add(hip, up, -0.04 * k), add(knee, up, 0.03 * k), 0.07, 1.7 * Math.PI, 0.12);
    case "calf": return tube(add(knee, up, -0.03 * k), add(foot, up, 0.05 * k), 0.05, 1.7 * Math.PI, 0.09);
    case "ankle": return tube(add(foot, up, 0.09 * k), add(foot, up, 0.02 * k), 0.035, 2 * Math.PI, 0.07);
  }
  throw Error("Unknown body area: " + region);
}

function rgbaOf(png) {
  const image = decode(png);
  const data = image.palette ? convertIndexedToRgb(image) : image.data;
  return { width: image.width, height: image.height, data, channels: data.length / (image.width * image.height) };
}

// Paint marks onto one texture. "skin" is the resting mesh for that texture:
// { pos, uv, indices }. "stamps" maps mark ids to their PNG bytes.
export function bakeMarks(png, skin, joints, marks, stamps) {
  if (!marks.length) return png;
  const base = rgbaOf(png);
  const { width, height, channels } = base;
  const out = new Uint8ClampedArray(base.data);
  const done = new Uint8Array(width * height);
  const { pos, uv, indices } = skin;
  const P = [0, 0, 0];
  for (const mark of marks) {
    const stamp = rgbaOf(stamps[mark.id]);
    const frame = regionFrame(mark.region, mark.side, joints);
    const map = mapper(frame, mark, stamp.width / stamp.height);
    done.fill(0);
    const opacity = (mark.opacity ?? 100) / 100;
    for (let t = 0; t < indices.length; t += 3) {
      const a = indices[t], b = indices[t + 1], c = indices[t + 2];
      if (!map.accepts(pos, a, b, c)) continue;
      const ax = uv[2 * a] * width - 0.5, ay = uv[2 * a + 1] * height - 0.5;
      const bx = uv[2 * b] * width - 0.5, by = uv[2 * b + 1] * height - 0.5;
      const cx = uv[2 * c] * width - 0.5, cy = uv[2 * c + 1] * height - 0.5;
      const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
      if (!area) continue;
      // Spill a texel over island edges so filtering leaves no seam.
      const edge = -Math.min(1, (1.5 * Math.hypot(bx - ax, by - ay, cx - ax, cy - ay)) / Math.abs(area));
      const x1 = Math.min(width - 1, Math.max(ax, bx, cx) + 1);
      const y1 = Math.min(height - 1, Math.max(ay, by, cy) + 1);
      for (let y = Math.max(0, Math.floor(Math.min(ay, by, cy) - 1)); y <= y1; y++)
        for (let x = Math.max(0, Math.floor(Math.min(ax, bx, cx) - 1)); x <= x1; x++) {
          const at = y * width + x;
          if (done[at]) continue;
          const v = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / area;
          const w = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / area;
          const u = 1 - v - w;
          if (u < edge || v < edge || w < edge) continue;
          for (let i = 0; i < 3; i++) P[i] = u * pos[3 * a + i] + v * pos[3 * b + i] + w * pos[3 * c + i];
          const st = map.at(P);
          if (!st) continue;
          const sample = sampleStamp(stamp, st[0], st[1]);
          if (!sample) continue;
          if (u >= 0 && v >= 0 && w >= 0) done[at] = 1;
          const alpha = (sample[3] / 255) * opacity;
          const o = at * channels;
          for (let i = 0; i < 3; i++) out[o + i] = out[o + i] + (sample[i] - out[o + i]) * alpha;
        }
    }
  }
  return encode({ width, height, channels, data: out }, { zlib: { level: 1 } });
}

const scratch = [0, 0, 0, 0];
function sampleStamp({ width, height, data, channels }, u, v) {
  if (u < 0 || v < 0 || u >= 1 || v >= 1) return null;
  const x = u * width - 0.5, y = v * height - 0.5;
  const x0 = Math.max(0, Math.floor(x)), y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(width - 1, x0 + 1), y1 = Math.min(height - 1, y0 + 1);
  const fx = Math.min(1, Math.max(0, x - x0)), fy = Math.min(1, Math.max(0, y - y0));
  const px = (xx, yy, i) => data[(yy * width + xx) * channels + i];
  let a = 0;
  for (let i = 0; i < 4; i++) {
    const g = (xx, yy) => (channels === 4 || i < 3 ? px(xx, yy, i) : 255);
    // Premultiply so transparent texels do not darken the edge.
    const wa = (xx, yy) => (channels === 4 ? px(xx, yy, 3) / 255 : 1);
    const w00 = (1 - fx) * (1 - fy) * wa(x0, y0), w10 = fx * (1 - fy) * wa(x1, y0);
    const w01 = (1 - fx) * fy * wa(x0, y1), w11 = fx * fy * wa(x1, y1);
    if (i === 3) {
      scratch[3] = 255 * (w00 + w10 + w01 + w11);
      a = w00 + w10 + w01 + w11;
    } else
      scratch[i] = g(x0, y0) * w00 + g(x1, y0) * w10 + g(x0, y1) * w01 + g(x1, y1) * w11;
  }
  if (a < 0.004) return null;
  for (let i = 0; i < 3; i++) scratch[i] /= a;
  return scratch;
}

// Turn a point on the skin into stamp coordinates, or null when it is outside.
function mapper(frame, mark, aspect) {
  const scale = (mark.size ?? 100) / 100;
  const turn = ((mark.rotate ?? 0) * Math.PI) / 180;
  const cos = Math.cos(-turn), sin = Math.sin(-turn);
  const mirror = (mark.flip ? -1 : 1) * (frame.kind === "plane" && mark.side === "right" ? -1 : 1);
  let W, H;
  if (frame.kind === "plane") (W = frame.w), (H = frame.h);
  else (W = frame.arc * frame.r), (H = frame.len);
  // Fit the stamp inside the area without stretching it.
  const [w, h] = W / H > aspect ? [H * aspect * scale, H * scale] : [W * scale, (W / aspect) * scale];
  const ox = ((mark.x ?? 0) / 100) * (W / 2), oy = ((mark.y ?? 0) / 100) * (H / 2);
  const toStamp = (x, y) => {
    x -= ox;
    y -= oy;
    const rx = x * cos - y * sin, ry = x * sin + y * cos;
    const u = (rx * mirror) / w + 0.5, v = 0.5 - ry / h;
    return u >= 0 && u < 1 && v >= 0 && v < 1 ? [u, v] : null;
  };
  const n = [0, 0, 0];
  if (frame.kind === "plane") {
    const { c, n: N, up, right, near, far } = frame;
    const reach = Math.hypot(W, H) * Math.max(1, scale);
    return {
      accepts(pos, a, b, c3) {
        const A = [pos[3 * a], pos[3 * a + 1], pos[3 * a + 2]];
        const B = [pos[3 * b], pos[3 * b + 1], pos[3 * b + 2]];
        const C = [pos[3 * c3], pos[3 * c3 + 1], pos[3 * c3 + 2]];
        const face = cross(sub(B, A), sub(C, A));
        if (dot(unit(face), N) < 0.2) return false;
        for (const p of [A, B, C]) {
          const d = sub(p, c);
          const depth = dot(d, N);
          if (depth < -near || depth > far) return false;
          if (Math.abs(dot(d, right)) > reach || Math.abs(dot(d, up)) > reach) return false;
        }
        return true;
      },
      at(p) {
        const d = sub(p, c);
        return toStamp(dot(d, right), dot(d, up));
      },
    };
  }
  const { a: A, axis, len, front, side: B, r, arc, reach, sign } = frame;
  const place = (p, out) => {
    const d = sub(p, A);
    const t = dot(d, axis);
    const radial = add(d, axis, -t);
    out[0] = t / len;
    out[1] = Math.hypot(...radial);
    out[2] = Math.atan2(dot(radial, B), dot(radial, front));
    return out;
  };
  return {
    accepts(pos, a, b, c3) {
      for (const i of [a, b, c3]) {
        const p = [pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]];
        // Only this side's limb, never the torso or the other limb.
        if (p[0] * sign < 0) return false;
        place(p, n);
        if (n[0] < -0.05 || n[0] > 1.05 || n[1] > reach) return false;
      }
      return true;
    },
    at(p) {
      place(p, n);
      return toStamp(n[2] * r, (0.5 - n[0]) * len);
    },
  };
}
