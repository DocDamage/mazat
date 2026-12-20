// Paints a style's scalp: hair combed toward each braid root, skin showing in
// the partings. Gray is the hair's shade, pure red is bare skin and alpha is coverage, on
// the stock scalp UVs.
import { encode } from "fast-png";
import { C, add, cross, dist, dot, norm, sub } from "./kit.mjs";

const { sin, PI, max, min, floor, abs, atan2, round } = Math;
const size = 1024;

export function paintCap(head, marks) {
  const where = new Float32Array(size * size * 3);
  for (const { tri, uv } of head.scalp) {
    const [a, b, c] = uv.map(([u, v]) => [u * size, v * size]);
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (!area) continue;
    for (let y = floor(min(a[1], b[1], c[1])) - 1; y <= max(a[1], b[1], c[1]) + 1; y++)
      for (let x = floor(min(a[0], b[0], c[0])) - 1; x <= max(a[0], b[0], c[0]) + 1; x++) {
        const px = x + 0.5,
          py = y + 0.5;
        const v = ((px - a[0]) * (c[1] - a[1]) - (py - a[1]) * (c[0] - a[0])) / area,
          w = ((b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0])) / area;
        if (v < -0.03 || w < -0.03 || v + w > 1.03) continue;
        const i = (y * size + x) * 3;
        for (let k = 0; k < 3; k++) where[i + k] = tri[0][k] * (1 - v - w) + tri[1][k] * v + tri[2][k] * w;
      }
  }
  const seeds = marks.seeds.map((s) => {
    const points = Array.isArray(s[0]) ? s : [s];
    const along = [0];
    for (let i = 1; i < points.length; i++) along.push(along[i - 1] + dist(points[i], points[i - 1]));
    return { points, along };
  });
  // Nearest point of a guide: distance and length along it.
  const near = ({ points, along }, p) => {
    if (points.length === 1) return [dist(points[0], p), 0, points[0]];
    let best = [9, 0];
    for (let i = 0; i < points.length - 1; i++) {
      const e = sub(points[i + 1], points[i]),
        t = max(0, min(1, dot(sub(p, points[i]), e) / (dot(e, e) || 1))),
        q = add(points[i], e, t),
        d = dist(q, p);
      if (d < best[0]) best = [d, along[i] + t * (along[i + 1] - along[i]), q];
    }
    return best;
  };
  const noise = (x) => {
    const h = (n) => abs(sin(n * 127.1 + 11.7) * 43758.5453) % 1;
    const i = floor(x),
      f = x - i;
    return h(i) + (h(i + 1) - h(i)) * f * f * (3 - 2 * f);
  };
  // Only guides that could be first or second nearest within a 16-pixel tile.
  const tiles = new Map();
  const nearby = (i, p) => {
    const key = (floor(i / size) >> 4) * 64 + ((i % size) >> 4);
    if (!tiles.has(key)) {
      const ranked = seeds.map((s) => [near(s, p)[0], s]).sort((a, b) => a[0] - b[0]);
      // Two points in one tile are at most 12 mm apart on this scalp.
      const reach = (ranked[1] ?? ranked[0])[0] + 0.024;
      tiles.set(key, ranked.filter(([d]) => d <= reach).map(([, s]) => s));
    }
    return tiles.get(key);
  };
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const p = [where[3 * i], where[3 * i + 1], where[3 * i + 2]];
    const cover = marks.stock.data[4 * i + 3];
    let shade = 0.86,
      gap = 9;
    if (!p[1] || !cover) {
      data.set([215, 215, 215, p[1] ? 0 : cover], 4 * i);
      continue;
    }
    if (seeds.length) {
      let a = [9],
        b = [9],
        sa,
        sb;
      for (const s of nearby(i, p)) {
        const d = near(s, p);
        if (d[0] < a[0]) {
          b = a;
          sb = sa;
          a = d;
          sa = s;
        } else if (d[0] < b[0]) {
          b = d;
          sb = s;
        }
      }
      if (sb) {
        const apart = dist(a[2], b[2]);
        if (apart > 0.006) gap = (b[0] ** 2 - a[0] ** 2) / (2 * apart);
      }
      const row = sa.points.length > 1;
      let q;
      if (row) q = a[1] * 620;
      else {
        const n = norm(sub(a[2], C)),
          u = norm(cross(n, [0.2, 1, 0.1])),
          v = cross(n, u),
          r = sub(p, a[2]);
        q = (atan2(dot(r, v), dot(r, u)) + PI) * 11;
      }
      const streak = noise(q) * 0.6 + noise(q * 2.7) * 0.4;
      shade = 0.6 + 0.42 * streak;
      if (marks.stitch) shade = sin(a[1] * 1000) > 0.55 ? 0.42 : 0.92;
      shade *= min(1, 0.62 + a[0] * 28);
      // The comb leaves a ragged edge on the skin.
      gap -= (streak - 0.5) * 0.0011;
    } else if (marks.gather?.length) {
      const d = norm(sub(p, C));
      const g = marks.gather.find((x) => !x.side || x.side * d[0] >= 0) ?? marks.gather[0];
      const u = norm(cross(g.dir, [0.1, 0.2, 1])),
        v = cross(g.dir, u);
      const q = (atan2(dot(d, v), dot(d, u)) + PI) * 26;
      shade = 0.68 + 0.34 * (noise(q) * 0.6 + noise(q * 2.3) * 0.4);
    }
    for (const line of marks.lines) gap = min(gap, near(line, p)[0] * 1.0 + 0.0001);
    const open = gap < 8 ? max(0, min(1, (gap - marks.part) / 0.0004 + 0.5)) : 1;
    const g = round(255 * max(0.25, min(1, shade)));
    data.set([round(g * open + 255 * (1 - open)), round(g * open), round(g * open), cover], 4 * i);
  }
  return encode({ width: size, height: size, channels: 4, data }, { zlib: { level: 6 } });
}
