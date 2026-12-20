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
// More shape kits for the larger arsenal.
const { PI, sin, cos, max, min } = Math;
// An axis-aligned block.
const cube = (mesh, color, [x0, x1], [y0, y1], [z0, z1]) =>
  loft(mesh, [y0, y1].map((y) => [V(x1, y, z0), V(x1, y, z1), V(x0, y, z1), V(x0, y, z0)]), color);
// A round section along +X: rows are [x, radius across Z, radius across Y].
const xround = (mesh, color, y, rows, n = 12, z = 0) =>
  loft(mesh, rows.map(([x, r, ry = r]) => ring(0, ry, r, n).map((p) => V(x, y - p.x, z + p.z))), color, true);
// A single-edged blade along +Y: rows are [y, edge x, spine x, thickness]. The edge faces +X.
const edged = (mesh, color, rows) =>
  loft(
    mesh,
    rows.map(([y, f, b, d]) => {
      const m = b + (f - b) * 0.38;
      return [V(f, y, 0), V(m, y, d), V(b, y, 0.75 * d), V(b, y, -0.75 * d), V(m, y, -d)];
    }),
    color,
  );
// A flat piece lofted along X: rows are [x, bottom y, top y, half thickness].
const fin = (mesh, color, rows, z = 0) =>
  loft(mesh, rows.map(([x, y0, y1, d]) => [V(x, y0, z - d), V(x, y0, z + d), V(x, y1, z + d), V(x, y1, z - d)]), color);
// A ring in the XY plane with a hole along Z.
function hoop(mesh, color, c, R, r, N = 16, n = 8) {
  const rings = [];
  for (let k = 0; k <= N; k++) {
    const t = (2 * PI * k) / N;
    const dir = V(cos(t), sin(t), 0);
    rings.push(
      Array.from({ length: n }, (_, i) => {
        const u = (2 * PI * i) / n;
        return c.clone().addScaledVector(dir, R + r * cos(u)).add(V(0, 0, r * sin(u)));
      }),
    );
  }
  loft(mesh, rings, color, true);
}
// The pistol's stock and trigger, shared by every one-handed gun.
const gunGrip = (m, color) =>
  loft(
    m,
    [[-0.068, -0.026, 0.012], [-0.062, -0.028, 0.014], [0.03, -0.017, 0.015]].map(([y, x0, x1]) => [
      V(x1, y, -0.0085),
      V(x1, y, 0.011),
      V(x0, y, 0.011),
      V(x0, y, -0.0085),
    ]),
    color,
  );
const trigger = (m, frame, accent) => {
  box(m, accent, [0.034, 0.039], [0.01, 0.03], 0.003);
  box(m, frame, [0.06, 0.065], [0.001, 0.03], 0.005);
  box(m, frame, [0.016, 0.065], [-0.003, 0.002], 0.005);
};
const gun = (colors, build, glow) => ({
  grip: "trigger",
  handle: shapes.pistol.handle,
  thumb: shapes.pistol.thumb,
  colors,
  ...(glow ? { glow } : {}),
  build,
});
// Colour 0 is the blade, 1 the fittings, 2 the grip and 3 its wrap.
function katana(colors, glow, length = 0.68, short = false) {
  const k = length / 0.68;
  return {
    grip: "hold",
    handle: [[0, 0, 0.0125]],
    colors,
    ...(glow ? { glow } : {}),
    build(m) {
      const [lo, hi] = short ? [-0.058, 0.05] : [-0.112, 0.068];
      round(m, 2, [[lo, 0.0112, 0.0096], [(lo + hi) / 2, 0.0126, 0.0106], [hi, 0.0128, 0.0108]]);
      for (let y = lo + 0.012; y < hi - 0.006; y += 0.022)
        round(m, 3, [[y - 0.0035, 0.0134, 0.0113], [y, 0.0137, 0.0116], [y + 0.0035, 0.0134, 0.0113]]);
      round(m, 1, [[lo - 0.01, 0.006, 0.005], [lo - 0.006, 0.0118, 0.0102], [lo + 0.002, 0.0118, 0.0102]]);
      const guard = short ? 0.021 : 0.034;
      round(m, 1, [[hi, guard, guard * 0.88], [hi + 0.008, guard, guard * 0.88]], 16);
      const y0 = hi + 0.008;
      edged(m, 1, [[y0, 0.019, -0.014, 0.0068], [y0 + 0.016, 0.018, -0.013, 0.0062]]);
      const rows = [0, 0.3, 0.6, 0.85, 0.94, 1].map((t) => {
        const shift = -(short ? 0.006 : 0.048) * k * t * t;
        const y = y0 + 0.016 + (length - 0.016) * t;
        if (t === 1) return [y, shift - 0.006, shift - 0.006, 0];
        if (t > 0.9) return [y, shift + 0.011, shift - 0.008, 0.0028];
        return [y, shift + 0.016 * (1 - 0.22 * t), shift - 0.012 * (1 - 0.18 * t), 0.0044 * (1 - 0.3 * t)];
      });
      edged(m, 0, rows);
    },
  };
}
function glaive(colors, drake) {
  return {
    grip: "hold",
    handle: [[0, 0, 0.0112]],
    colors,
    build(m) {
      round(m, 0, [[-0.55, 0.0105], [0.78, 0.0115]], 10);
      for (const y of [-0.06, -0.02, 0.02, 0.06]) round(m, 3, [[y - 0.012, 0.0122], [y + 0.012, 0.0122]], 10);
      round(m, 2, [[-0.59, 0.0], [-0.575, 0.0135], [-0.55, 0.0135]], 10);
      round(m, 2, [[0.75, 0.0145], [0.762, 0.017], [0.79, 0.017], [0.8, 0.0135]], 10);
      const wide = drake ? 0.056 : 0.042;
      edged(
        m,
        1,
        [0, 0.15, 0.35, 0.55, 0.75, 0.9, 1].map((t) => {
          const shift = -0.06 * t * t,
            y = 0.8 + 0.46 * t;
          if (t === 1) return [y, shift - 0.004, shift - 0.004, 0];
          return [y, shift + 0.008 + wide * sin(PI * min(1, 0.2 + t * 0.95)), shift - 0.012, 0.0045 * (1 - 0.4 * t)];
        }),
      );
      // A hook off the back of the blade.
      fin(m, drake ? 4 : 2, [[-0.01, 0.84, 0.875, 0.0035], [-0.045, 0.856, 0.872, 0.002], [-0.065, 0.868, 0.871, 0.0004]]);
      if (drake) {
        // Spines down the back, and a fang guard over the collar.
        for (let i = 0; i < 4; i++) {
          const t = 0.2 + 0.18 * i,
            y = 0.8 + 0.46 * t;
          fin(m, 4, [[-0.011 - 0.06 * t * t, y, y + 0.034, 0.003], [-0.036 - 0.06 * t * t, y + 0.025, y + 0.032, 0.0005]]);
        }
        for (const s of [1, -1])
          fin(m, 3, [[0, 0.77, 0.8, 0.004], [0.03 * s, 0.775, 0.79, 0.003], [0.048 * s, 0.79, 0.792, 0.0005]]);
      } else round(m, 4, [[0.795, 0.0172], [0.803, 0.0172]], 10);
    },
  };
}

Object.assign(shapes, {
  katana: katana(["#dfe5ee", "#c9ced6", "#1f1d24", "#e8e3d8"]),
  "plasma-katana": katana(["#5fe8ff", "#3b4049", "#15161a", "#2a6f8a"], [0]),
  "energy-katana": katana(["#c27bff", "#2a2240", "#17141f", "#7a46c8"], [0]),
  tanto: katana(["#dfe5ee", "#2a2240", "#17141f", "#7a46c8"], null, 0.19, true),
  kunai: {
    grip: "hold",
    handle: [[0, 0, 0.0085]],
    colors: ["#3a3e46", "#8b939f", "#2a2420", "#c9a24a"],
    build(m) {
      round(m, 2, [[-0.05, 0.0085], [0.04, 0.0085]], 10);
      for (let y = -0.044; y < 0.04; y += 0.014) round(m, 2, [[y, 0.0094], [y + 0.006, 0.0094]], 10);
      hoop(m, 0, V(0, -0.07, 0), 0.0155, 0.0032);
      round(m, 0, [[-0.058, 0.0045], [-0.05, 0.0062]], 8);
      round(m, 0, [[0.04, 0.009], [0.046, 0.0115], [0.052, 0.009]], 10);
      blade(m, 1, [[0.05, 0.009, 0.0042], [0.1, 0.022, 0.0046], [0.15, 0.016, 0.0036], [0.208, 0, 0]]);
    },
  },
  "hunting-knife": {
    grip: "hold",
    handle: [[0, 0, 0.0118]],
    colors: ["#c9ced6", "#5a3622", "#c9a24a", "#2b2522"],
    build(m) {
      round(m, 1, [[-0.056, 0.0108, 0.0088], [-0.03, 0.0126, 0.0099], [0.02, 0.0121, 0.0095], [0.046, 0.0114, 0.009]]);
      round(m, 3, [[-0.058, 0.0112, 0.009], [-0.054, 0.0112, 0.009]]);
      round(m, 2, [[-0.07, 0.006, 0.005], [-0.066, 0.0118, 0.0094], [-0.058, 0.0114, 0.009]]);
      cube(m, 2, [-0.02, 0.028], [0.046, 0.055], [-0.0075, 0.0075]);
      edged(m, 0, [
        [0.055, 0.017, -0.011, 0.0036],
        [0.12, 0.019, -0.012, 0.0036],
        [0.19, 0.017, -0.01, 0.003],
        [0.228, 0.012, -0.001, 0.0022],
        [0.258, 0.004, 0.004, 0],
      ]);
    },
  },
  cleaver: {
    grip: "hold",
    handle: [[0, 0, 0.0125]],
    colors: ["#8a929e", "#2f3238", "#ff7a2f", "#4b4f57", "#c8ced8"],
    glow: [2],
    build(m) {
      round(m, 1, [[-0.066, 0.0118], [0.062, 0.0128]], 10);
      for (const y of [-0.04, -0.01, 0.02, 0.05]) round(m, 3, [[y - 0.004, 0.0136], [y + 0.004, 0.0136]], 10);
      round(m, 3, [[-0.08, 0.006], [-0.074, 0.0135], [-0.066, 0.0135]], 10);
      const rows = [[0.062, 0.078, -0.026], [0.36, 0.094, -0.026], [0.43, 0.094, 0.03]];
      loft(
        m,
        rows.map(([y, f, b]) => [V(f, y, 0), V(f - 0.014, y, 0.0042), V(b, y, 0.0042), V(b, y, -0.0042), V(f - 0.014, y, -0.0042)]),
        0,
      );
      loft(m, rows.map(([y, f]) => [V(f + 0.004, y, 0), V(f - 0.005, y, 0.0016), V(f - 0.005, y, -0.0016)]), 2);
      cube(m, 3, [-0.032, -0.016], [0.062, 0.37], [-0.0062, 0.0062]);
      cube(m, 4, [-0.012, 0.03], [0.07, 0.092], [-0.0052, 0.0052]);
    },
  },
  greatsword: {
    grip: "hold",
    handle: [[0, 0, 0.0132]],
    colors: ["#b9c1cc", "#2b2d33", "#a06bff", "#4a3a52", "#7a808c"],
    glow: [2],
    build(m) {
      round(m, 3, [[-0.17, 0.0122], [0.07, 0.0136]], 10);
      for (let y = -0.15; y < 0.06; y += 0.03) round(m, 1, [[y, 0.0142], [y + 0.006, 0.0142]], 10);
      round(m, 1, [[-0.19, 0.008], [-0.183, 0.021], [-0.17, 0.018]], 10);
      loft(
        m,
        [[-0.125, 0.007, 0.009], [-0.06, 0.009, 0.011], [0, 0.015, 0.015], [0.06, 0.009, 0.011], [0.125, 0.007, 0.009]].map(([x, h, d]) => {
          const y = 0.082 + 0.9 * x * x;
          return [V(x, y - h, d), V(x, y - h, -d), V(x, y + h, -d), V(x, y + h, d)];
        }),
        1,
      );
      // Saw teeth up both edges, then a long point.
      const rows = [];
      for (let i = 0; i <= 44; i++) {
        const t = i / 44,
          y = 0.095 + 0.86 * t;
        const tooth = t < 0.82 && i % 2 ? 0.009 : 0;
        const w = t > 0.88 ? 0.034 * ((1 - t) / 0.12) : 0.038 * (1 - 0.12 * t) + tooth;
        rows.push([y, w, t > 0.97 ? 0.002 : 0.0066]);
      }
      blade(m, 0, rows);
      cube(m, 2, [-0.0065, 0.0065], [0.12, 0.8], [0.0052, 0.0074]);
      cube(m, 2, [-0.0065, 0.0065], [0.12, 0.8], [-0.0074, -0.0052]);
    },
  },
  glaive: glaive(["#2c2a33", "#d3d9e2", "#8c94a3", "#9c2f3d", "#c9a24a"]),
  "drake-glaive": glaive(["#1d1316", "#d9c59b", "#5c1f26", "#a8322f", "#e3c28f"], true),
  battleaxe: {
    grip: "hold",
    handle: [[0, 0, 0.012]],
    colors: ["#5a3a22", "#aeb6c2", "#3a3d44", "#c9a24a"],
    build(m) {
      round(m, 0, [[-0.2, 0.0115], [0, 0.012], [0.43, 0.0125]], 10);
      for (const y of [-0.08, 0.08, 0.3]) round(m, 2, [[y - 0.008, 0.0135], [y + 0.008, 0.0135]], 10);
      round(m, 2, [[-0.235, 0], [-0.215, 0.0145], [-0.2, 0.0145]], 8);
      for (const s of [1, -1])
        fin(m, 1, [
          [0.014 * s, 0.36, 0.42, 0.009],
          [0.05 * s, 0.345, 0.435, 0.0065],
          [0.1 * s, 0.3, 0.47, 0.004],
          [0.132 * s, 0.268, 0.502, 0.0014],
          [0.14 * s, 0.276, 0.494, 0.0003],
        ]);
      cube(m, 2, [-0.02, 0.02], [0.35, 0.43], [-0.016, 0.016]);
      cube(m, 3, [-0.021, 0.021], [0.384, 0.396], [-0.0168, 0.0168]);
      round(m, 2, [[0.43, 0.012], [0.5, 0]], 6);
    },
  },
  baton: {
    grip: "hold",
    handle: [[0, 0, 0.0135]],
    colors: ["#22252b", "#6f7889", "#4fc3ff", "#e8ecf2"],
    glow: [2],
    build(m) {
      round(m, 0, [[-0.075, 0.012], [-0.068, 0.0135], [0.06, 0.0135], [0.07, 0.012]], 12);
      for (let y = -0.05; y < 0.06; y += 0.025) round(m, 1, [[y - 0.002, 0.0142], [y + 0.002, 0.0142]], 12);
      round(m, 1, [[-0.086, 0.006], [-0.081, 0.0132], [-0.072, 0.0132]], 12);
      round(m, 1, [[0.07, 0.016], [0.082, 0.016]], 12);
      round(m, 1, [[0.082, 0.0086], [0.42, 0.0086]], 10);
      for (const y of [0.18, 0.26, 0.34]) round(m, 2, [[y, 0.0099], [y + 0.012, 0.0099]], 10);
      round(m, 3, [[0.42, 0.0106], [0.44, 0.0106], [0.448, 0.006]], 10);
      for (const s of [1, -1]) cube(m, 2, s > 0 ? [0.003, 0.0075] : [-0.0075, -0.003], [0.44, 0.466], [-0.002, 0.002]);
    },
  },
  stake: {
    grip: "hold",
    handle: [[0, 0, 0.013]],
    colors: ["#8a5a33", "#cfd6e0", "#4a2f1c", "#b07a48"],
    build(m) {
      round(m, 0, [[-0.098, 0.0105], [-0.09, 0.0135], [0.06, 0.0128], [0.16, 0.0082], [0.235, 0]], 8);
      for (const y of [-0.06, -0.03, 0, 0.03]) round(m, 2, [[y - 0.006, 0.0138], [y + 0.006, 0.0138]], 8);
      round(m, 1, [[0.062, 0.0134], [0.072, 0.0131]], 8);
      round(m, 1, [[-0.108, 0.006], [-0.103, 0.0138], [-0.094, 0.0138]], 8);
    },
  },
  shuriken: {
    grip: "hold",
    handle: [[0, 0, 0.0065]],
    colors: ["#4a4f59", "#9aa3b0", "#2a2c31"],
    build(m) {
      // Pinched by its lowest point, which tucks into the top of the fist.
      const star = (s, z) =>
        Array.from({ length: 8 }, (_, i) => {
          const a = (PI * i) / 4,
            r = (i % 2 ? 0.012 : 0.05) * s;
          return V(r * sin(a), 0.066 + r * cos(a), z);
        });
      loft(m, [star(0.25, 0.0055), star(1, 0.0012), star(1, -0.0012), star(0.25, -0.0055)], 1);
      const hub = (z) => Array.from({ length: 12 }, (_, i) => V(0.012 * cos((PI * i) / 6), 0.066 + 0.012 * sin((PI * i) / 6), z));
      loft(m, [hub(0.0065), hub(-0.0065)], 0);
    },
  },
  "burst-pistol": gun(
    ["#25262d", "#4a4f5c", "#16161a", "#c8ced8", "#e0313f"],
    (m) => {
      gunGrip(m, 2);
      box(m, 1, [-0.03, 0.12], [0.028, 0.046], 0.0115);
      cube(m, 0, [-0.04, 0.148], [0.044, 0.074], [-0.014, 0.014]);
      cube(m, 0, [0.148, 0.17], [0.048, 0.07], [-0.011, 0.011]);
      xround(m, 3, 0.058, [[0.168, 0.0066], [0.18, 0.0066]], 10);
      for (const z of [[0.0136, 0.0152], [-0.0152, -0.0136]]) cube(m, 4, [-0.02, 0.13], [0.056, 0.061], z);
      box(m, 0, [-0.036, -0.026], [0.074, 0.08], 0.006);
      cube(m, 1, [0.07, 0.12], [0.02, 0.029], [-0.008, 0.008]);
      trigger(m, 1, 4);
    },
    [4],
  ),
  revolver: gun(["#2b2d33", "#8a919e", "#5a3622", "#c9a24a"], (m) => {
    gunGrip(m, 2);
    cube(m, 0, [-0.03, 0.055], [0.028, 0.068], [-0.011, 0.011]);
    xround(m, 1, 0.052, [[0.002, 0.0172], [0.006, 0.0192], [0.044, 0.0192], [0.048, 0.0172]], 8);
    xround(m, 0, 0.06, [[0.048, 0.0086], [0.2, 0.0086]], 10);
    cube(m, 0, [0.05, 0.2], [0.065, 0.072], [-0.0042, 0.0042]);
    cube(m, 0, [0.19, 0.198], [0.071, 0.079], [-0.0022, 0.0022]);
    xround(m, 1, 0.045, [[0.05, 0.0036], [0.16, 0.0036]], 6);
    cube(m, 0, [-0.044, -0.028], [0.06, 0.079], [-0.0042, 0.0042]);
    trigger(m, 0, 3);
  }),
  smg: gun(["#2a2b30", "#55585f", "#1a1a1d", "#b08a4a", "#c43b3b"], (m) => {
    gunGrip(m, 2);
    cube(m, 0, [-0.09, 0.15], [0.03, 0.074], [-0.013, 0.013]);
    cube(m, 1, [-0.06, 0.12], [0.074, 0.081], [-0.006, 0.006]);
    xround(m, 1, 0.052, [[0.15, 0.014], [0.21, 0.014]], 10);
    xround(m, 0, 0.052, [[0.21, 0.0092], [0.236, 0.0092]], 8);
    cube(m, 2, [0.072, 0.096], [-0.076, 0.03], [-0.009, 0.009]);
    for (const z of [[0.008, 0.012], [-0.012, -0.008]]) cube(m, 1, [-0.2, -0.09], [0.034, 0.041], z);
    cube(m, 2, [-0.212, -0.198], [0.004, 0.064], [-0.014, 0.014]);
    cube(m, 4, [0.02, 0.06], [0.058, 0.068], [0.0128, 0.0142]);
    trigger(m, 1, 1);
  }),
  "rail-rifle": gun(
    ["#5d6470", "#e0b52c", "#2a2d33", "#9aa3b0", "#5fd2ff", "#1b1d21"],
    (m) => {
      gunGrip(m, 2);
      cube(m, 0, [-0.26, 0.2], [0.036, 0.09], [-0.018, 0.018]);
      cube(m, 2, [-0.3, -0.26], [0.004, 0.1], [-0.019, 0.019]);
      for (const z of [[0.0178, 0.0194], [-0.0194, -0.0178]]) cube(m, 1, [-0.2, -0.05], [0.052, 0.076], z);
      cube(m, 3, [0.2, 0.62], [0.04, 0.052], [-0.012, 0.012]);
      cube(m, 3, [0.2, 0.62], [0.078, 0.09], [-0.012, 0.012]);
      for (let x = 0.24; x < 0.6; x += 0.06) cube(m, 4, [x, x + 0.02], [0.052, 0.078], [-0.0085, 0.0085]);
      cube(m, 0, [0.6, 0.64], [0.036, 0.094], [-0.016, 0.016]);
      xround(m, 5, 0.112, [[0, 0.014], [0.012, 0.012], [0.12, 0.012], [0.135, 0.015]], 10);
      for (const x of [0.03, 0.1]) cube(m, 5, [x, x + 0.01], [0.09, 0.104], [-0.004, 0.004]);
      cube(m, 1, [-0.13, -0.06], [0.09, 0.11], [-0.012, 0.012]);
      trigger(m, 3, 1);
    },
    [4],
  ),
  blunderbuss: gun(["#6b3f22", "#c79a45", "#24160d", "#d8c39a", "#cfd6e0"], (m) => {
    gunGrip(m, 0);
    loft(
      m,
      [[-0.02, 0.022, 0.07, 0.013], [-0.17, 0.0, 0.075, 0.015], [-0.3, -0.02, 0.082, 0.017]].map(([x, y0, y1, z]) => [
        V(x, y0, -z),
        V(x, y0, z),
        V(x, y1, z),
        V(x, y1, -z),
      ]),
      0,
    );
    cube(m, 1, [-0.03, 0.04], [0.044, 0.07], [-0.0136, 0.0136]);
    cube(m, 2, [-0.04, -0.026], [0.066, 0.086], [-0.004, 0.004]);
    cube(m, 0, [0.04, 0.22], [0.04, 0.054], [-0.012, 0.012]);
    xround(m, 1, 0.064, [[0, 0.014], [0.25, 0.013], [0.35, 0.018], [0.405, 0.03], [0.42, 0.036], [0.43, 0.034]], 12);
    xround(m, 2, 0.064, [[0.429, 0.029], [0.4315, 0.029]], 12);
    for (const x of [0.1, 0.2]) xround(m, 1, 0.064, [[x, 0.0158], [x + 0.01, 0.0158]], 12);
    for (const [dy, z] of [[0.013, 0], [-0.008, 0.011], [-0.008, -0.011]]) {
      xround(m, 3, 0.064 + dy, [[0.4, 0.0062], [0.455, 0.0055]], 6, z);
      xround(m, 4, 0.064 + dy, [[0.455, 0.0058], [0.49, 0]], 6, z);
    }
    trigger(m, 1, 1);
  }),
  // A katar frame: the fist closes on a bar and three blades jut past the knuckles.
  claws: {
    grip: "hold",
    handle: [[0, 0, 0.011]],
    colors: ["#3d4049", "#c8ced8", "#2a2420", "#8b939f"],
    build(m) {
      round(m, 2, [[-0.062, 0.011], [0, 0.011], [0.062, 0.011]], 10);
      for (const y of [[0.05, 0.062], [-0.062, -0.05]]) cube(m, 0, [-0.1, 0.045], y, [-0.008, 0.008]);
      cube(m, 0, [0.03, 0.046], [-0.062, 0.062], [-0.011, 0.011]);
      for (const y of [-0.034, 0, 0.034])
        loft(
          m,
          [[0.046, 0.011, 0.0032], [0.1, 0.009, 0.0026], [0.15, 0.005, 0.0018], [0.182, 0, 0]].map(([x, h, w]) => {
            const t = (x - 0.046) / 0.136,
              zc = -0.032 * t * t;
            return [V(x, y + w, zc), V(x, y, zc + h), V(x, y - w, zc), V(x, y, zc - h)];
          }),
          1,
        );
    },
  },
  // Strapped along the forearm like the shield, with a stake past the fist.
  "stake-gauntlet": {
    grip: "hold",
    handle: [[0, 0, 0.0105]],
    colors: ["#2a2b31", "#8a1f24", "#cfd6e0", "#8a5a33", "#5a5f6b"],
    build(m) {
      round(m, 4, [[-0.056, 0.0105], [0, 0.0105], [0.056, 0.0105]], 10);
      for (const y of [-0.05, 0.05]) cube(m, 0, [-0.008, 0.008], [y - 0.005, y + 0.005], [0, 0.05]);
      xround(m, 0, 0, [[-0.24, 0.018], [-0.2, 0.024], [0.04, 0.024], [0.05, 0.02]], 8, 0.062);
      for (const x of [-0.15, -0.03]) xround(m, 1, 0, [[x, 0.0248], [x + 0.02, 0.0248]], 8, 0.062);
      xround(m, 3, 0, [[0.04, 0.009], [0.13, 0.008]], 8, 0.062);
      xround(m, 2, 0, [[0.13, 0.0092], [0.178, 0]], 8, 0.062);
    },
  },
  // An armoured shell that closes over the whole fist, with a forearm cuff.
  "exo-gauntlet": {
    grip: "hold",
    handle: [[0, 0, 0.0105]],
    colors: ["#e07a1f", "#4a4f45", "#2b2d31", "#c9ced6", "#ffcf4a"],
    glow: [4],
    build(m) {
      round(m, 2, [[-0.045, 0.0105], [0, 0.0105], [0.045, 0.0105]], 10);
      xround(m, 0, 0, [[-0.08, 0.044, 0.05], [-0.06, 0.049, 0.057], [0.03, 0.05, 0.059], [0.058, 0.042, 0.051], [0.068, 0.031, 0.04]], 8, 0.004);
      for (const y of [-0.036, -0.012, 0.012, 0.036]) cube(m, 2, [0.058, 0.072], [y - 0.009, y + 0.009], [-0.006, 0.028]);
      xround(m, 1, 0, [[-0.078, 0.046, 0.053], [-0.25, 0.051, 0.059]], 8, 0.004);
      for (const y of [0.042, -0.042]) xround(m, 3, y, [[-0.24, 0.0065], [-0.06, 0.0065]], 6, 0.054);
      cube(m, 4, [-0.2, -0.12], [-0.012, 0.012], [0.052, 0.0585]);
    },
  },
});

export function weaponMesh(id) {
  const mesh = { pos: [], normal: [], uv: [], index: [] };
  shapes[id].build(mesh);
  return mesh;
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

// The colour strip for the emissive map: glowing colours, black elsewhere.
export const glowColors = (shape) =>
  Array.from({ length: 8 }, (_, i) => (shape.glow?.includes(i) ? shape.colors[i] : "#000000"));
export const weaponShape = (id) => shapes[id];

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
  const gray = ["Manga", "Noir", "Clay"].includes(p.shading?.preset);
  const sampler =
    (doc.samplers ??= []).push({ magFilter: 9728, minFilter: 9728, wrapS: 33071, wrapT: 33071 }) - 1;
  const image = (png) => {
    const source = (doc.images ??= []).push({ mimeType: "image/png", bufferView: view(png) }) - 1;
    return (doc.textures ??= []).push({ sampler, source }) - 1;
  };
  const texture = image(paint(shape.colors, gray));
  // Plasma edges, coils and lights glow through the toon shading.
  const glow = shape.glow && {
    emissiveTexture: { index: image(paint(glowColors(shape), gray)) },
    emissiveFactor: [1, 1, 1],
  };
  const material =
    doc.materials.push({
      name: "Mazat · " + label,
      extras: { mazatWeapon: id },
      ...glow,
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
