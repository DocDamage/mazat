// The stock heads as a place to style hair: the scalp, the hairline and what
// hanging hair has to stay clear of. Everything is in the shared head space of
// the library hair (scalp half-width 0.0961, crown 1.658, back of head -0.139),
// so one style fits both starters.
import { readFile } from "node:fs/promises";
import { decode } from "fast-png";
import { compose } from "../../src/compose.js";
import { readAvatar } from "../../src/avatar.js";
import { sculptStarter } from "../../src/catalog.js";
import { stream } from "../../src/fit.js";

const root = new URL("../../", import.meta.url);
export const load = async (n) => new Uint8Array(await readFile(new URL("public/library/" + n, root)));
const { sin, cos, PI, max, min, hypot, atan2, floor, round } = Math;
const rad = PI / 180;

// The middle of the skull. Directions are azimuth (0 front, 90 the character's
// left, 180 back) and elevation in degrees from here.
export const C = [0, 1.555, -0.035];
export const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
export const sub = (a, b) => a.map((v, i) => v - b[i]);
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a) => {
  const l = hypot(...a) || 1;
  return a.map((v) => v / l);
};
export const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const dist = (a, b) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const D = (az, el) => [sin(az * rad) * cos(el * rad), sin(el * rad), cos(az * rad) * cos(el * rad)];
export const angles = (d) => [atan2(d[0], d[2]) / rad, atan2(d[1], hypot(d[0], d[2])) / rad];
export const slerp = (a, b, t) => {
  const w = Math.acos(max(-1, min(1, dot(a, b))));
  if (w < 1e-4) return a;
  return norm(a.map((v, i) => (sin((1 - t) * w) * v + sin(t * w) * b[i]) / sin(w)));
};

const step = 2,
  W = 180,
  H = 91;
const A = 72,
  Y0 = 0.95,
  dy = 0.01,
  R = 75;

function hit(o, d, [a, b, c]) {
  const e = sub(b, a),
    f = sub(c, a),
    p = cross(d, f),
    det = dot(e, p);
  if (Math.abs(det) < 1e-14) return;
  const s = sub(o, a),
    u = dot(s, p) / det;
  if (u < -1e-4 || u > 1.0001) return;
  const q = cross(s, e),
    v = dot(d, q) / det;
  if (v < -1e-4 || u + v > 1.0001) return;
  const t = dot(f, q) / det;
  return t > 0 ? [t, u, v] : undefined;
}

export async function measure() {
  const lib = JSON.parse(new TextDecoder().decode(await load("index.json")));
  const scalp = [],
    face = [],
    solid = [];
  await Promise.all(["Yvette-Proto", "Rimor"].map(async (id) => {
    const p = sculptStarter(id);
    p.locks = { AllHair: "AllHair-223" };
    const m = readAvatar(await compose(p, lib, load));
    const prims = m.doc.meshes.flatMap((x) => x.primitives).map((q) => ({
      name: m.doc.materials[q.material].name,
      pos: stream(m, q.attributes.POSITION),
      uv: stream(m, q.attributes.TEXCOORD_0),
      idx: stream(m, q.indices),
    }));
    const cap = prims.find((q) => /_HairBack_/.test(q.name));
    let x = 0,
      y = -9,
      z = 9;
    for (const i of cap.idx) {
      x = max(x, cap.pos[3 * i]);
      y = max(y, cap.pos[3 * i + 1]);
      z = min(z, cap.pos[3 * i + 2]);
    }
    const s = x / 0.0961;
    const at = (pos, i) => [pos[3 * i] / s, (pos[3 * i + 1] - y) / s + 1.658, (pos[3 * i + 2] - z) / s - 0.139];
    for (const q of prims) {
      if (/_Hair_/.test(q.name) || /Bottoms|Shoes|Eye|Brow|Mouth/.test(q.name)) continue;
      for (let k = 0; k < q.idx.length; k += 3) {
        const tri = [0, 1, 2].map((j) => at(q.pos, q.idx[k + j]));
        if (q === cap && id === "Yvette-Proto")
          scalp.push({ tri, uv: [0, 1, 2].map((j) => [q.uv[2 * q.idx[k + j]], q.uv[2 * q.idx[k + j] + 1]]) });
        // The face without the ears, for fringes.
        if (/_Face_/.test(q.name) && tri.every((v) => Math.abs(v[0]) < 0.092 && v[1] > 1.42)) face.push(tri);
        if (tri.every((v) => v[1] > 0.95 && (v[1] > 1.42 || Math.abs(v[0]) < 0.19))) solid.push(tri);
      }
    }
  }));

  // Radius and cap UV by direction, one sample per two degrees.
  const radius = new Float64Array(W * H),
    shell = new Float64Array(W * H),
    uvs = new Array(W * H);
  // Each triangle fills a small cone from the centre, which rules most of them out.
  const cones = (tris) =>
    tris.map((t) => {
      const corners = (t.tri ?? t).map((v) => norm(sub(v, C))),
        axis = norm(add(add(corners[0], corners[1]), corners[2]));
      return { t, axis, near: min(...corners.map((v) => dot(v, axis))) - 1e-4 };
    });
  const cast = (list, d) => {
    let best;
    for (const { t, axis, near } of list) {
      if (dot(axis, d) < near) continue;
      const h = hit(C, d, t.tri ?? t);
      if (h && (!best || h[0] > best.h[0])) best = { h, t };
    }
    return best;
  };
  const scalpCones = cones(scalp),
    faceCones = cones(face);
  for (let i = 0; i < W; i++) {
    let last = 0.1;
    for (let j = H - 1; j >= 0; j--) {
      const d = D(i * step, j * step - 90),
        k = j * W + i;
      const s = cast(scalpCones, d);
      if (s) {
        last = s.h[0];
        const [, u, v] = s.h,
          q = s.t.uv;
        uvs[k] = [0, 1].map((n) => q[0][n] * (1 - u - v) + q[1][n] * u + q[2][n] * v);
      }
      radius[k] = last;
      shell[k] = max(last, j * step - 90 > -50 && (i * step < 100 || i * step > 260) ? (cast(faceCones, d)?.h[0] ?? 0) : 0);
    }
  }
  // Outermost surface around the neck axis by angle and height, over both bodies.
  const ring = new Float64Array(A * R);
  for (const [a, b, c] of solid)
    for (let i = 0; i <= 5; i++)
      for (let j = 0; j <= 5 - i; j++) {
        const p = [0, 1, 2].map((k) => a[k] + ((b[k] - a[k]) * i + (c[k] - a[k]) * j) / 5);
        const u = floor(((atan2(p[0], p[2] + 0.02) / rad + 360) % 360) / 5),
          v = floor((p[1] - Y0) / dy);
        if (v < 0 || v >= R) continue;
        ring[v * A + u] = max(ring[v * A + u], hypot(p[0], p[2] + 0.02));
      }
  // Arms reach past the measured shoulders.
  for (let i = 0; i < ring.length; i++) if (!ring[i]) ring[i] = 0.06 + (i / A * dy + Y0 < 1.37 && Math.abs(sin((i % A + 0.5) * 5 * rad)) > 0.9 ? 0.13 : 0);
  return { scalp, radius, shell, uvs, ring };
}
export async function makeHead(data) {
  const { scalp, radius, shell, uvs, ring } = data ?? (await measure());
  const table = (t, az, el) => {
    const x = (((az % 360) + 360) % 360) / step,
      y = max(0, min(H - 1.001, (el + 90) / step));
    const i = floor(x),
      j = floor(y),
      f = x - i,
      g = y - j;
    const v = (a, b) => t[b * W + (a % W)];
    return (v(i, j) * (1 - f) + v(i + 1, j) * f) * (1 - g) + (v(i, j + 1) * (1 - f) + v(i + 1, j + 1) * f) * g;
  };
  const on = (d, lift = 0, t = radius) => add(C, d, table(t, ...angles(d)) + lift);

  const clear = (az, y) => {
    const x = (((az % 360) + 360) % 360) / 5 - 0.5,
      i = floor(x),
      f = x - i,
      v = round((y - Y0) / dy);
    let r = 0;
    for (let j = max(0, v - 1); j <= min(R - 1, v + 1); j++) {
      const q = (n) => ring[j * A + ((n + A) % A)];
      r = max(r, q(i) * (1 - f) + q(i + 1) * f);
    }
    return r;
  };

  // The stock cap sets the hairline.
  const stock = decode(await load("pieces/ec51edcdbdc158f4.png"));
  const inked = (uv) =>
    uv && stock.data[(floor(uv[1] * stock.height) * stock.width + floor(uv[0] * stock.width)) * 4 + 3] > 127;
  const line = Array.from({ length: W }, (_, i) => {
    let j = H - 1;
    while (j > 0 && inked(uvs[j * W + i])) j--;
    return (j + 1) * step - 90;
  });
  const hairline = (az) => {
    const x = (((az % 360) + 360) % 360) / step,
      i = floor(x);
    return line[i % W] + (line[(i + 1) % W] - line[i % W]) * (x - i);
  };
  return { scalp, uvs, stock, on, shell: (d, lift) => on(d, lift, shell), clear, hairline };
}
