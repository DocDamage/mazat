// Protective styles are stored as guide paths, not meshes. This weaves the
// braids, twists, locs and curls along those guides, with fewer segments on
// the Chibi and PS2 builds. Guides are authored by art/hair/build_hair.mjs in
// the same head space as the Studio hair, in tenths of a millimetre.
import { Vector3 } from "three";
import { encode } from "fast-png";

const { sin, cos, PI, max, min, ceil, round } = Math;
const tau = 2 * PI;
const unit = 1e-4;
export const groomKinds = ["braid", "twist", "loc", "lock", "curl", "blob", "sheet"];
// Cells of the small accent texture: ties, beads and sun-lightened strands.
export const accents = ["tie", "light", "orange", "blue", "cream", "navy", "red", "gold"];
const accentColors = {
  orange: "c8642f",
  blue: "3f6fa8",
  cream: "ead9b8",
  navy: "2d3a5e",
  red: "a8402e",
  gold: "d9a441",
};
// Rings go only where they change the shape. twist, curl: rings per turn.
// loose: how far, in metres, a plain lock may stray from its guide between two
// rings. reach: metres between rings on locs. round: segments of a bun's core.
// Cords marked u lie under others and get fewer.
const detail = {
  Sculpt: { twist: 5, curl: 6, loose: 0.001, reach: 0.011, sides: 4, round: [16, 10] },
  Chibi: { twist: 4, curl: 5, loose: 0.0014, reach: 0.02, sides: 3, round: [12, 8] },
  PS2: { twist: 3, curl: 3, loose: 0.0024, reach: 0.032, sides: 3, round: [10, 6] },
};
const rgb = (h) => h.replace("#", "").match(/../g).map((x) => parseInt(x, 16));

// Evenly spaced samples of a Catmull-Rom curve through the guide points.
function resample(points, count) {
  const n = points.length;
  const at = (seg, f) => {
    const [a, b, c, d] = [-1, 0, 1, 2].map((k) => points[max(0, min(n - 1, seg + k))]);
    return new Vector3(
      ...["x", "y", "z"].map(
        (k) =>
          0.5 *
          (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f +
            (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f ** 3),
      ),
    );
  };
  const dense = [];
  for (let s = 0; s < n - 1; s++) for (let k = 0; k < 6; k++) dense.push(at(s, k / 6));
  dense.push(points[n - 1].clone());
  const length = [0];
  for (let i = 1; i < dense.length; i++) length.push(length[i - 1] + dense[i].distanceTo(dense[i - 1]));
  const total = length.at(-1),
    rows = count(total),
    out = [];
  for (let k = 0, i = 0; k <= rows; k++) {
    const goal = (total * k) / rows;
    while (i < dense.length - 2 && length[i + 1] < goal) i++;
    const f = (goal - length[i]) / (length[i + 1] - length[i] || 1);
    out.push(dense[i].clone().lerp(dense[i + 1], max(0, min(1, f))));
  }
  return { path: out, total };
}
// Drops the rings of a straight or evenly tapering stretch. Returns the indices
// to keep.
function sparse(path, radius, loose) {
  const keep = new Set([0, path.length - 1]);
  const split = (a, b) => {
    let worst = loose,
      at = 0;
    for (let i = a + 1; i < b; i++) {
      const f = (i - a) / (b - a);
      const off =
        path[a].clone().lerp(path[b], f).distanceTo(path[i]) +
        0.6 * Math.abs(radius[a] + (radius[b] - radius[a]) * f - radius[i]);
      if (off > worst) [worst, at] = [off, i];
    }
    if (!at) return;
    keep.add(at);
    split(a, at);
    split(at, b);
  };
  split(0, path.length - 1);
  return [...keep].sort((a, b) => a - b);
}
const tangent = (path, i) =>
  path[min(i + 1, path.length - 1)].clone().sub(path[max(i - 1, 0)]).normalize();

// Outward from the head, or from the cord's own centre for buns and puffs.
function frames(path, centre) {
  const out = [];
  let prior;
  for (let i = 0; i < path.length; i++) {
    const t = tangent(path, i),
      p = path[i];
    const o = centre
      ? p.clone().sub(centre)
      : new Vector3(p.x, max(0, p.y - 1.545), p.z + 0.035);
    o.normalize().addScaledVector(t, -o.dot(t));
    const strength = o.length();
    if (prior) {
      const carried = prior.clone().addScaledVector(t, -prior.dot(t));
      o.lerp(carried, strength < 0.35 ? 0.96 : 0.5);
    }
    if (o.lengthSq() < 1e-8) o.set(t.y, -t.x, 0).addScaledVector(t, 0);
    o.normalize();
    prior = o;
    out.push({ t, o, s: t.clone().cross(o).normalize() });
  }
  return out;
}
const profile = (w, t) => {
  if (!w) return 1;
  const x = t * (w.length - 1),
    i = min(Math.floor(x), w.length - 2);
  return (w[i] + (w[i + 1] - w[i]) * (x - i)) / 100;
};

class Mesh {
  pos = [];
  normal = [];
  uv = [];
  index = [];
  // Sweep an ellipse: half-width a along the side, b outward. away turns each
  // ring to face a direction, and open leaves out the face on its far side.
  tube(path, size, sides, { centre, shadow, cell, cloth, flat = 1, at, away, open } = {}) {
    const frame = away
        ? path.map((_, i) => {
            const t = tangent(path, i),
              o = away[i].clone().addScaledVector(t, -away[i].dot(t)).normalize();
            return { t, o, s: t.clone().cross(o).normalize() };
          })
        : frames(path, centre),
      rows = path.length - 1;
    const base = this.pos.length / 3;
    for (let k = 0; k <= rows; k++) {
      const t = at ? at[k] : k / rows,
        [a, b] = size(t, k),
        { s, o, t: along } = frame[k];
      // Lean the normals at a tapering tip so the ink stays closed.
      const [a0] = size(at ? at[max(0, k - 1)] : max(0, t - 1 / rows), max(0, k - 1)),
        step = path[k].distanceTo(path[max(0, k - 1)]) || 1;
      const lean = max(-1, min(1, (a0 - a) / step));
      for (let j = 0; j < sides; j++) {
        const q = (j / sides) * tau + PI / 2,
          x = cos(q),
          z = sin(q),
          h = z < 0 ? z * flat : z;
        const v = path[k].clone().addScaledVector(s, x * a).addScaledVector(o, h * b);
        const n = s.clone().multiplyScalar(x * b).addScaledVector(o, z * a);
        n.normalize().addScaledVector(along, lean).normalize();
        if (!Number.isFinite(n.x) || n.lengthSq() < 0.5) n.copy(o);
        this.pos.push(v.x, v.y, v.z);
        this.normal.push(n.x, n.y, n.z);
        // The hair maps keep a shadow band below u = 0.185 and glints at 0.27.
        if (cloth) this.uv.push(t * cloth * 5, 0.3 + 0.12 * x);
        else if (cell != null) this.uv.push((cell + 0.5) / accents.length, 0.1 + 0.8 * t);
        else this.uv.push(shadow?.(k) || z < -0.4 ? 0.07 : 0.27 + 0.5 * Math.abs(x), t);
      }
      if (k < rows)
        for (let j = 0; j < sides; j++) {
          if (open && j === (sides - 1) / 2) continue;
          const p = base + k * sides + j,
            q = base + k * sides + ((j + 1) % sides);
          this.index.push(p, p + sides, q, q, p + sides, q + sides);
        }
    }
    const end = base + rows * sides;
    for (let j = 1; j < sides - 1; j++)
      this.index.push(base, base + j, base + j + 1, end, end + j + 1, end + j);
  }
  grid(rows, cols, point, wrap) {
    const base = this.pos.length / 3,
      wide = wrap ? cols : cols + 1;
    const P = [];
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i < wide; i++) {
        const { p, u, v } = point(i / cols, j / rows, i, j);
        P.push(p);
        this.pos.push(p.x, p.y, p.z);
        this.uv.push(u, v);
      }
    const N = P.map(() => new Vector3());
    const face = (a, b, c) => {
      // Rows close to a point at the poles of a ball.
      if (P[a].distanceToSquared(P[b]) < 1e-14 || P[b].distanceToSquared(P[c]) < 1e-14 || P[a].distanceToSquared(P[c]) < 1e-14) return;
      const n = P[b].clone().sub(P[a]).cross(P[c].clone().sub(P[a]));
      for (const i of [a, b, c]) N[i].add(n);
      this.index.push(base + a, base + b, base + c);
    };
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const a = j * wide + i,
          b = j * wide + ((i + 1) % wide),
          c = a + wide,
          d = b + wide;
        face(a, b, c);
        face(b, d, c);
      }
    for (const n of N) {
      if (n.lengthSq() < 1e-20) n.set(0, 1, 0);
      n.normalize();
      this.normal.push(n.x, n.y, n.z);
    }
  }
}

function weave(mesh, cord, lod) {
  const { k } = cord;
  const cell = cord.m && cord.m !== "wrap" ? accents.indexOf(cord.m) : undefined;
  if (k === "blob") {
    const c = new Vector3(...cord.c).multiplyScalar(unit),
      r = cord.s.map((v) => v * unit);
    const [cols, rows] = cord.s[0] < 200 && cord.m !== "wrap" ? [lod === detail.Sculpt ? 6 : 5, lod === detail.PS2 ? 3 : 4] : lod.round;
    mesh.grid(
      rows,
      cols,
      (u, v, i, j) => {
        const a = u * tau,
          q = v * PI,
          lump = j && j < rows ? 1 + (cord.b ?? 0) * sin(i * 2.4 + j * 1.9) * cos(j * 2.7 - i) : 1;
        return {
          p: new Vector3(cos(a) * sin(q) * r[0], cos(q) * r[1], sin(a) * sin(q) * r[2])
            .multiplyScalar(lump)
            .add(c),
          u: cell != null ? (cell + 0.5) / accents.length : 0.5,
          v: 0.1 + 0.8 * v,
        };
      },
      true,
    );
    return;
  }
  const points = [];
  for (let i = 0; i < cord.a.length; i += 3)
    points.push(new Vector3(cord.a[i], cord.a[i + 1], cord.a[i + 2]).multiplyScalar(unit));
  if (k === "sheet") {
    const cols = cord.n,
      rows = points.length / cols - 1;
    mesh.grid(
      rows,
      cols,
      (u, v, i, j) => ({ p: points[j * cols + (i % cols)], u: u * 2, v: v * 1.3 }),
      false,
    );
    return;
  }
  const R = cord.r * unit,
    p = (cord.p ?? 0) * unit,
    w = (t) => profile(cord.w, t);
  const centre = cord.c && new Vector3(...cord.c).multiplyScalar(unit);
  const sealed = (t, i, rows) => w(t) * (i === rows ? 0.45 : 1);
  // A single thick plait is seen up close.
  const thick = cord.r > 180;
  if (k === "braid" && !thick && (cord.u || (lod !== detail.Sculpt && cord.r < 100))) {
    // Under other braids, or too fine for a small build: one cord that swells
    // and sways in time with the crossings.
    const { path } = resample(points, (l) => max(4, ceil((l / p) * 4)));
    const frame = frames(path, centre),
      rows = path.length - 1;
    const line = path.map((c, i) =>
      c.clone().addScaledVector(frame[i].s, i % 2 ? 0 : R * w(i / rows) * (i % 4 ? 0.2 : -0.2)),
    );
    mesh.tube(line, (t, i) => [0.92, 0.66].map((v) => v * R * sealed(t, i, rows) * (i % 2 ? 0.8 : 1) + 1e-5), cord.u || lod === detail.PS2 ? 3 : 4, {
      centre, cell, shadow: (i) => i % 2,
    });
    return;
  }
  if (k === "braid") {
    const { path, total } = resample(points, (l) => max(8, ceil((l / p) * 12)));
    const frame = frames(path, centre),
      rows = path.length - 1;
    // Each strand turns at four places in a repeat: front and back on either
    // side. Rings there keep every crossing. Thick plaits get one between.
    const turns = total / p,
      step = thick && lod !== detail.PS2 ? 1 / 8 : 1 / 4,
      wide = thick ? 0.52 : 0.6;
    for (let n = 0; n < 3; n++) {
      const at = [0];
      for (let q = ceil((n / 3 - 1 / 8) / step) * step + 1 / 8 - n / 3; q < turns; q += step)
        if (q > step * 0.35 && q < turns - step * 0.35) at.push(q / turns);
      at.push(1);
      const angle = (t) => tau * (turns * t + n / 3);
      const line = at.map((t) => {
        const x = t * rows,
          i = min(Math.floor(x), rows - 1),
          r = R * w(t),
          q = angle(t);
        return path[i].clone().lerp(path[i + 1], x - i)
          .addScaledVector(frame[i].s, wide * sin(q) * r)
          .addScaledVector(frame[i].o, 0.24 * sin(2 * q) * r);
      });
      const [a, b] = thick ? [0.47, 0.42] : lod.sides > 3 ? [0.5, 0.44] : [0.54, 0.44];
      mesh.tube(line, (t, i) => [a, b].map((v) => v * R * sealed(t, i, line.length - 1) + 1e-5), thick ? lod.sides + 1 : 3, {
        centre, cell, at, shadow: (i) => sin(2 * angle(at[i])) < -0.72,
      });
    }
    return;
  }
  if (k === "twist") {
    const { path, total } = resample(points, (l) => max(4, ceil((l / p) * min(lod.twist, cord.u ? 4 : 9))));
    const frame = frames(path, centre),
      rows = path.length - 1,
      sides = cord.r > 125 && !cord.u && lod === detail.Sculpt ? 5 : 3,
      size = sides > 3 ? 0.56 : 0.62;
    for (let n = 0; n < 2; n++) {
      const angle = (i) => tau * ((total * i) / rows / p + n / 2);
      // The face against the other strand is never seen.
      const away = path.map((_, i) =>
        frame[i].s.clone().multiplyScalar(cos(angle(i))).addScaledVector(frame[i].o, sin(angle(i))),
      );
      const line = path.map((c, i) => c.clone().addScaledVector(away[i], 0.46 * R * w(i / rows)));
      mesh.tube(line, (t, i) => [size, size].map((v) => v * R * sealed(t, i, rows) + 1e-5), sides, {
        cell, away, open: true, shadow: (i) => sin(angle(i)) < -0.55,
      });
    }
    return;
  }
  if (k === "curl") {
    const from = (cord.f ?? 0) / 100,
      amp = cord.h * unit;
    const { path, total } = resample(points, (l) => max(5, ceil((l / p) * min(lod.curl, cord.u ? 4 : 9))));
    const frame = frames(path, centre);
    const line = path.map((c, i) => {
      const t = i / (path.length - 1),
        g = max(0, min(1, (t - from) / 0.22)),
        q = tau * ((total * t) / p) + (cord.o ?? 0) / 100;
      return c
        .clone()
        .addScaledVector(frame[i].s, cos(q) * amp * g)
        .addScaledVector(frame[i].o, sin(q) * amp * g * 0.8);
    });
    mesh.tube(line, (t) => [1.16 * R * w(t) + 1e-5, 0.7 * R * w(t) + 1e-5], 3, { centre, cell });
    return;
  }
  const d = (cord.d ?? 100) / 100;
  if (k === "loc") {
    const { path } = resample(points, (l) => max(3, ceil(l / lod.reach)));
    // Locs keep the uneven wrap of hair wound round a core.
    const bump = (i) => 1 + (cord.b ?? 6) * 0.01 * sin(i * 2.3 + cord.r + path[0].x * 900);
    mesh.tube(path, (t, i) => Array(2).fill(R * bump(i) * sealed(t, i, path.length - 1) + 1e-5), lod.sides + 1, { centre, cell });
    return;
  }
  // A long width profile holds bubbles, six steps each. Small builds take every
  // second step so their rings still land in the pinches.
  const bubbles = cord.w?.length > 20,
    steps = bubbles ? (cord.w.length - 1) / (lod === detail.Sculpt ? 1 : 2) : 0;
  const even = resample(points, (l) => steps || max(4, ceil(l / 0.005))).path,
    last = even.length - 1;
  const keep = bubbles ? even.map((_, i) => i) : sparse(even, even.map((_, i) => R * w(i / last)), lod.loose * (cord.u ? 1.6 : 1));
  const cloth = cord.m === "wrap";
  mesh.tube(
    keep.map((i) => even[i]),
    (t) => [R * w(t) + 1e-5, R * w(t) * d + 1e-5],
    (cloth ? lod.sides + 2 : cord.r < 40 || cord.u ? 3 : lod.sides) + (cord.x ?? 0),
    { centre, cell, at: keep.map((i) => i / last), flat: !centre ? 0.6 : 1, cloth: cloth && last * 0.005 },
  );
}

// Returns one mesh per material: hair, accent and wrap.
export function buildGroom(data, build = "Sculpt") {
  const lod = detail[build] ?? detail.Sculpt;
  const parts = {};
  for (const cord of data.cords) {
    if (!groomKinds.includes(cord.k)) throw Error("Unknown groom cord: " + cord.k);
    const key = cord.m === "wrap" ? "wrap" : cord.m ? "accent" : "hair";
    weave((parts[key] ??= new Mesh()), cord, lod);
  }
  return Object.fromEntries(
    Object.entries(parts).map(([key, m]) => [
      key,
      {
        pos: new Float32Array(m.pos),
        normal: new Float32Array(m.normal),
        uv: new Float32Array(m.uv),
        index: m.pos.length / 3 >= 65535 ? new Uint32Array(m.index) : new Uint16Array(m.index),
      },
    ]),
  );
}

export function accentMaterial(name, shade) {
  return {
    name,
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
        outlineWidthFactor: 0.0005,
        outlineColorFactor: [0.045, 0.012, 0.005],
        outlineLightingMixFactor: 0.1,
      },
    },
  };
}
// Ties take a deep shade of the hair and loose strands a lighter one.
export function accentMap(color) {
  const hair = rgb(color || "#4d2f1c"),
    size = 64,
    cell = size / accents.length;
  const colors = accents.map((name) =>
    name === "tie"
      ? hair.map((v) => v * 0.45 + 22)
      : name === "light"
        ? hair.map((v, k) => v * 0.45 + [190, 142, 100][k] * 0.55)
        : rgb(accentColors[name]),
  );
  const data = new Uint8Array(size * size * 3);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const c = colors[Math.floor(x / cell)],
        glint = y > 14 && y < 21 && accents[Math.floor(x / cell)] !== "light" ? 0.35 : 0;
      for (let k = 0; k < 3; k++)
        data[(y * size + x) * 3 + k] = round(min(255, c[k] + (255 - c[k]) * glint));
    }
  return encode({ data, width: size, height: size, channels: 3 });
}
