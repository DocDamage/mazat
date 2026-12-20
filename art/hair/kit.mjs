// Shared pieces for the protective styles. A style adds cords (guide paths that
// src/groom.js weaves) and marks for its scalp texture. Distances are metres.
import { C, D, add, angles, cross, dist, dot, lerp, norm, slerp, sub } from "./head.mjs";
export { C, D, add, angles, cross, dist, dot, lerp, norm, slerp, sub };

const { sin, cos, PI, max, min, round, ceil, hypot, atan2 } = Math;
const rad = PI / 180;

// Marks braids, twists, curls and locks that mostly lie under others with u, so
// the weaver can spend fewer triangles on them. Looks outward from points along
// each cord and counts how often another cord is in the way.
export function markUnder(cords) {
  const kinds = new Set(["braid", "twist", "curl", "lock"]);
  const samples = cords.map((c) => {
    if (!c.a || c.k === "sheet") return [];
    const out = [];
    for (let i = 0; i + 5 < c.a.length; i += 3) {
      const a = c.a.slice(i, i + 3),
        b = c.a.slice(i + 3, i + 6),
        n = max(1, ceil(dist(a, b) / 80));
      for (let k = 0; k < n; k++) out.push(lerp(a, b, k / n));
    }
    return out;
  });
  const size = cords.map((c) => (c.r ?? 0) * (c.k === "lock" ? 0.8 : 0.95) + (c.h ?? 0) * 0.5);
  for (const [i, cord] of cords.entries()) {
    if (!kinds.has(cord.k) || cord.m || cord.r > 180 || samples[i].length < 12) continue;
    let seen = 0,
      total = 0;
    for (const p of samples[i].filter((_, n) => n % 3 === 0)) {
      const base = atan2(p[0], p[2] + 200),
        rise = max(0, p[1] - 15600) / 1000;
      for (const turn of [-50, -25, 0, 25, 50]) {
        const a = base + turn * rad,
          d = norm([sin(a), rise, cos(a)]);
        total++;
        const blocked = samples.some((list, j) => {
          if (j === i) return false;
          const reach = size[j];
          return list.some((q) => {
            const x = q[0] - p[0],
              y = q[1] - p[1],
              z = q[2] - p[2],
              along = x * d[0] + y * d[1] + z * d[2];
            return along > reach * 0.6 && x * x + y * y + z * z - along * along < reach * reach;
          });
        });
        if (!blocked) seen++;
      }
    }
    if (seen / total < 0.3) cord.u = 1;
  }
}

export function studio(head, seed = 7) {
  let state = seed * 7919 + 13;
  const rand = (a = 0, b = 1) => {
    state = (state * 1103515245 + 12345) & 0x7fffffff;
    return a + ((b - a) * state) / 0x7fffffff;
  };
  const cords = [];
  // seeds: points or rows the hair is gathered to. Partings run halfway between
  // them. lines: extra partings.
  const scalp = { seeds: [], lines: [], gather: null, part: 0.0017 };

  const ints = (path) => path.flatMap((p) => p.map((v) => round(v * 1e4)));
  const mm = (v) => round(v * 1e4);
  function cord(k, r, path, extra = {}) {
    const { p, h, c, w, ...rest } = extra;
    const o = { k, r: mm(r), ...rest };
    if (p) o.p = mm(p);
    if (h) o.h = mm(h);
    if (c) o.c = c.map(mm);
    if (w) o.w = w;
    o.a = ints(path);
    cords.push(o);
    return path;
  }
  const blob = (c, s, extra = {}) =>
    cords.push({ k: "blob", c: c.map(mm), s: (Array.isArray(s) ? s : [s, s, s]).map(mm), ...extra });

  const smooth = (path, passes, hold = 1, floor) => {
    for (let n = 0; n < passes; n++) {
      const next = path.map((p, i) =>
        i < hold || i === path.length - 1 ? p : lerp(p, lerp(path[i - 1], path[i + 1], 0.5), 0.6),
      );
      path = floor ? next.map((p, i) => (i < hold ? p : floor(p))) : next;
    }
    return path;
  };
  const thin = (path, step) => {
    const out = [path[0]];
    for (const p of path.slice(1, -1)) if (dist(p, out.at(-1)) >= step) out.push(p);
    out.push(path.at(-1));
    return out;
  };
  // Along the scalp through a few directions.
  function scalpPath(dirs, lift, step = 0.012) {
    const out = [];
    for (let i = 0; i < dirs.length; i++) {
      const at = (k) => dirs[max(0, min(dirs.length - 1, k))];
      if (i === dirs.length - 1) {
        out.push(dirs[i]);
        break;
      }
      const count = max(1, ceil((Math.acos(min(1, dot(at(i), at(i + 1)))) * 0.1) / step));
      for (let k = 0; k < count; k++) {
        const t = k / count,
          [a, b, c, d] = [-1, 0, 1, 2].map((n) => at(i + n));
        out.push(
          norm(
            b.map(
              (_, j) =>
                0.5 *
                (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t +
                  (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3),
            ),
          ),
        );
      }
    }
    return out.map((d, i) => head.on(d, typeof lift === "function" ? lift(i / (out.length - 1)) : lift));
  }
  const out = (p, r) => {
    // Keep a point clear of the head and body.
    const x = p[0],
      z = p[2] + 0.02,
      d = hypot(x, z) || 1e-6,
      need = head.clear(atan2(x, z) / rad, p[1]) + r;
    return d >= need ? p : [(x * need) / d, p[1], (z * need) / d - 0.02];
  };

  // Down the scalp from a root, off the head at azimuth az, then straight down
  // to height end. It drifts to azimuth to so it lands in front of or behind
  // the shoulder.
  function hang(root, { az, to = az, end, r, lift = 0, flare = 0, exit = 0, shell = false, wave }) {
    const path = [],
      edge = D(az, exit),
      w = Math.acos(max(-1, min(1, dot(root, edge)))),
      count = max(2, ceil((w * 0.1) / 0.009));
    for (let k = 0; k <= count; k++) {
      const t = k / count;
      path.push((shell ? head.shell : head.on)(slerp(root, edge, t), r * 0.6 + lift * min(1, t * 3)));
    }
    const hold = 1;
    let p = path.at(-1),
      reach = hypot(p[0], p[2] + 0.02);
    const top = p[1],
      start = atan2(p[0], p[2] + 0.02) / rad;
    const turn = ((to - start + 540) % 360) - 180;
    for (let y = top - 0.012; y > end; y -= 0.012) {
      const t = (top - y) / (top - end),
        a = start + turn * min(1, t * 2.2) ** 1.2;
      const need = head.clear(a, y) + r + lift * 0.7;
      reach = max(need, reach + flare * 0.012);
      path.push([sin(a * rad) * reach, y, cos(a * rad) * reach - 0.02]);
    }
    let done = smooth(path, 8, hold, (q) => (q[1] < top - 0.02 ? out(q, r * 0.9) : q));
    if (wave)
      done = done.map((q, i) => {
        const s = max(0, (top - q[1]) / (top - end)) ** 0.8,
          a = atan2(q[0], q[2] + 0.02);
        if (!(s > 0)) return q;
        const k = wave[0] * s * sin((q[1] * 2 * PI) / wave[1] + wave[2]);
        return out([q[0] + cos(a) * k, q[1], q[2] - sin(a) * k], r * 0.6);
      });
    return thin(done, 0.013);
  }
  // Released from a tie: leaves along v, then gravity takes over.
  function fall(p, v, { end, r, weight = 0.16, step = 0.01, length = 1 }) {
    const path = [p];
    let d = norm(v);
    // Straight up would balance against gravity for ever.
    if (d[1] > 0.95) d = norm([d[0], 0.9, d[2] - 0.35]);
    for (let l = 0; l < length && path.at(-1)[1] > end; l += step) {
      d = norm(add(lerp(d, [0, -1, 0], weight), [0, 0, 0]));
      path.push(out(add(path.at(-1), d, step), r));
    }
    return thin(smooth(path, 4, 1, (q) => out(q, r * 0.9)), 0.013);
  }
  const along = (path, from, to) => path.slice(round(from * (path.length - 1)), round(to * (path.length - 1)) + 1);
  // A frayed tip past the end of a braid.
  function tuft(path, r, length = 0.022, tie = true) {
    const a = path.at(-1),
      d = norm(sub(a, path.at(-3) ?? path[0]));
    cord("lock", r, [add(a, d, -0.004), add(a, d, length * 0.45), add(a, d, length)], {
      d: 80,
      w: [55, 100, 85, 5],
    });
    if (tie) blob(a, r * 0.72, { m: "tie" });
  }
  // Wound round an axis: buns, coils and knots. f(t) gives [radius, height].
  function coil(base, axis, turns, f, steps = turns * 14, phase = 0) {
    const u = norm(cross(axis, Math.abs(axis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])),
      v = cross(axis, u);
    return Array.from({ length: ceil(steps) + 1 }, (_, i) => {
      const t = i / ceil(steps),
        q = phase + t * turns * 2 * PI,
        [r, h] = f(t);
      return add(add(add(base, u, r * cos(q)), v, r * sin(q)), axis, h);
    });
  }
  // Hair combed flat from the hairline to a tie, as overlapping locks.
  function slick(gather, { count = 44, side = 0, from = 0, lift = 0.0012, width = 1 } = {}) {
    const end = norm(sub(gather, C));
    const list = [];
    for (let i = 0; i < count; i++) {
      const az = side ? 180 * (i / (count - 1)) * side : (360 * i) / count;
      // Above the ears the hair starts at the temple, behind them at the nape.
      const a = Math.abs(((az + 540) % 360) - 180),
        line = head.hairline(az);
      if (a < from) continue;
      const el = a < 60 ? max(line + 2, 2) : a < 104 ? 6 - (a - 60) * 0.12 : a < 125 ? -14 - (a - 104) * 1.6 : max(line + 8, -56);
      list.push(D(az, el));
    }
    if (side) // The inner edge runs along the parting.
      for (const [az, el] of [[0, 45], [0, 66], [0, 88], [180, 66], [180, 42], [180, 18], [180, -8], [180, -32]])
        list.push(D(az + (az ? -side : side) * 3, el));
    for (const [i, d] of list.entries()) {
      const span = Math.acos(min(1, dot(d, end))) * 0.1;
      const path = scalpPath([d, slerp(d, end, 0.5), end], (t) => lift + 0.0009 * (i % 3) + 0.004 * t * t);
      cord("lock", 0.0088 * width * rand(0.9, 1.12), thin(path, 0.016), {
        d: 24,
        w: span > 0.05 ? [45, 100, 100, 88, 66, 44] : [60, 90, 70, 44],
      });
    }
    scalp.gather ??= [];
    scalp.gather.push({ side, dir: end });
  }
  // Short laid hairs along the hairline.
  function babyHairs() {
    for (const s of [-1, 1])
      for (let i = 0; i < 15; i++) {
        // Swoops of three, longer toward the temple.
        const az = 12 + Math.floor(i / 3) * 10 + (i % 3) * 2.2,
          el = max(head.hairline(az), 2) - (i % 3) * 0.7,
          path = [];
        for (let k = 0; k <= 4; k++) {
          const t = k / 4;
          path.push(head.shell(D(s * (az + 10 * t), el + 2 - 7.5 * sin(t * PI * 0.62) + 1.5 * t), 0.0004));
        }
        cord("lock", 0.001, path, { d: 45, w: [100, 100, 80, 15] });
      }
  }
  const tie = (at, axis, r, thick = 0.0032, m = "tie") => {
    for (const k of [-0.6, 0.6])
      cord("lock", thick, coil(add(at, axis, k * thick * 1.7), axis, 1.02, () => [r, 0], 12), {
        d: 100, m, c: at,
      });
  };
  return {
    head, cords, scalp, rand, cord, blob, smooth, thin, scalpPath, hang, fall, along, tuft, coil, slick, babyHairs, tie, out,
    on: (az, el, lift = 0) => head.on(D(az, el), lift),
  };
}
