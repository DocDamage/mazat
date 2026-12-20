// Bodysuits: a skin-tight shell from the neck to the wrists and ankles, and a
// small language for painting hero suits on it. A design is a list of layers.
// Each layer is a field in Astrid metres that is negative inside its shape,
// and the dye zone it paints there: 1 is the base fabric, 2 the panels and
// 3 the accents. Later layers paint over earlier ones.
//
//   const suit = bodysuit({ neck: "mock" });
//   const paint = suitPaint(suit, [
//     { field: sides(0.03), zone: 2 },
//     { field: emblem(star, { y: 1.15, size: 0.04 }), zone: 3 },
//   ]);
//
// See garments/Onepiece-hero-*.mjs.
import { FOOT, HAND, HEAD, P, S, T, arm, at, base, bodies, is, legAxis, line, mix, smoothstep, stitch, units, wrist } from "./kit.mjs";
import { clip, inflate, normals, region, relax } from "./geometry.mjs";

// ------------------------------------------------------------------ shell --
const necks = {
  // A short stand collar up the neck.
  mock: () => ([, y, z]) => mix(1.314, 1.296, smoothstep(-0.02, 0.05, z)) - y,
  // At the base of the neck.
  crew: () => ([x, y, z]) => mix(1.296, 1.258, smoothstep(-0.02, 0.05, z)) - y - 0.004 * smoothstep(0.03, 0.08, Math.abs(x)),
  // A deep V at the front, high at the back.
  vee: (depth = 1.17) => ([x, y, z]) => {
    const front = depth + 1.4 * Math.abs(x);
    return mix(1.3, Math.min(1.29, front), smoothstep(-0.02, 0.05, z)) - y;
  },
};

// `neck` is "mock", "crew", "vee" or a field positive below the neckline.
// `sleeve` is where the sleeves end (|x| in Astrid metres, "wrist" by
// default) and `leg` the height where the legs end ("ankle" by default).
export function bodysuit({ neck = "mock", sleeve = "wrist", leg = "ankle" } = {}) {
  const top = typeof neck === "function" ? neck : necks[neck]();
  const reach = sleeve === "wrist" ? wrist - 0.008 : sleeve;
  const floor = leg === "ankle" ? 0.13 : leg;
  const cover = (p) => Math.min(top(p), reach - Math.abs(p[0]), p[1] - floor);
  const body = region(bodies, (i) => !is(i, HEAD) && !is(i, HAND) && !is(i, FOOT));
  const shell = clip(body, (i) => cover(base(body, i)));
  inflate(shell, {
    units,
    iterations: 90,
    offset: () => 0.0042,
    min: () => 0.0032,
    // Stretch fabric spans the cleavage and the small of the back; elsewhere
    // it follows the skin.
    max: (i) => {
      const [x, y, z] = base(shell, i);
      const gap = smoothstep(0.06, 0.02, Math.abs(x)) * smoothstep(1.0, 1.06, y) * smoothstep(1.22, 1.16, y);
      return mix(0.011, 0.03, gap * smoothstep(0.0, 0.04, z));
    },
  });
  relax(shell, { units, iterations: 6, min: () => 0.003 });
  normals(shell);
  return {
    shell,
    cover,
    mask: (i) => !is(i, HEAD) && !is(i, HAND) && !is(i, FOOT) && cover(at(i)) > 0.02,
  };
}

// --------------------------------------------------------------- geometry --
// Where a point is: the torso, an arm or a leg, the angle round that part
// and its rough radius. On the torso the angle is 0 at the front, pi/2 at the
// side and pi at the back; on a leg pi/2 is the outer side; on an arm 0 is
// the top and pi the underside.
// The leg's centre line, smoothed and read between samples so stripes down
// the leg stay straight.
const legLine = (() => {
  const step = 0.01,
    ys = [];
  for (let y = 0.1; y <= 0.8; y += step) ys.push(legAxis(y));
  let s = ys;
  for (let pass = 0; pass < 6; pass++)
    s = s.map((_, k) => [0, 1].map((d) => (s[Math.max(0, k - 1)][d] + 2 * s[k][d] + s[Math.min(s.length - 1, k + 1)][d]) / 4));
  return (y) => {
    const t = Math.max(0, Math.min(s.length - 1.001, (y - 0.1) / step)),
      k = Math.floor(t),
      f = t - k;
    return [mix(s[k][0], s[k + 1][0], f), mix(s[k][1], s[k + 1][1], f)];
  };
})();
export function where([x, y, z]) {
  const a = Math.abs(x);
  if (a > 0.18 && y > 1.05) return { part: "arm", th: Math.atan2(z - arm.z, y - arm.y), r: 0.04 };
  const body = Math.atan2(a, z - 0.01);
  if (y > 0.82) return { part: "torso", th: body, r: 0.13 };
  // Blend from the hips into the legs so stripes run on without a step.
  const [cx, cz] = legLine(y);
  const t = smoothstep(0.8, 0.72, y);
  let leg = Math.atan2(a - cx, z - cz);
  // Inside the leg the angle turns negative; keep it on the same turn as the
  // torso's before blending, then bring it back into (-pi, pi].
  if (body - leg > Math.PI) leg += 2 * Math.PI;
  let th = mix(body, leg, t);
  if (th > Math.PI) th -= 2 * Math.PI;
  return { part: y < 0.76 ? "leg" : "torso", th, r: mix(0.13, 0.06, t) };
}
const OUT = 1;
const onFront = (z) => z > 0.02;

// ----------------------------------------------------------------- panels --
// Stripes down the sides of the torso and the outside of the legs, and
// along the underside of the arms.
export const sides = (w = 0.025, { arms = true, legs = true } = {}) => (p) => {
  const g = where(p);
  if (g.part === "arm") return arms ? (Math.PI - Math.abs(g.th)) * g.r - w * 0.6 : OUT;
  if (g.part === "leg" && !legs) return OUT;
  return Math.abs(g.th - Math.PI / 2) * g.r - w;
};
// Forearms from |x| = `from`, with a point on top of the cuff.
export const gloves = (from = 0.4, point = 0.025) => (p) => {
  const g = where(p);
  if (g.part !== "arm") return OUT;
  return from + point * Math.max(0, Math.cos(g.th)) - Math.abs(p[0]);
};
// Legs below `top`, rising to a point at the front of the knee.
export const boots = (top = 0.42, point = 0.035) => (p) => {
  const g = where(p);
  if (g.part !== "leg") return OUT;
  return p[1] - top - point * Math.max(0, Math.cos(g.th)) ** 2;
};
// A belt round the waist.
export const belt = (y0 = 0.99, h = 0.032) => (p) => (where(p).part === "torso" ? Math.abs(p[1] - y0) - h / 2 : OUT);
// A band round each arm at |x| = `at`.
export const armband = (at0 = 0.3, h = 0.022) => (p) => (where(p).part === "arm" ? Math.abs(Math.abs(p[0]) - at0) - h / 2 : OUT);
// A band round each thigh at height `at`.
export const legband = (at0 = 0.62, h = 0.025) => (p) => (where(p).part === "leg" ? Math.abs(p[1] - at0) - h / 2 : OUT);

// The V from the shoulders down to `tip` on the chest.
const vee = (tip, shoulder) => (a) => tip + (shoulder - tip) * Math.min(1, a / 0.15);
// A chevron stripe of width `w` across the chest.
export const chevron = ({ tip = 1.08, shoulder = 1.235, w = 0.022, back = false } = {}) => (p) => {
  const [x, y, z] = p;
  if (where(p).part !== "torso" || (!back && z < -0.01)) return OUT;
  return Math.abs(y - vee(tip, shoulder)(Math.abs(x))) - w / 2;
};
// Everything above the V, with shoulder caps down to |x| = `cap`.
export const yoke = ({ tip = 1.12, shoulder = 1.235, cap = 0.25, back = true } = {}) => (p) => {
  const [x, y, z] = p;
  const g = where(p);
  if (g.part === "arm") return Math.abs(x) - cap;
  if (g.part !== "torso" || (!back && z < -0.01)) return OUT;
  return vee(tip, shoulder)(Math.abs(x)) - y;
};
// A straight sash between two points of the front, (x, y) in Astrid
// metres. It carries round the back the way a real sash would.
export const sash = ({ from = [0.15, 1.23], to = [-0.13, 0.93], w = 0.05 } = {}) => (p) => {
  if (where(p).part !== "torso") return OUT;
  const [ax, ay] = from,
    ex = to[0] - ax,
    ey = to[1] - ay;
  const h = Math.max(0, Math.min(1, ((p[0] - ax) * ex + (p[1] - ay) * ey) / (ex * ex + ey * ey)));
  return Math.hypot(p[0] - ax - ex * h, p[1] - ay - ey * h) - w / 2;
};
// Panels running down the front either side of the centre.
export const princess = (inner = 0.035, outer = 0.075) => (p) => {
  const g = where(p);
  if (g.part !== "torso" || !onFront(p[2])) return OUT;
  const a = Math.abs(p[0]);
  return Math.max(inner - a, a - outer);
};
// The whole torso, front and back, between two heights.
export const torso = (lo = 0.76, hi = 2) => (p) => (where(p).part === "torso" ? Math.max(lo - p[1], p[1] - hi) : OUT);
// Only on one side of the body: +1 is the character's left.
export const side = (sign, field) => (p) => (Math.sign(p[0]) === sign ? field(p) : OUT);
// Shapes combined.
export const union = (...f) => (p) => Math.min(...f.map((g) => g(p)));
export const minus = (f, g) => (p) => Math.max(f(p), -g(p));

// ---------------------------------------------------------------- emblems --
// Shapes are drawn in a unit square and placed on the chest (or the back)
// by `emblem`. Each takes a point (x, y) and returns its distance outside.
function polygon(v) {
  return ([px, py]) => {
    let d = (px - v[0][0]) ** 2 + (py - v[0][1]) ** 2,
      s = 1;
    for (let i = 0, j = v.length - 1; i < v.length; j = i, i++) {
      const ex = v[j][0] - v[i][0],
        ey = v[j][1] - v[i][1],
        wx = px - v[i][0],
        wy = py - v[i][1];
      const h = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey)));
      d = Math.min(d, (wx - ex * h) ** 2 + (wy - ey * h) ** 2);
      const a = py >= v[i][1],
        b = py < v[j][1],
        c = ex * wy > ey * wx;
      if ((a && b && c) || (!a && !b && !c)) s = -s;
    }
    return s * Math.sqrt(d);
  };
}
export const disc = ([x, y]) => Math.hypot(x, y) - 1;
export const ring = (w = 0.18) => ([x, y]) => Math.abs(Math.hypot(x, y) - 1 + w / 2) - w / 2;
export const diamond = ([x, y]) => (Math.abs(x) * 0.72 + Math.abs(y) * 0.5 - 0.5) * 1.4;
export const star = (() => {
  const v = [];
  for (let k = 0; k < 10; k++) {
    const t = Math.PI / 2 + (k * Math.PI) / 5,
      r = k % 2 ? 0.42 : 1;
    v.push([r * Math.cos(t), r * Math.sin(t)]);
  }
  return polygon(v);
})();
export const bolt = polygon([[0.28, 1], [-0.5, -0.08], [-0.02, -0.08], [-0.3, -1], [0.52, 0.16], [0.06, 0.16], [0.42, 1]]);
export const delta = polygon([[0, 1], [0.92, -0.62], [-0.92, -0.62]]);
export const wings = polygon([[-1, 0.55], [-0.35, 0.55], [0, 0.12], [0.35, 0.55], [1, 0.55], [0, -0.6]]);
export const hexagon = polygon(Array.from({ length: 6 }, (_, k) => [Math.cos((k * Math.PI) / 3), Math.sin((k * Math.PI) / 3)]));
export const shape = { disc, ring: ring(), diamond, star, bolt, delta, wings, hexagon };

// Place a shape `size` metres across its radius at height `y` on the chest.
// `x` moves it sideways (+x is the character's left).
export const emblem = (s, { y = 1.15, size = 0.04, x = 0, back = false } = {}) => (p) => {
  if (where(p).part !== "torso" || (back ? p[2] > -0.02 : !onFront(p[2]))) return OUT;
  // Seen from behind, the character's left is on the viewer's right.
  const u = back ? -(p[0] - x) : p[0] - x;
  return s([u / size, (p[1] - y) / size]) * size;
};

// ------------------------------------------------------------------ paint --
const fabric = { 1: P, 2: S, 3: T };
// Seams: down the sides, the inside of the legs and under the arms.
function seams(p) {
  const g = where(p);
  if (g.part === "torso") return line((Math.abs(g.th) - Math.PI / 2) * g.r, 0.0011) * 0.35;
  if (g.part === "leg") return line((Math.abs(g.th) - Math.PI / 2) * g.r, 0.0011) * 0.3;
  return line((Math.PI - Math.abs(g.th)) * g.r, 0.001) * 0.3;
}
// Layers: { field, zone, edge = 0.55, pipe }. `edge` is how dark the seam
// round a panel is; `pipe` (metres) lays a strip of accent fabric along the
// panel's edge instead, for glowing trim. `trim` colours the collar and
// cuffs with zone 2 (or the zone given); false leaves them plain.
export function suitPaint(suit, layers, { trim = 2, trimWidth = 0.012 } = {}) {
  return (p) => {
    let zone = 1,
      ink = seams(p);
    for (const L of layers) {
      const d = L.field(p);
      if (d < 0) zone = L.zone;
      if (L.pipe && Math.abs(d) < L.pipe) {
        zone = 3;
        ink = Math.max(ink, line(Math.abs(d) - L.pipe, 0.0008) * 0.5);
      } else if (L.edge !== 0) ink = Math.max(ink, line(d, 0.0011) * (L.edge ?? 0.55));
    }
    const e = suit.cover(p);
    if (trim && e < trimWidth) {
      zone = trim;
      ink = Math.max(ink, line(e - trimWidth, 0.0012), line(((e / 0.004) % 1) - 0.5, 0.15) * 0.25);
    }
    return { c: stitch(fabric[zone], ink), zone };
  };
}

// A whole bodysuit garment from a design, ready for build_garments.mjs.
export function suitGarment({ neck, sleeve, leg, layers, trim, size = 2048 }) {
  const suit = bodysuit({ neck, sleeve, leg });
  return {
    parts: [{ part: suit.shell, size, paint: suitPaint(suit, layers, trim === undefined ? {} : { trim }), zone: true }],
    mask: suit.mask,
  };
}
