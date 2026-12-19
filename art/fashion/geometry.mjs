// Garment geometry built from the starter skins. Every mesh keeps one
// topology for both rigs: positions are stored per rig, while UVs, triangles
// and skin weights (by joint name) are shared.
export const rigs = ["Astrid", "Rimor"];

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const mix = (a, b, t) => a + (b - a) * t;

export function dominant(influence) {
  let best = "",
    w = -1;
  for (const [k, v] of influence)
    if (v > w) {
      best = k;
      w = v;
    }
  return best;
}

// A sub-mesh of the skin. `keep(i)` decides per body vertex; a triangle is
// kept when all three corners are.
export function region(bodies, keep) {
  const a = bodies.Astrid;
  const map = new Map();
  const index = [];
  for (let t = 0; t < a.index.length; t += 3) {
    const tri = [a.index[t], a.index[t + 1], a.index[t + 2]];
    if (!tri.every(keep)) continue;
    for (const v of tri) {
      if (!map.has(v)) map.set(v, map.size);
      index.push(map.get(v));
    }
  }
  const ids = [...map.keys()];
  const n = ids.length;
  const mesh = {
    n,
    base: {},
    normal: {},
    uv: new Float64Array(2 * n),
    skin: ids.map((v) => new Map(a.skin[v])),
    index,
    source: ids,
  };
  for (const rig of rigs) {
    const b = bodies[rig];
    mesh.base[rig] = new Float64Array(3 * n);
    mesh.normal[rig] = new Float64Array(3 * n);
    ids.forEach((v, i) => {
      for (let k = 0; k < 3; k++) {
        mesh.base[rig][3 * i + k] = b.pos[3 * v + k];
        mesh.normal[rig][3 * i + k] = b.normal[3 * v + k];
      }
    });
  }
  ids.forEach((v, i) => {
    mesh.uv[2 * i] = a.uv[2 * v];
    mesh.uv[2 * i + 1] = a.uv[2 * v + 1];
  });
  return mesh;
}

function blendSkin(a, b, t) {
  const out = new Map();
  for (const [k, v] of a) out.set(k, v * (1 - t));
  for (const [k, v] of b) out.set(k, (out.get(k) ?? 0) + v * t);
  return out;
}

// Keep the part of the mesh where f >= 0, cutting triangles exactly on the
// level set so hems, cuffs and necklines are clean curves.
export function clip(mesh, f) {
  const values = Array.from({ length: mesh.n }, (_, i) => f(i));
  const out = {
    base: Object.fromEntries(rigs.map((r) => [r, []])),
    normal: Object.fromEntries(rigs.map((r) => [r, []])),
    uv: [],
    skin: [],
    index: [],
  };
  const remap = new Map(),
    cuts = new Map();
  const copy = (i) => {
    if (remap.has(i)) return remap.get(i);
    const j = out.uv.length / 2;
    for (const r of rigs)
      for (let k = 0; k < 3; k++) {
        out.base[r].push(mesh.base[r][3 * i + k]);
        out.normal[r].push(mesh.normal[r][3 * i + k]);
      }
    out.uv.push(mesh.uv[2 * i], mesh.uv[2 * i + 1]);
    out.skin.push(mesh.skin[i]);
    remap.set(i, j);
    return j;
  };
  const cut = (i, j) => {
    const key = i < j ? i + "," + j : j + "," + i;
    if (cuts.has(key)) return cuts.get(key);
    const [a, b] = i < j ? [i, j] : [j, i];
    const t = values[a] / (values[a] - values[b]);
    const id = out.uv.length / 2;
    for (const r of rigs) {
      const n = [];
      for (let k = 0; k < 3; k++) {
        out.base[r].push(mix(mesh.base[r][3 * a + k], mesh.base[r][3 * b + k], t));
        n.push(mix(mesh.normal[r][3 * a + k], mesh.normal[r][3 * b + k], t));
      }
      const l = Math.hypot(...n) || 1;
      out.normal[r].push(...n.map((v) => v / l));
    }
    for (let k = 0; k < 2; k++) out.uv.push(mix(mesh.uv[2 * a + k], mesh.uv[2 * b + k], t));
    out.skin.push(blendSkin(mesh.skin[a], mesh.skin[b], t));
    cuts.set(key, id);
    return id;
  };
  for (let t = 0; t < mesh.index.length; t += 3) {
    const tri = mesh.index.slice(t, t + 3);
    const inside = tri.map((i) => values[i] >= 0);
    if (inside.every((x) => !x)) continue;
    const poly = [];
    for (let k = 0; k < 3; k++) {
      const i = tri[k],
        j = tri[(k + 1) % 3];
      if (inside[k]) poly.push(copy(i));
      if (inside[k] !== inside[(k + 1) % 3]) poly.push(cut(i, j));
    }
    for (let k = 1; k + 1 < poly.length; k++) out.index.push(poly[0], poly[k], poly[k + 1]);
  }
  const n = out.uv.length / 2;
  return {
    n,
    base: Object.fromEntries(rigs.map((r) => [r, Float64Array.from(out.base[r])])),
    normal: Object.fromEntries(rigs.map((r) => [r, Float64Array.from(out.normal[r])])),
    uv: Float64Array.from(out.uv),
    skin: out.skin,
    index: out.index,
  };
}

// Vertices split at UV seams move together. Group them by position.
export function weld(mesh) {
  const key = new Map(),
    group = new Int32Array(mesh.n);
  const p = mesh.base.Astrid;
  for (let i = 0; i < mesh.n; i++) {
    const k = [0, 1, 2].map((j) => Math.round(p[3 * i + j] * 2e4)).join();
    if (!key.has(k)) key.set(k, key.size);
    group[i] = key.get(k);
  }
  const count = key.size;
  const members = Array.from({ length: count }, () => []);
  for (let i = 0; i < mesh.n; i++) members[group[i]].push(i);
  const edges = new Map();
  for (let t = 0; t < mesh.index.length; t += 3)
    for (let k = 0; k < 3; k++) {
      const a = group[mesh.index[t + k]],
        b = group[mesh.index[t + ((k + 1) % 3)]];
      if (a === b) continue;
      const e = a < b ? a + "," + b : b + "," + a;
      edges.set(e, (edges.get(e) ?? 0) + 1);
    }
  const near = Array.from({ length: count }, () => new Set()),
    rim = Array.from({ length: count }, () => new Set());
  for (const [e, c] of edges) {
    const [a, b] = e.split(",").map(Number);
    near[a].add(b);
    near[b].add(a);
    if (c === 1) {
      rim[a].add(b);
      rim[b].add(a);
    }
  }
  return { group, members, near: near.map((s) => [...s]), rim: rim.map((s) => [...s]), count };
}

// Lift the shell off the body and let it drape. Each point sits at
// base + normal * lift + extra. Relaxing raises a point toward its
// neighbours freely but lowers it only a little, so cloth bridges hollows
// (under the bust, between the shoulder blades) instead of shrinking onto
// the skin. `offset`, `min` and `max` give the starting, smallest and
// largest lift; `extra(i)` is a fixed shift such as the flare of a trouser
// leg. All are in Astrid metres and scale with the rig.
export function inflate(mesh, { offset, extra, min, max = () => 0.08, iterations = 60, rate = 0.5, soft = 0.12, units }) {
  const w = weld(mesh);
  mesh.weld = w;
  mesh.pos = {};
  for (const rig of rigs) {
    const u = units[rig];
    const base = new Float64Array(3 * w.count),
      dir = new Float64Array(3 * w.count),
      shift = new Float64Array(3 * w.count),
      lift = new Float64Array(w.count),
      lo = new Float64Array(w.count),
      hi = new Float64Array(w.count);
    w.members.forEach((m, g) => {
      const n = [0, 0, 0],
        e = [0, 0, 0];
      let off = 0,
        a = 0,
        b = 0;
      for (const i of m) {
        for (let k = 0; k < 3; k++) n[k] += mesh.normal[rig][3 * i + k];
        off += offset(i);
        a += min(i);
        b += max(i);
        const x = extra ? extra(i, rig) : null;
        if (x) for (let k = 0; k < 3; k++) e[k] += x[k];
      }
      const l = Math.hypot(...n) || 1;
      for (let k = 0; k < 3; k++) {
        base[3 * g + k] = mesh.base[rig][3 * m[0] + k];
        dir[3 * g + k] = n[k] / l;
        shift[3 * g + k] = (e[k] * u) / m.length;
      }
      lift[g] = (off * u) / m.length;
      lo[g] = (a * u) / m.length;
      hi[g] = Math.max(lo[g], (b * u) / m.length);
    });
    const p = new Float64Array(3 * w.count);
    const place = () => {
      for (let g = 0; g < w.count; g++)
        for (let k = 0; k < 3; k++) p[3 * g + k] = base[3 * g + k] + dir[3 * g + k] * lift[g] + shift[3 * g + k];
    };
    place();
    const next = new Float64Array(w.count);
    for (let it = 0; it < iterations; it++) {
      for (let g = 0; g < w.count; g++) {
        const list = w.rim[g].length ? w.rim[g] : w.near[g];
        if (!list.length) {
          next[g] = lift[g];
          continue;
        }
        let along = 0;
        for (const h of list)
          for (let k = 0; k < 3; k++) along += (p[3 * h + k] - p[3 * g + k]) * dir[3 * g + k];
        along /= list.length;
        const step = rate * (along > 0 ? along : along * soft);
        next[g] = Math.max(lo[g], Math.min(hi[g], lift[g] + step));
      }
      lift.set(next);
      place();
    }
    mesh.pos[rig] = new Float64Array(3 * mesh.n);
    for (let i = 0; i < mesh.n; i++)
      for (let k = 0; k < 3; k++) mesh.pos[rig][3 * i + k] = p[3 * w.group[i] + k];
  }
  return mesh;
}

// Angular tables: soften without lowering their peaks, and read between bins.
export function blur(t, passes = 3) {
  let a = Float64Array.from(t);
  const n = a.length;
  for (let k = 0; k < passes; k++)
    a = a.map((v, i) => Math.max(v, (a[(i + n - 1) % n] + 2 * v + a[(i + 1) % n]) / 4));
  for (let k = 0; k < passes; k++) a = a.map((v, i) => (a[(i + n - 1) % n] + 2 * v + a[(i + 1) % n]) / 4);
  return a;
}
export function sample(t, th) {
  const n = t.length;
  const c = (((th / (2 * Math.PI)) * n) % n + n) % n;
  const i = Math.floor(c),
    f = c - i;
  return t[i % n] * (1 - f) + t[(i + 1) % n] * f;
}

// A light Laplacian pass that keeps at least `min(i)` (Astrid metres) off the
// body, to clear small noise left by the envelope steps.
export function relax(mesh, { iterations = 6, rate = 0.5, min, units }) {
  const w = mesh.weld ?? weld(mesh);
  for (const rig of rigs) {
    const u = units[rig];
    const p = new Float64Array(3 * w.count),
      base = new Float64Array(3 * w.count),
      dir = new Float64Array(3 * w.count),
      lo = new Float64Array(w.count);
    w.members.forEach((m, g) => {
      const n = [0, 0, 0];
      for (const i of m) for (let k = 0; k < 3; k++) n[k] += mesh.normal[rig][3 * i + k];
      const l = Math.hypot(...n) || 1;
      for (let k = 0; k < 3; k++) {
        p[3 * g + k] = mesh.pos[rig][3 * m[0] + k];
        base[3 * g + k] = mesh.base[rig][3 * m[0] + k];
        dir[3 * g + k] = n[k] / l;
      }
      lo[g] = min(m[0]) * u;
    });
    const next = new Float64Array(p.length);
    for (let it = 0; it < 2 * iterations; it++) {
      const step = it % 2 ? -1.06 * rate : rate;
      for (let g = 0; g < w.count; g++) {
        const list = w.rim[g].length ? w.rim[g] : w.near[g];
        for (let k = 0; k < 3; k++) {
          let s = 0;
          for (const h of list) s += p[3 * h + k];
          next[3 * g + k] = list.length ? mix(p[3 * g + k], s / list.length, step) : p[3 * g + k];
        }
      }
      p.set(next);
      for (let g = 0; g < w.count; g++) {
        let d = 0;
        for (let k = 0; k < 3; k++) d += (p[3 * g + k] - base[3 * g + k]) * dir[3 * g + k];
        if (d < lo[g]) for (let k = 0; k < 3; k++) p[3 * g + k] += dir[3 * g + k] * (lo[g] - d);
      }
    }
    for (let i = 0; i < mesh.n; i++)
      for (let k = 0; k < 3; k++) mesh.pos[rig][3 * i + k] = p[3 * w.group[i] + k];
  }
}

// Cloth falls straight down from the widest point above it. Push torso points
// out horizontally until they clear the body anywhere within `drop` above
// them, plus `gap`. `weight(i)` fades the effect in and out (0..1), and
// `torso(j)` picks the body vertices that count, in Astrid metres.
export function hang(mesh, bodies, { drop, gap, weight, torso, units, cz = 0.01 }) {
  const bins = 96,
    step = 0.01;
  for (const rig of rigs) {
    const u = units[rig],
      b = bodies[rig];
    const table = new Map();
    for (let j = 0; j < b.pos.length / 3; j++) {
      if (!torso(j)) continue;
      const x = b.pos[3 * j],
        y = b.pos[3 * j + 1] / u,
        z = b.pos[3 * j + 2] - cz * u;
      const row = Math.round(y / step);
      const th = Math.atan2(x, z);
      const r = Math.hypot(x, z);
      if (!table.has(row)) table.set(row, new Float64Array(bins));
      const t = table.get(row);
      // Spread each point over neighbouring angles so thin gaps close.
      const c = ((th / (2 * Math.PI)) * bins + bins) % bins;
      for (let d = -1; d <= 1; d++) {
        const k = (Math.round(c) + d + bins) % bins;
        t[k] = Math.max(t[k], r * Math.cos((2 * Math.PI * d) / bins));
      }
    }
    for (const [row, t] of table) table.set(row, blur(t));
    const reach = (y, th) => {
      let r = 0;
      for (let row = Math.round(y / step); row <= Math.round((y + drop) / step); row++) {
        const t = table.get(row);
        if (t) r = Math.max(r, sample(t, th));
      }
      return r;
    };
    const p = mesh.pos[rig];
    for (let i = 0; i < mesh.n; i++) {
      const w = weight(i);
      if (w <= 0) continue;
      const x = p[3 * i],
        z = p[3 * i + 2] - cz * u;
      const r = Math.hypot(x, z),
        th = Math.atan2(x, z);
      const want = reach(p[3 * i + 1] / u, th) + gap * u;
      if (want <= r || r < 1e-6) continue;
      const k = 1 + (w * (want - r)) / r;
      p[3 * i] = x * k;
      p[3 * i + 2] = z * k + cz * u;
    }
  }
}

// Ordered boundary loops of a welded mesh, as lists of vertex indices.
export function loops(mesh) {
  const w = mesh.weld ?? weld(mesh);
  const seen = new Set(),
    out = [];
  for (let g = 0; g < w.count; g++) {
    if (seen.has(g) || w.rim[g].length !== 2) continue;
    const loop = [g];
    seen.add(g);
    let prev = g,
      cur = w.rim[g][0];
    while (cur !== g && !seen.has(cur)) {
      loop.push(cur);
      seen.add(cur);
      const nx = w.rim[cur].find((h) => h !== prev);
      if (nx === undefined) break;
      prev = cur;
      cur = nx;
    }
    if (cur === g && loop.length > 2) out.push(loop.map((h) => w.members[h][0]));
  }
  return out;
}

export function faceNormals(pos, index, n) {
  const normal = new Float64Array(3 * n);
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t], index[t + 1], index[t + 2]];
    const u = [0, 1, 2].map((k) => pos[3 * b + k] - pos[3 * a + k]);
    const v = [0, 1, 2].map((k) => pos[3 * c + k] - pos[3 * a + k]);
    const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const i of [a, b, c]) for (let k = 0; k < 3; k++) normal[3 * i + k] += f[k];
  }
  return normal;
}

// Smooth normals shared across UV seams.
export function normals(part) {
  part.vnormal = {};
  const key = new Map();
  const group = new Int32Array(part.n);
  const a = part.pos.Astrid;
  for (let i = 0; i < part.n; i++) {
    const k = [0, 1, 2].map((j) => Math.round(a[3 * i + j] * 2e4)).join();
    if (!key.has(k)) key.set(k, key.size);
    group[i] = key.get(k);
  }
  for (const rig of rigs) {
    const f = faceNormals(part.pos[rig], part.index, part.n);
    const sum = new Float64Array(3 * key.size);
    for (let i = 0; i < part.n; i++) for (let k = 0; k < 3; k++) sum[3 * group[i] + k] += f[3 * i + k];
    const out = new Float64Array(3 * part.n);
    for (let i = 0; i < part.n; i++) {
      const g = group[i];
      const l = Math.hypot(sum[3 * g], sum[3 * g + 1], sum[3 * g + 2]) || 1;
      for (let k = 0; k < 3; k++) out[3 * i + k] = sum[3 * g + k] / l;
    }
    part.vnormal[rig] = out;
  }
  return part;
}

// A grid surface: rows x cols points per rig from `at(r, c, rig)`.
export function grid(rows, cols, at, { wrap = false, uv } = {}) {
  const ring = wrap ? cols : cols;
  const n = rows * ring;
  const part = { n, pos: {}, uv: new Float64Array(2 * n), index: [], skin: [] };
  for (const rig of rigs) {
    const p = new Float64Array(3 * n);
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < ring; c++) p.set(at(r, c, rig), 3 * (r * ring + c));
    part.pos[rig] = p;
  }
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < ring; c++) {
      const [u, v] = uv(r, c);
      part.uv[2 * (r * ring + c)] = u;
      part.uv[2 * (r * ring + c) + 1] = v;
    }
  const last = wrap ? ring : ring - 1;
  for (let r = 0; r + 1 < rows; r++)
    for (let c = 0; c < last; c++) {
      const c1 = wrap ? (c + 1) % ring : c + 1;
      const a = r * ring + c,
        b = r * ring + c1,
        d = (r + 1) * ring + c,
        e = (r + 1) * ring + c1;
      part.index.push(a, d, b, b, d, e);
    }
  return part;
}

// Point the triangles of a generated part away from `center(i)`.
export function orient(part, outward) {
  const p = part.pos.Astrid;
  let score = 0;
  const f = faceNormals(p, part.index, part.n);
  for (let i = 0; i < part.n; i++) {
    const d = outward(i);
    score += f[3 * i] * d[0] + f[3 * i + 1] * d[1] + f[3 * i + 2] * d[2];
  }
  if (score < 0)
    for (let t = 0; t < part.index.length; t += 3)
      [part.index[t + 1], part.index[t + 2]] = [part.index[t + 2], part.index[t + 1]];
}

// Blend the skin of the nearest body vertices.
export function bindNearest(part, body, { k = 6, filter, pick } = {}) {
  const p = part.pos.Astrid;
  const n = body.pos.length / 3;
  part.skin = [];
  for (let i = 0; i < part.n; i++) {
    if (pick) {
      const s = pick(i);
      if (s) {
        part.skin.push(s);
        continue;
      }
    }
    const best = [];
    for (let j = 0; j < n; j++) {
      if (filter && !filter(j)) continue;
      const d =
        (body.pos[3 * j] - p[3 * i]) ** 2 +
        (body.pos[3 * j + 1] - p[3 * i + 1]) ** 2 +
        (body.pos[3 * j + 2] - p[3 * i + 2]) ** 2;
      if (best.length < k || d < best[best.length - 1][0]) {
        best.push([d, j]);
        best.sort((a, b) => a[0] - b[0]);
        if (best.length > k) best.pop();
      }
    }
    const s = new Map();
    for (const [d, j] of best) {
      const w = 1 / (Math.sqrt(d) + 0.01);
      for (const [name, v] of body.skin[j]) s.set(name, (s.get(name) ?? 0) + v * w);
    }
    part.skin.push(s);
  }
}

// Fixed-point fitted-piece binary, as read by src/pieces.js.
export function encodePart(part, rig, names) {
  const n = part.n,
    count = part.index.length;
  if (n > 65535) throw Error("Too many vertices");
  const bytes = new Uint8Array(56 * n + 2 * count);
  const view = new DataView(bytes.buffer);
  const pos = part.pos[rig],
    normal = part.vnormal[rig];
  let o = 0;
  const f32 = (v) => {
    if (!Number.isFinite(v)) throw Error("Invalid garment value");
    view.setFloat32(o, v, true);
    o += 4;
  };
  for (let i = 0; i < 3 * n; i++) f32(pos[i]);
  for (let i = 0; i < 3 * n; i++) f32(normal[i]);
  for (let i = 0; i < 2 * n; i++) f32(part.uv[i]);
  const influences = part.skin.map((s) => {
    const top = [...s].filter(([, w]) => w > 1e-3).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const total = top.reduce((t, [, w]) => t + w, 0);
    if (!top.length || !(total > 0)) throw Error("Vertex without skin weight");
    return top.map(([name, w]) => {
      const j = names.indexOf(name);
      if (j < 0) throw Error(rig + " has no joint " + name);
      return [j, w / total];
    });
  });
  for (const inf of influences)
    for (let k = 0; k < 4; k++) {
      view.setUint16(o, inf[k]?.[0] ?? 0, true);
      o += 2;
    }
  for (const inf of influences) for (let k = 0; k < 4; k++) f32(inf[k]?.[1] ?? 0);
  for (const i of part.index) {
    view.setUint16(o, i, true);
    o += 2;
  }
  return bytes;
}
