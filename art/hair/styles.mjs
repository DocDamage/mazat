// The 33 protective styles, one entry per turnaround drawing. Angles follow
// head.mjs: azimuth 0 is the face, 90 the character's left ear, 180 the back.
import { D, add, angles, cross, dist, lerp, norm, slerp, sub, C } from "./kit.mjs";

const { sin, cos, PI, max, min, abs } = Math;
const rad = PI / 180;
const both = [-1, 1];
const mirror = (s, dirs) => dirs.map(([az, el]) => D(s * az, el));

// Cornrows, stitch braids and flat twists: rows from the hairline over the
// crown to the nape, each with a free tail.
function rows(k, { plan, kind, r, p, end, tail = true, flare = 0.3 }) {
  for (const s of both)
    for (const [i, dirs] of plan.entries()) {
      const path = k.scalpPath(mirror(s, dirs), (t) => r * (0.2 + 0.35 * min(1, t * 5)));
      k.scalp.seeds.push(path);
      const last = path.at(-1),
        az = s * dirs.at(-1)[0];
      const free = k.fall(last, [sin(az * rad) * 0.42, -1, cos(az * rad) * 0.2 - flare * 0.2], {
        end: end + k.rand(-0.008, 0.008),
        r: r * 0.8,
        weight: 0.08,
      });
      const full = k.thin(k.smooth([...path, ...free.slice(1)], 2), 0.011);
      const w = full.map((_, n) => {
        const t = n / (full.length - 1);
        return Math.round(100 * min(0.5 + t * 4, 1) * (1 - 0.42 * max(0, (t - 0.6) / 0.4)));
      });
      k.cord(kind, r, full, { p, w });
      if (tail) k.tuft(full, r * 0.62, 0.02, false);
    }
  // A row of partings needs its centre line, which falls between mirrored rows.
  k.babyHairs();
}
const rowPlan = [
  [[10, 27], [19, 52], [90, 80], [171, 48], [174, 8], [173, -46]],
  [[30, 25], [46, 46], [90, 58], [152, 38], [161, 0], [163, -47]],
  [[48, 17], [64, 31], [94, 36], [136, 18], [148, -14], [153, -49]],
  [[61, 0], [76, 11], [98, 13], [122, -3], [134, -28], [143, -50]],
];
const threeRows = [
  [[14, 27], [24, 50], [90, 74], [167, 46], [171, 6], [171, -46]],
  [[42, 20], [58, 39], [92, 46], [144, 25], [155, -10], [158, -48]],
  [[61, 1], [76, 14], [98, 17], [124, -1], [135, -27], [145, -50]],
];

// Box-parted roots on both sides. tilt moves the top parting off centre.
const grid = [
  [67, [24, 72, 120, 164]],
  [43, [26, 55, 84, 113, 142, 169]],
  [18, [72, 98, 124, 150, 172]],
  [-12, [118, 142, 166]],
];
function roots(tilt = 0, plan = grid) {
  const out = [];
  for (const [ring, [el, list]] of plan.entries())
    for (const s of both)
      for (const az of list) {
        let d = D(s * az, el);
        const a = tilt * rad * max(0, sin(el * rad)) ** 2;
        d = norm([d[0] * cos(a) + d[1] * sin(a), d[1] * cos(a) - d[0] * sin(a), d[2]]);
        out.push({ d, s, az, el, ring });
      }
  return out;
}
// Where each root's braid leaves the head and where it settles. One pair frames
// the face and the rest stay behind the shoulders.
function route({ az, s, el, ring }, front) {
  if (front && ring === 1 && az < 36) return { az: s * 64, to: s * 25, exit: 4, up: 0.015 };
  if (front && ring === 1 && az < 60) return { az: s * 80, to: s * 38, exit: 6, up: 0.02 };
  // Most of the crown falls close behind the ear, so the side stays covered.
  const h = min(178, 93 + 85 * (max(0, az - 10) / 162) ** 1.45 + (ring % 2 ? 3 : 0));
  return { az: s * h, to: s * (118 + (h - 93) * 0.72), exit: h < 118 ? 6 : -2, up: 0.035 * max(0, 1 - (h - 93) / 45) };
}
function hanging(k, { kind, r, p, end, jitter = 0.016, tilt = 0, plan, front = true, parts = true, w, d, after, start = 1 }) {
  const list = roots(tilt, plan);
  for (const root of list) {
    const go = route(root, front);
    // Short ones stop beside the jaw, clear of the eyes.
    if (end > 1.3 && abs(go.to) < 60) go.to = root.s * (abs(go.to) + 28);
    const path = k.hang(root.d, {
      ...go,
      end: end + k.rand(-jitter, jitter) + go.up,
      r,
      lift: ([0.8, 0.5, 0.2, 0][root.ring] ?? 1.1) * r,
      flare: 0.09,
    });
    if (after?.(path, root) !== true)
      k.cord(kind, r, path, { p, w: w ?? [60 * start, 100, 100, 100, 100, 92, 80], ...(d && { b: d }) });
    if (parts) k.scalp.seeds.push(k.head.on(root.d));
  }
  return list;
}
const centrePart = (k, tilt = 0, reach = 60) => {
  const line = [];
  for (let el = k.head.hairline(tilt * 0.8); el <= 180 - reach; el += 4) {
    const e = el > 90 ? 180 - el : el,
      a = tilt * rad * max(0, sin(e * rad)) ** 2;
    const d = D(el > 90 ? 180 : 0, e);
    line.push(k.head.on(norm([d[1] * sin(a), d[1] * cos(a), d[2]])));
  }
  k.scalp.lines.push(line);
};
// Loose curls that drop from a tie or the scalp.
function ringlet(k, from, dir, { end, r = 0.0042, h = 0.008, p = 0.034, weight, length, f = 0, m, w }) {
  const path = k.fall(from, dir, { end, r: h + r, weight, length });
  if (path.length < 3) return;
  k.cord("curl", r, path, { p: p * k.rand(0.9, 1.12), h: h * k.rand(0.85, 1.15), f, o: Math.round(k.rand(0, 628)), m, w: w ?? [70, 100, 100, 90, 60, 8] });
}
// Ponytail of curls around a tie.
function curlyTail(k, at, axis, { count, end, spread, length, weight = 0.2, ...curl }) {
  const u = norm(cross(axis, [0, 1, 0.01])),
    v = cross(u, axis);
  for (let i = 0; i < count; i++) {
    const q = i * 2.39996,
      t = Math.sqrt((i + 0.5) / count);
    const dir = norm(add(add(axis, u, cos(q) * spread * t), v, sin(q) * spread * t));
    const start = add(add(at, u, cos(q) * 0.011 * t), v, sin(q) * 0.011 * t);
    ringlet(k, start, dir, {
      end: end + k.rand(-0.02, 0.03) + 0.05 * (1 - t) * (i % 2),
      weight: weight * k.rand(0.7, 1.25),
      length: length * k.rand(0.8, 1.05),
      f: 8,
      ...curl,
    });
  }
}
const gatherAt = (k, az, el, lift = 0.008) => k.on(az, el, lift);
const outward = (p) => norm(sub(p, C));

// A ball of hair wound through its middle, like a doughnut bun.
function doughnut(k, at, axis, { R, r, count, turn = 0.9, loops = 0 }) {
  const centre = add(at, axis, r * 0.85),
    u = norm(cross(axis, [0.02, 1, 0.1])),
    v = cross(axis, u);
  for (let i = 0; i < count; i++) {
    const q = (i / count) * 2 * PI,
      path = [];
    for (let n = 0; n <= 12; n++) {
      const a = -0.55 * PI + (n / 12) * 1.75 * PI,
        b = q + turn * (n / 12);
      const ring = R + r * cos(a);
      path.push(add(add(add(centre, u, cos(b) * max(0.002, ring)), v, sin(b) * max(0.002, ring)), axis, r * sin(a)));
    }
    k.cord("lock", ((R + r) * PI * 1.25) / count, path, { d: 45, c: centre, w: [60, 100, 110, 105, 90, 62, 30] });
  }
  k.blob(centre, (R + r) * 0.8);
  for (let i = 0; i < loops; i++) {
    const q = i * 2.39996,
      z = 0.9 - (1.5 * i) / loops,
      e = Math.sqrt(max(0, 1 - z * z));
    const dir = norm(add(add(add([0, 0, 0], u, cos(q) * e), v, sin(q) * e), axis, z));
    const c = add(centre, dir, (R + r) * 0.97),
      side = norm(cross(dir, axis));
    k.cord("lock", 0.003, k.coil(c, side, 0.85, () => [0.013, 0], 11, k.rand(0, 6)), { d: 70, c, w: [50, 100, 100, 50] });
  }
}
function braidedBun(k, at, axis, { R, r, p, turns = 2.6, rise = 1.5 }) {
  const centre = add(at, axis, R * 0.3);
  const path = k.coil(at, axis, turns, (t) => [
    R * (1 - t ** 1.25) + r * 0.3,
    R * rise * sin(t * PI * 0.5) * 0.85 + r * 0.4,
  ]);
  k.cord("braid", r, path, { p, c: centre, w: [85, 100, 100, 100, 95, 80] });
  k.blob(add(at, axis, R * 0.3), R * 0.85);
}
// An afro puff: a soft core under many small curls.
function puff(k, at, axis, R) {
  const centre = add(at, axis, R * 0.86);
  k.blob(centre, R * 0.9);
  // Soft clumps give the cloud its scalloped edge.
  for (let i = 0; i < 120; i++) {
    const y = 1 - (2 * (i + 0.5)) / 120,
      e = Math.sqrt(1 - y * y),
      q = i * 2.39996 + 1;
    k.blob(add(centre, [cos(q) * e, y, sin(q) * e], R * k.rand(0.83, 0.9)), R * k.rand(0.17, 0.24));
  }
  const count = 70;
  for (let i = 0; i < count; i++) {
    const y = 1 - (2 * (i + 0.5)) / count,
      e = Math.sqrt(1 - y * y),
      q = i * 2.39996;
    const d = [cos(q) * e, y, sin(q) * e],
      side = norm(cross(d, [0.3, 1, 0.2]));
    const c = add(centre, d, R * k.rand(0.97, 1.04)),
      spin = norm(add(side, cross(d, side), k.rand(-1, 1)));
    k.cord("lock", 0.0034, k.coil(c, spin, 0.72, (t) => [0.008 * (1 - 0.25 * t), 0], 6, k.rand(0, 6.28)), {
      d: 70, c: centre, w: [70, 110, 90, 20],
    });
  }
}
function smallBeads(k, path, at, colors, r = 0.0068) {
  for (const [i, m] of colors.entries()) {
    const n = min(path.length - 2, max(1, Math.round(at * (path.length - 1))));
    const d = norm(sub(path[n + 1], path[n - 1]));
    k.blob(add(path[n], d, i * r * 1.45), [r, r * 0.85, r], { m });
  }
}

export const styles = {
  cornrows: {
    label: "Cornrows",
    build: (k) => rows(k, { plan: rowPlan, kind: "braid", r: 0.0122, p: 0.047, end: 1.355 }),
  },
  "box-braids": {
    label: "Box braids",
    build(k) {
      k.babyHairs();
      hanging(k, { kind: "braid", r: 0.0088, p: 0.051, end: 1.14, w: [45, 100, 100, 100, 100, 92, 75] });
    },
  },
  "knotless-braids": {
    label: "Knotless braids",
    build(k) {
      k.babyHairs();
      centrePart(k, 0, 72);
      const plan = [
        [72, [20, 66, 112, 158]],
        [44, [16, 46, 74, 102, 130, 158]],
        [20, [70, 94, 120, 146, 172]],
        [-14, [122, 146, 168]],
        [58, [9]],
        [32, [9]],
        [82, [90, 170]],
      ];
      hanging(k, { kind: "braid", r: 0.0082, p: 0.049, end: 1.13, plan, parts: false, w: [35, 70, 100, 100, 100, 92, 75] });
    },
  },
  "fulani-braids": {
    label: "Fulani braids",
    build(k) {
      k.babyHairs();
      centrePart(k, 0, 70);
      const band = [];
      const plan = [
        [[7, 30], [34, 60], [92, 73], [128, 60]],
        [[18, 27], [44, 47], [86, 57], [116, 45]],
        [[34, 24], [54, 37], [82, 42], [107, 31]],
        [[48, 16], [62, 25], [82, 28], [101, 18]],
        [[60, 5], [70, 12], [84, 14], [97, 8]],
      ];
      const beads = ["blue", "red", "cream", "navy", "gold"];
      for (const s of both)
        for (const [i, dirs] of plan.entries()) {
          const r = 0.0086,
            path = k.scalpPath(mirror(s, dirs), (t) => r * (0.3 + 0.4 * min(1, t * 4)));
          k.scalp.seeds.push(path);
          const tail = k.hang(D(s * dirs.at(-1)[0], dirs.at(-1)[1]), {
            az: s * (97 + 10 * (4 - i)), to: s * (120 + 8 * (4 - i)), end: 1.13 + k.rand(-0.01, 0.01), r, lift: (4 - i) * 0.0026,
          });
          k.cord("braid", r, k.thin(k.smooth([...path, ...tail.slice(2)], 2), 0.011), { p: 0.049, w: [55, 100, 100, 100, 100, 92, 78] });
          k.blob(add(path.at(-1), outward(path.at(-1)), 0.008), [0.0082, 0.0092, 0.0082], { m: beads[i] });
          band.push(path.at(-1));
        }
      // The beaded pair in front of the ears.
      for (const s of both) {
        const path = k.hang(D(s * 62, 10), { az: s * 68, to: s * 25, end: 1.14, r: 0.0066, lift: 0.004, exit: -6 });
        k.cord("braid", 0.0066, path, { p: 0.031, w: [60, 100, 100, 100, 85] });
        smallBeads(k, path, 0.4, ["orange", "cream", "blue", "orange"]);
        smallBeads(k, path, 0.78, ["gold", "navy", "cream", "gold"]);
      }
      const back = [
        [60, [150, 176]],
        [38, [132, 156, 178]],
        [12, [118, 142, 166]],
        [-14, [130, 154, 176]],
      ];
      hanging(k, { kind: "braid", r: 0.0088, p: 0.051, end: 1.13, plan: back, front: false });
    },
  },
  "pigtail-braids": {
    label: "Pigtail braids",
    build(k) {
      k.babyHairs();
      centrePart(k, 0, -30);
      for (const s of both) {
        const at = gatherAt(k, s * 118, 45, 0.006),
          axis = norm([s * 0.9, 0.42, -0.4]);
        k.slick(at, { side: s, count: 24 });
        k.tie(add(at, axis, 0.004), axis, 0.0125);
        const path = k.smooth(
          [add(at, axis, 0.002), ...[[0.115, 1.654, -0.084], [0.138, 1.643, -0.092], [0.152, 1.61, -0.095], [0.155, 1.56, -0.096], [0.153, 1.5, -0.098], [0.149, 1.44, -0.101], [0.145, 1.38, -0.106], [0.141, 1.32, -0.112], [0.138, 1.27, -0.116]].map(([x, y, z]) => (y < 1.45 ? k.out([s * x, y, z], 0.02) : [s * x, y, z]))],
          1,
        );
        k.cord("braid", 0.0292, path, { p: 0.116, w: [60, 112, 108, 102, 98, 92, 84, 72, 52] });
        k.tuft(path, 0.0125, 0.055);
      }
    },
  },
  "french-curl-braids": {
    label: "French curl braids",
    build(k) {
      k.babyHairs();
      hanging(k, {
        kind: "braid", r: 0.0088, p: 0.051, end: 1.2,
        after(path, root) {
          const cut = root.ring === 0 ? 0.36 : 0.3;
          const head = k.along(path, 0, cut + 0.06),
            tail = k.along(path, cut, 1);
          k.cord("braid", 0.0088, head, { p: 0.051, w: [50, 100, 100, 95, 80, 55] });
          for (let i = 0; i < 2; i++)
            k.cord("curl", i ? 0.0085 : 0.0112, tail.map((p) => k.out(add(p, [0, -0.014 * i, 0]), 0.014)), {
              p: k.rand(0.07, 0.092), h: k.rand(0.011, 0.016), f: 0, o: Math.round(k.rand(0, 628)), w: [45, 100, 100, 95, 75, 8],
            });
          return true;
        },
      });
    },
  },
  "stitch-braids": {
    label: "Stitch braids",
    build(k) {
      k.scalp.stitch = true;
      rows(k, { plan: threeRows, kind: "braid", r: 0.0134, p: 0.052, end: 1.35 });
    },
  },
  "flat-twists": {
    label: "Flat twists",
    build: (k) => rows(k, { plan: threeRows, kind: "twist", r: 0.0142, p: 0.056, end: 1.39, tail: false, flare: 0.5 }),
  },
  "marley-twists": {
    label: "Marley twists",
    build(k) {
      sidePart(k, { kind: "twist", r: 0.0118, p: 0.05, end: 1.22, jitter: 0.025 });
    },
  },
  "two-strand-twists": {
    label: "Two-strand twists",
    build(k) {
      k.babyHairs();
      hanging(k, {
        kind: "twist", r: 0.0106, p: 0.045, end: 1.365, jitter: 0.02,
        after(path) {
          k.cord("twist", 0.0106, path, { p: 0.045, w: [55, 100, 100, 98, 88, 62] });
          const a = path.at(-1), d = norm(sub(a, path.at(-2)));
          k.cord("curl", 0.0034, [add(a, d, -0.006), add(a, d, 0.008), add(a, d, 0.022)], { p: 0.018, h: 0.0034, w: [90, 100, 80, 10] });
          return true;
        },
      });
    },
  },
  "senegalese-twists": {
    label: "Senegalese twists",
    build(k) {
      k.babyHairs();
      centrePart(k, 0, 66);
      const plan = [
        [72, [20, 66, 112, 158]],
        [44, [16, 46, 74, 102, 130, 158]],
        [20, [70, 94, 120, 146, 172]],
        [-14, [122, 146, 168]],
        [58, [9]],
        [32, [9]],
        [82, [90, 170]],
      ];
      hanging(k, { kind: "twist", r: 0.0084, p: 0.044, end: 1.13, plan, parts: false, w: [45, 90, 100, 100, 100, 92, 70] });
    },
  },
  "jumbo-twists": {
    label: "Jumbo twists",
    build(k) {
      k.babyHairs();
      const plan = [
        [58, [34, 84, 132, 168]],
        [24, [64, 98, 130, 162]],
        [-14, [124, 156]],
      ];
      hanging(k, {
        kind: "twist", r: 0.0162, p: 0.07, end: 1.14, plan, front: false,
        after(path, root) {
          if (root.ring !== 0 || root.az > 40) return;
          // The front pair frames the face over the shoulders.
          const front = k.hang(root.d, { az: root.s * 72, to: root.s * 26, end: 1.15, r: 0.015, lift: 0.006, exit: 6 });
          k.cord("twist", 0.0158, front, { p: 0.07, w: [50, 100, 100, 100, 96, 84] });
          return true;
        },
      });
    },
  },
  "passion-twists": {
    label: "Passion twists",
    build(k) {
      sidePart(k, {
        kind: "twist", r: 0.0088, p: 0.037, end: 1.22, jitter: 0.025,
        finish(path) {
          k.cord("twist", 0.0088, k.along(path, 0, 0.72), { p: 0.037, w: [55, 100, 100, 100, 90, 60] });
          k.cord("curl", 0.0058, k.along(path, 0.66, 1), { p: 0.034, h: 0.0072, w: [90, 100, 95, 80, 10] });
        },
      });
    },
  },
  "faux-locs": {
    label: "Faux locs",
    build: (k) => sidePart(k, { kind: "loc", r: 0.0092, end: 1.2, jitter: 0.02, w: [60, 100, 100, 100, 100, 98, 88] }),
  },
  "goddess-locs": {
    label: "Goddess locs",
    build(k) {
      sidePart(k, {
        kind: "loc", r: 0.0088, end: 1.2, tuck: 4, jitter: 0.02,
        finish(path) {
          k.cord("loc", 0.0088, k.along(path, 0, 0.6), { w: [60, 100, 100, 100, 90] });
          k.cord("curl", 0.008, k.along(path, 0.55, 1), { p: 0.078, h: 0.0088, w: [95, 100, 90, 70, 10] });
        },
      });
      tendrils(k, 9, 1.2);
    },
  },
  "butterfly-locs": {
    label: "Butterfly locs",
    build(k) {
      let n = 0;
      sidePart(k, {
        kind: "loc", r: 0.0098, end: 1.235, jitter: 0.025, tuck: 0,
        finish(path) {
          k.cord("loc", 0.0098, path, { b: 15, w: [60, 100, 92, 108, 95, 106, 90, 70] });
          for (const t of n++ % 2 ? [0.42] : [0.3, 0.66]) {
            const p = path[Math.round(t * (path.length - 1))],
              o = norm([p[0], 0, p[2] + 0.02]);
            const side = norm(add(cross(o, [0, 1, 0]), o, k.rand(-0.4, 0.4)));
            k.cord("lock", 0.0021, k.coil(add(p, o, 0.008), o, 1.15, (q) => [0.0105 - 0.003 * q, 0.003 * q], 11, k.rand(0, 6)), { d: 90, c: p, w: [60, 100, 100, 40] });
            k.cord("lock", 0.002, k.coil(add(p, side, 0.009), [0, 1, 0], 0.7, () => [0.009, 0], 8, k.rand(0, 6)), { d: 90, c: p, w: [40, 100, 40] });
          }
        },
      });
    },
  },
  "bantu-knots": {
    label: "Bantu knots",
    build(k) {
      k.babyHairs();
      const spots = [[0, 62], ...both.flatMap((s) => [[s * 50, 46], [s * 92, 22], [s * 118, 56], [s * 152, 24], [s * 154, -16]])];
      for (const [az, el] of spots) {
        const d = D(az, el),
          at = k.head.on(d);
        k.scalp.seeds.push(at);
        const path = k.coil(at, d, 3.1, (t) => [0.0165 * (1 - 0.85 * t ** 1.5), 0.005 + 0.029 * t ** 0.85], 44);
        k.cord("twist", 0.0102, path, { p: 0.052, c: at, w: [80, 100, 100, 95, 88, 66] });
        k.blob(add(at, d, 0.013), 0.0165);
        // Hair drawn up from each section into the knot.
        for (let i = 0; i < 9; i++) {
          const q = (i / 9) * 2 * PI,
            u = norm(cross(d, [0.1, 1, 0.2])),
            v = cross(d, u);
          const rim = norm(add(add(d, u, cos(q) * 0.24), v, sin(q) * 0.24));
          k.cord("lock", 0.0062, [k.head.on(rim, 0.0004), k.head.on(slerp(rim, d, 0.45), 0.0022), add(at, d, 0.007)], { d: 25, w: [35, 90, 70] });
        }
      }
    },
  },
  "bun-chignon": {
    label: "Bun",
    build(k) {
      k.babyHairs();
      const at = gatherAt(k, 180, 62, 0.002),
        axis = outward(at);
      k.slick(at);
      doughnut(k, add(at, axis, -0.006), axis, { R: 0.023, r: 0.039, count: 20 });
      // Two wisps by the ears and one over the bun.
      for (const s of both) {
        const p = k.on(s * 66, 2, 0.001);
        k.cord("lock", 0.0024, k.fall(p, [s * 0.12, -1, 0.25], { end: 1.44, r: 0.004, weight: 0.05 }), { d: 60, w: [60, 100, 80, 10] });
      }
      const c = add(at, axis, 0.028);
      k.cord("lock", 0.0018, k.coil(c, norm([1, 0.2, 0.4]), 0.55, () => [0.0665, 0], 14, 0.4), { d: 70, c, w: [30, 100, 100, 10] });
    },
  },
  "braided-chignon": {
    label: "Braided chignon",
    build(k) {
      k.babyHairs();
      const at = gatherAt(k, 180, 56, 0.004),
        axis = outward(at);
      const starts = [[9, 28], [26, 26], [43, 19], [57, 6], [104, -20], [130, -44], [152, -50], [172, -52]];
      for (const s of both)
        for (const [az, el] of starts) {
          const a = D(s * az, el),
            b = outward(at);
          // Rows keep apart on the way up, then close in on the bun.
          const bow = az < 90 ? norm(add(slerp(a, b, 0.5), [s * 0.16, 0, 0])) : slerp(a, b, 0.5);
          const near = norm(add(slerp(a, b, 0.8), bow, 0.12));
          const path = k.scalpPath([a, bow, near], (t) => 0.0085 * (0.25 + 0.4 * min(1, t * 4)));
          k.scalp.seeds.push(path);
          k.cord("braid", 0.0106, k.thin(path, 0.01), { p: 0.042, w: [50, 100, 100, 100, 90] });
        }
      braidedBun(k, add(at, axis, -0.006), axis, { R: 0.05, r: 0.0225, p: 0.09, turns: 2.9, rise: 1.15 });
    },
  },
  "double-puffs": {
    label: "Double puffs",
    build(k) {
      k.babyHairs();
      centrePart(k, 0, -40);
      for (const s of both) {
        const at = gatherAt(k, s * 102, 44, 0.002),
          axis = norm([s * 0.86, 0.5, -0.12]);
        k.slick(at, { side: s, count: 24 });
        for (let i = 0; i < 12; i++) {
          const q = (i / 12) * 2 * PI,
            u = norm(cross(axis, [0, 1, 0])),
            v = cross(axis, u);
          k.blob(add(add(add(at, axis, 0.006), u, cos(q) * 0.026), v, sin(q) * 0.026), 0.0068, { m: "tie" });
        }
        puff(k, add(at, axis, 0.004), axis, 0.067);
      }
    },
  },
  "space-buns": {
    label: "Space buns",
    build(k) {
      k.babyHairs();
      centrePart(k, 0, -40);
      for (const s of both) {
        const at = gatherAt(k, s * 106, 50, 0.001),
          axis = norm([s * 0.82, 0.58, -0.1]);
        k.slick(at, { side: s, count: 24 });
        doughnut(k, at, axis, { R: 0.02, r: 0.0325, count: 11, turn: 1.9, loops: 24 });
      }
    },
  },
  "low-bun": {
    label: "Low bun",
    build(k) {
      k.babyHairs();
      centrePart(k, 0, 92);
      const at = gatherAt(k, 180, -24, 0.002),
        axis = norm([0, -0.12, -1]);
      k.slick(at, { count: 48, from: 6 });
      braidedBun(k, at, axis, { R: 0.042, r: 0.0215, p: 0.086, turns: 2.7, rise: 0.95 });
    },
  },
  "bubble-ponytail": {
    label: "Bubble ponytail",
    build(k) {
      k.babyHairs();
      const at = gatherAt(k, 180, 60, 0.004),
        axis = norm([0, 0.75, -0.66]);
      k.slick(at);
      k.tie(add(at, axis, 0.003), axis, 0.0135);
      const path = k.fall(add(at, axis, 0.004), norm([0, 0.95, -0.9]), { end: 1.22, r: 0.034, weight: 0.26 });
      const length = path.slice(1).reduce((l, p, i) => l + dist(p, path[i]), 0),
        count = Math.round(length / 0.066);
      const w = Array.from({ length: count * 6 + 1 }, (_, i) =>
        i === count * 6 ? 10 : Math.round((32 + 68 * abs(sin((i / 6) * PI)) ** 0.62) * (1 - 0.18 * (i / (count * 6)))),
      );
      // Guides follow the bubbles so the ties sit in the pinches.
      const at2 = (t) => {
        let goal = t * length;
        for (let i = 1; i < path.length; i++) {
          const l = dist(path[i], path[i - 1]);
          if (goal <= l || i === path.length - 1) return lerp(path[i - 1], path[i], min(1, goal / l));
          goal -= l;
        }
      };
      const even = Array.from({ length: count * 6 + 1 }, (_, i) => at2(i / (count * 6)));
      k.cord("lock", 0.0315, even, { d: 100, w, x: 6, c: add(at, [0, -0.2, 0.08]) });
      for (let n = 0; n < 12; n++) {
        const q = (n / 12) * 2 * PI;
        const line = even.map((p, i) => {
          const t = norm(sub(even[min(i + 1, even.length - 1)], even[max(0, i - 1)])),
            u = [1, 0, 0],
            v = norm(cross(t, u));
          const r = (0.0298 * w[i]) / 100;
          return add(add(p, u, cos(q) * r), v, sin(q) * r);
        });
        k.cord("lock", 0.0078, line, { d: 45, c: add(at, [0, -0.2, 0.08]), w: w.map((x) => Math.round(x * 0.9 + 12)) });
      }
      for (let i = 1; i < count; i++) {
        const t = i / count;
        k.tie(at2(t), norm(sub(at2(min(1, t + 0.02)), at2(t - 0.02))), 0.0122, 0.003);
      }
    },
  },
  "slicked-back": {
    label: "Slicked-back",
    build(k) {
      const at = gatherAt(k, 180, -8, 0.003),
        axis = norm([0, -0.6, -1]);
      k.slick(at, { count: 48 });
      k.tie(add(at, axis, 0.004), axis, 0.0135);
      curlyTail(k, add(at, axis, 0.004), axis, { count: 72, end: 1.315, spread: 1.5, length: 0.24, r: 0.0092, h: 0.009, p: 0.048, weight: 0.17 });
    },
  },
  "flexi-rods": {
    label: "Flexi rods",
    build(k) {
      const rings = [[80, 7], [64, 13], [48, 17], [32, 17], [14, 15], [-6, 13], [-24, 9]];
      for (const [ring, [el, count]] of rings.entries())
        for (let i = 0; i < count; i++) {
          const az = ((i + (ring % 2) * 0.5) / count) * 360,
            a = abs(((az + 540) % 360) - 180),
            s = az > 180 ? -1 : 1;
          if (a < (el > 40 ? 0 : el > 25 ? 8 : el > 5 ? 62 : 100)) continue;
          // Front curls fall to either side of the face.
          const go = a < 92 ? 70 + a * 0.28 + 3 * ring : a;
          const lift = 0.05 - 0.0068 * ring + k.rand(-0.006, 0.006);
          const path = k.hang(D(az, el), {
            az: s * go, end: 1.4 + 0.012 * (ring % 3) + k.rand(-0.025, 0.035) - 0.03 * max(0, a - 110) / 70, r: 0.013, lift, flare: 0.12, exit: 16,
          });
          k.cord("curl", 0.0086, path, {
            p: 0.047 * k.rand(0.9, 1.12), h: 0.0108 * k.rand(0.85, 1.2), f: 0, o: Math.round(k.rand(0, 628)), w: [60, 100, 105, 100, 85, 10],
          });
        }
      // Hair swept from the centre parting covers the front of the scalp, then
      // curls down past the temples.
      for (const s of both) {
        for (let i = 0; i < 8; i++) {
          const el = 29 + i * 7;
          k.cord("lock", 0.0125, k.scalpPath([D(s * 2, el), D(s * (30 + i * 2), 24 + i * 5), D(s * (62 + i * 5), 8 + i * 3)], (t) => 0.003 + 0.011 * sin(t * PI * 0.7) + 0.0012 * (i % 2)), {
            d: 35, w: [45, 95, 100, 90, 50],
          });
        }
        for (let i = 0; i < 8; i++) {
          const path = k.hang(D(s * 3, 31 + i * 7.5), {
            az: s * (51 + i * 5.3), end: 1.425 + 0.012 * (i % 3) + k.rand(-0.02, 0.02), r: 0.012, lift: 0.016 + 0.0042 * i, flare: 0.1, exit: 14, shell: true,
          });
          k.cord("curl", 0.0088, path, {
            p: 0.047 * k.rand(0.9, 1.12), h: 0.0102 * k.rand(0.85, 1.15), f: 12, o: Math.round(k.rand(0, 628)), w: [60, 105, 105, 100, 85, 10],
          });
        }
      }
      // A few short ones drop onto the brow from the parting.
      for (const [az, end] of [[-25, 1.545], [-14, 1.57], [11, 1.58], [21, 1.555], [33, 1.535]]) {
        const from = D(az * 0.5, 52);
        const path = [k.head.shell(from, 0.008), k.head.shell(D(az * 0.8, 40), 0.038), k.head.shell(D(az, 26), 0.039), k.head.shell(D(az * 1.1, 13), 0.027)];
        path.push([path[3][0], end, path[3][2]]);
        k.cord("curl", 0.0074, path, { p: 0.036, h: 0.0084, f: 0, o: Math.round(k.rand(0, 628)), w: [60, 100, 100, 80, 10] });
      }
    },
  },
  "braided-crown": {
    label: "Braided crown",
    build(k) {
      k.babyHairs();
      centrePart(k, 0, -10);
      const ring = [];
      for (let i = 0; i <= 48; i++) {
        const az = (i / 48) * 360 + 180,
          c = cos(az * rad);
        ring.push(D(az, 15 + 37 * c - 4 * cos(2 * az * rad)));
      }
      const path = ring.map((d) => k.head.on(d, 0.0105));
      k.scalp.gather = [{ side: 0, dir: D(0, 89) }];
      k.cord("braid", 0.0225, path, { p: 0.0905, w: [70, 100, 100, 100, 100, 100, 100, 70] });
      for (const s of both) {
        // The crown of the head and the hairline both comb into the braid.
        for (let i = 0; i < 17; i++) {
          const az = 6 + i * 10.4,
            r = D(s * az, 15 + 37 * cos(az * rad) - 4 * cos(2 * az * rad));
          const low = az < 62 ? max(k.head.hairline(az) + 2, 2) : az < 108 ? 3 : max(k.head.hairline(az) + 8, -56);
          for (const [from, w] of [[D(s * az, low), [45, 100, 90]], [D(s * max(3, az * 0.96), 84), [12, 70, 110]]])
            if (dist(from, r) > 0.08)
              k.cord("lock", 0.0092, k.scalpPath([from, slerp(from, r, 0.5), r], 0.0018 + 0.0008 * (i % 2), 0.016), { d: 24, w });
        }
      }
    },
  },
  "ponytail-braid": {
    label: "Classic ponytail braid",
    build(k) {
      const at = gatherAt(k, 180, 59, 0.004),
        axis = norm([0, 0.75, -0.66]);
      k.slick(at);
      k.tie(add(at, axis, 0.003), axis, 0.013);
      const path = k.fall(add(at, axis, 0.002), norm([0, 0.9, -0.9]), { end: 1.27, r: 0.032, weight: 0.28 });
      k.cord("braid", 0.032, path, { p: 0.122, w: [55, 110, 105, 100, 95, 88, 78, 62, 45] });
      k.tuft(path, 0.0135, 0.055);
    },
  },
  "faux-hawk": {
    label: "Faux hawk",
    build(k) {
      const starts = [[24, 25], [38, 23], [52, 15], [60, 4], [100, -2], [112, -22], [126, -42]];
      const ends = [[70, 74], [104, 70], [134, 58], [152, 42], [160, 22], [164, 2], [166, -20]];
      for (const s of both)
        for (const [i, a] of starts.entries()) {
          const mid = angles(slerp(D(...a), D(...ends[i]), 0.5));
          const path = k.scalpPath(mirror(s, [a, mid, ends[i]]), (t) => 0.0062 * (0.25 + 0.4 * min(1, t * 4)));
          k.scalp.seeds.push(path);
          k.cord("braid", 0.0062, k.thin(path, 0.01), { p: 0.028, w: [50, 100, 100, 100, 90] });
        }
      const spine = [];
      for (let el = 30; el <= 222; el += 7.4) spine.push(el);
      for (const [i, el] of spine.entries())
        for (let j = -2; j <= 2; j++) {
          const back = max(0, (el - 110) / 112);
          const at = (el, x) => {
            const base = D(el > 90 ? 180 : 0, el > 90 ? 180 - el : el);
            return norm([sin(x * rad) * 1.15, base[1], base[2]]);
          };
          const x = j * (9 - 3.4 * back) + (i % 2 ? 3 : 0),
            d = at(el, x),
            from = k.head.on(d, 0.001),
            front = el < 56;
          // Each curl springs up, then rolls forward over the brow or back
          // along the crest.
          const roll = norm(add(sub(at(el + 10, x), d).map((v) => (front ? -v : v) * 6), [k.rand(-0.5, 0.5) - 0.12 * j + (front ? -0.35 : 0), 0, 0])),
            size = k.rand(0.85, 1.15) * (1 - 0.3 * back) * (1.12 - 0.09 * j * j) * (el < 40 ? 1.35 : 1);
          const path = [[0, 0], [0.024, 0.002], [0.04, 0.014], [0.043, 0.03], [0.032, 0.046], [0.016, 0.054]].map(([u, v]) => add(add(from, d, u * size), roll, v * size));
          k.cord("curl", 0.0078, path, { p: 0.034 * k.rand(0.9, 1.12), h: 0.0084 * k.rand(0.85, 1.15), f: 0, o: Math.round(k.rand(0, 628)), w: [80, 110, 105, 80, 12] });
        }
    },
  },
  weave: {
    label: "Weave",
    build(k) {
      centrePart(k, 0, 84);
      sheetOfLocks(k, { end: 1.15, r: 0.0145, wave: 0.027, pitch: 0.17, flare: 0.1, w: [25, 85, 100, 105, 100, 85, 55, 5] });
    },
  },
  wig: {
    label: "Wig",
    build(k) {
      sheetOfLocks(k, { end: 1.392, r: 0.0155, wave: 0, flare: 0.14, w: [25, 85, 100, 105, 108, 100, 80, 14], bob: true });
      // A full fringe swept from a point above the left brow.
      for (let i = 0; i < 15; i++) {
        const t = i / 14,
          az = -58 + 112 * t;
        const from = D(-12 + (az + 10) * 0.42, 60),
          low = -11 + 20 * Math.exp(-(((az + 17) / 10) ** 2)) - 14 * (abs(az + 2) / 58) ** 3;
        const mid = D(-8 + (az + 8) * 0.8, 36),
          tip = D(az + (az < -17 ? -4 : 7), low);
        const path = [];
        for (let n = 0; n <= 9; n++) {
          const q = n / 9,
            d = q < 0.5 ? slerp(from, mid, q * 2) : slerp(mid, tip, q * 2 - 1);
          path.push(k.head.shell(d, 0.005 + 0.006 * sin(q * PI * 0.8) + 0.0012 * (i % 3)));
        }
        k.cord("lock", 0.0105 * k.rand(0.9, 1.15), k.smooth(path, 2), { d: 30, w: [40, 90, 105, 105, 90, 6] });
      }
    },
  },
  "drawstring-ponytail": {
    label: "Drawstring ponytail",
    build(k) {
      k.babyHairs();
      const at = gatherAt(k, 180, 34, 0.003),
        axis = norm([0, 0.28, -1]);
      k.slick(at);
      k.tie(add(at, axis, 0.003), axis, 0.016);
      curlyTail(k, add(at, axis, 0.004), axis, { count: 84, end: 1.24, spread: 1.15, length: 0.42, r: 0.0094, h: 0.0098, p: 0.052, weight: 0.15 });
    },
  },
  headwrap: {
    label: "Headwrap",
    wrap: true,
    build: (k) => headwrap(k),
  },
  "boho-braids": {
    label: "Boho braids",
    build(k) {
      k.babyHairs();
      const knot = k.on(180, 2, 0.016);
      const plan = [
        [66, [24, 72, 120, 164]],
        [41, [26, 57, 88, 119, 152]],
        [15, [76, 106, 136, 164]],
        [-14, [122, 138, 154, 171]],
      ];
      hanging(k, {
        kind: "braid", r: 0.0082, p: 0.049, end: 1.13, plan,
        after(path, root) {
          // The sides are drawn back and bound behind the head.
          if (!(root.ring === 1 && root.az > 40 && root.az < 100)) return;
          const a = angles(root.d);
          const band = k.scalpPath(
            [root.d, D(root.s * (a[0] * root.s + 24), root.az < 60 ? 24 : 34), D(root.s * 140, root.az < 60 ? 6 : 13), D(root.s * 178, 2)],
            (t) => 0.004 + 0.016 * t,
          );
          k.cord("braid", 0.0086, k.thin(band, 0.011), { p: 0.049 });
          const tail = k.fall(add(knot, [root.s * 0.006, 0, -0.002]), [root.s * 0.1, -1, -0.3], { end: 1.13, r: 0.016 });
          k.cord("braid", 0.0082, tail, { p: 0.049, w: [90, 100, 100, 95, 80] });
          return true;
        },
      });
      k.tie(knot, [0, 1, 0], 0.0145, 0.005);
      tendrils(k, 14, 1.15);
    },
  },
};

// Fine sun-lightened curls between the braids or locs.
function tendrils(k, count, end) {
  for (let i = 0; i < count; i++) {
    const s = i % 2 ? 1 : -1,
      f = Math.floor(i / 2) / Math.max(1, Math.ceil(count / 2) - 1);
    const az = i < 2 ? 60 : 98 + f * 78;
    const path = k.hang(D(s * az, i < 2 ? 8 : 12), {
      az: s * az, to: s * (i < 2 ? 30 : 130 + f * 46), end: end + k.rand(-0.02, 0.06), r: 0.005, lift: i < 2 ? 0.008 : 0.021, flare: 0.06,
    });
    k.cord("curl", 0.0029, path, { p: 0.058, h: 0.0095, f: 10, o: Math.round(k.rand(0, 628)), m: "light", w: [40, 100, 100, 90, 70, 8] });
  }
}
// Side-parted styles: the heavy side sweeps across the brow and tucks back.
function sidePart(k, { kind, r, p, end, jitter = 0.01, w, finish, tuck = 1 }) {
  k.babyHairs();
  centrePart(k, 24, 60);
  const done = (path) => (finish ? finish(path) : k.cord(kind, r, path, { p, w: w ?? [55, 100, 100, 100, 100, 94, 78] }));
  const plan = r > 0.0085
    ? [[64, [30, 90, 150]], [36, [34, 64, 96, 128, 160]], [8, [84, 116, 148, 174]], [-18, [132, 164]], [80, [40, 110, 170]]]
    : [[66, [24, 72, 120, 164]], [41, [28, 54, 80, 106, 132, 158]], [15, [74, 98, 124, 150, 174]], [-14, [122, 146, 168]], [80, [40, 110, 170]]];
  hanging(k, {
    kind, r, p, end, jitter, tilt: 24, plan, parts: false,
    after(path) {
      done(path);
      return true;
    },
  });
  // Two more frame the face in front of each shoulder.
  for (const s of both) {
    const path = k.hang(D(s * 58, 14), { az: s * 72, to: s * 31, end: end + 0.02, r, lift: r * 0.8, exit: 2 });
    done(path);
  }
  const step = r > 0.0095 ? 11 : 9;
  for (let i = 0; i < 2; i++) {
    const path = k.hang(D(25 + 4 * i, 36 + 14 * i), { az: 74 + 20 * i, to: 34 + 92 * i, end: end + 0.015, r, lift: r * 0.9, exit: 4 });
    done(path);
  }
  for (let i = 0; i < tuck + 2; i++) {
    const e = step * i;
    const path = [D(17, 34 + e), D(-14, 34 + e), D(-46, 19 + e), D(-80, 3 + e * 0.8), D(-110, -6 + e * 0.7)];
    const line = k.scalpPath(path, (t) => r * (0.8 + 2.4 * sin(min(1, t * 1.15) * PI * 0.5)) + 0.004 * sin(t * PI));
    const drop = k.fall(line.at(-1), [-0.4, -0.6, -0.8], { end: end + 0.03, r, weight: 0.2 });
    const full = k.thin(k.smooth([...line, ...drop.slice(1)], 2), 0.012);
    done(full);
  }
}
// Straight or waved hair in overlapping layers.
function sheetOfLocks(k, { end, r, wave, pitch = 1, flare, w, bob }) {
  for (const s of both)
    for (let i = 0; i < 9; i++) {
      const el = 31 + i * 6.6,
        go = 58 + i * 5.5;
      const path = k.hang(D(s * 5, el), {
        az: s * go, to: s * (bob ? go : 30 + i * 3), end: end + 0.03 - 0.002 * i + k.rand(-0.012, 0.012), r: 0.005,
        lift: 0.011 + 0.0013 * i + 0.0015 * (i % 2), flare: flare * 0.7, exit: 12, shell: true,
        wave: wave ? [wave, pitch, s * (i * 0.5) + k.rand(-0.4, 0.4)] : undefined,
      });
      k.cord("lock", r * k.rand(0.85, 1.05), path, { d: 30, w });
    }
  const plan = [
    [-12, 9, 108], [10, 11, 84], [32, 12, 52], [54, 12, 16], [74, 11, 8],
  ];
  for (const [layer, [el, count, first]] of plan.entries())
    for (const s of both)
      for (let i = 0; i < count; i++) {
        const az = first + ((i + 0.5) / count) * (180 - first);
        const front = layer > 1 && i < (bob ? 1 : 2);
        const h = layer < 2 ? az : front ? 66 + 12 * i + 5 * (4 - layer) : 92 + ((az - first) / (180 - first)) * 88;
        const path = k.hang(D(s * az, el), {
          az: s * h,
          to: s * (bob ? h : front ? 40 + 8 * i : 134 + (h - 92) * 0.52),
          end: end + k.rand(-0.015, 0.015) + (front ? 0.02 : 0) + 0.006 * (4 - layer),
          r: 0.005, lift: 0.0035 + 0.0042 * layer + 0.0015 * (i % 2), flare: flare * (0.5 + 0.14 * layer), exit: front ? 12 : 0,
          wave: wave ? [wave, pitch, s * (i * 0.55 + layer) + k.rand(-0.4, 0.4)] : undefined,
          shell: front,
        });
        if (bob) {
          // Bob ends turn under.
          const n = path.length;
          for (let j = n - 4; j < n; j++) {
            const t = (j - n + 5) / 4,
              p = path[j];
            path[j] = k.out([p[0] * (1 - 0.1 * t * t), p[1], (p[2] + 0.02) * (1 - 0.1 * t * t) - 0.02], 0.004);
          }
        }
        k.cord("lock", r * k.rand(0.9, 1.15), path, { d: 30, w });
      }
}

function headwrap(k) {
  const cols = 73,
    rows = 22,
    points = [];
  const edge = (az) => {
    const a = abs(((az + 540) % 360) - 180);
    const stops = [[0, 31], [20, 29], [42, 17], [60, 3], [80, -9], [104, -20], [135, -35], [180, -44]];
    const i = stops.findIndex(([x]) => x >= a),
      [p, q] = [stops[max(0, i - 1)], stops[max(0, i)]];
    return p[1] + ((q[1] - p[1]) * (a - p[0])) / (q[0] - p[0] || 1);
  };
  const top = D(0, 78);
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i < cols; i++) {
      const az = ((i % (cols - 1)) / (cols - 1)) * 360 + 180,
        t = j / rows;
      const d = slerp(D(az, edge(az)), top, t),
        back = max(0, -d[2]);
      // Folds fan out from the knot above the brow.
      const fold = sin((az - 180) * rad * 8 + t * 6) * 0.0036 * sin(min(1, t * 1.6 + 0.12) * PI);
      const lift = 0.008 + 0.014 * sin(min(1, t * 2) * PI * 0.5) + 0.03 * back * sin(t * PI) ** 0.8 + fold;
      points.push(j ? k.head.on(d, lift) : k.head.on(d, 0.0015));
    }
  k.cords.push({ k: "sheet", m: "wrap", n: cols, a: points.flat().map((v) => Math.round(v * 1e4)) });
  // Wrapped bands along the edge and a twisted knot on top.
  for (const [n, up] of [5, 12].entries()) {
    const ring = [];
    for (let i = 0; i <= 44; i++) {
      const az = (i / 44) * 360 + 180;
      ring.push(k.head.on(slerp(D(az, edge(az)), top, up / 100 + 0.05 * (1 - cos(az * rad)) * n), 0.013 + 0.004 * n));
    }
    k.cord("lock", 0.0155, ring, { d: 45, m: "wrap" });
  }
  const at = k.on(0, 55, 0.024),
    axis = norm([0, 0.83, 0.56]);
  k.cord("lock", 0.0205, k.coil(at, axis, 1.02, () => [0.03, 0.002], 22), { d: 85, m: "wrap", c: at });
  k.cord("lock", 0.0185, k.coil(at, axis, 1.3, (t) => [0.021 - 0.013 * t, 0.021 + 0.01 * t], 22, 2), { d: 85, m: "wrap", c: at, w: [50, 100, 100, 90, 50] });
  k.cord("lock", 0.0165, [k.on(-34, 36, 0.016), k.on(-17, 44, 0.036), k.on(0, 46, 0.05), k.on(17, 50, 0.044), k.on(36, 44, 0.02)], { d: 60, m: "wrap", w: [40, 95, 100, 95, 40] });
  k.blob(add(at, axis, 0.006), 0.029, { m: "wrap" });
}
