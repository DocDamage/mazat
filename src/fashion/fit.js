// Garment adjustments. Each control reshapes the fitted stock mesh in the bind
// pose, before layering, skinning fixes and body sculpting. The travel allowed
// for each cut is measured by tools/fashion/measure.mjs and saved in cuts.json.
import cuts from "./cuts.json" with { type: "json" };

export const fashionLabels = {
  hemLength: "Hem length",
  flare: "Flare",
  garmentEase: "Looseness",
  sleeveLength: "Sleeve length",
  cuffWidth: "Sleeve width",
};
// Chibi reshapes its clothes for its own proportions. Saved edits wait there.
export const fashionBuilds = ["Sculpt", "PS2"];
const record = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const clamp = (x) => Math.max(0, Math.min(1, x));
const smooth = (x, a, b) => {
  const u = clamp((x - a) / (b - a));
  return u * u * (3 - 2 * u);
};

// Finishes of one cut share their mesh, so they share their controls.
export function fashionControls(row, build = "Sculpt") {
  const cut = row?.parts?.length && cuts[row.family ?? row.id];
  if (!cut || !fashionBuilds.includes(build)) return {};
  return Object.fromEntries(
    Object.entries(cut).map(([key, c]) => [
      key,
      { ...c, min: c.less ? -100 : 0, max: c.more ? 100 : 0 },
    ]),
  );
}

// Reject settings that could not have come from the editor.
export function validateFashion(p, catalog) {
  const fashion = p.fashion;
  if (fashion === undefined) return;
  if (p.base === "import")
    throw Error("Garment adjustments require a fitted starter.");
  if (
    !record(fashion) ||
    fashion.version !== 1 ||
    !record(fashion.edits) ||
    Object.keys(fashion).some((k) => k !== "version" && k !== "edits")
  )
    throw Error("Invalid garment adjustments.");
  for (const [id, values] of Object.entries(fashion.edits)) {
    if (!record(values)) throw Error("Invalid garment adjustments: " + id);
    const row = catalog?.find((r) => r.id === id);
    if (catalog && !row) throw Error("Unknown garment: " + id);
    const controls = row && fashionControls(row);
    for (const [key, v] of Object.entries(values)) {
      if (!Object.hasOwn(fashionLabels, key))
        throw Error("Unknown garment control: " + key);
      const c = controls
        ? Object.hasOwn(controls, key) && controls[key]
        : { min: -100, max: 100 };
      if (!c) throw Error(id + " does not support " + key + ".");
      if (!Number.isInteger(v) || v < c.min || v > c.max)
        throw Error(key + " must be a whole number from " + c.min + " to " + c.max + ".");
    }
  }
}

export function setFashion(p, id, key, value) {
  p.fashion ??= { version: 1, edits: {} };
  const values = (p.fashion.edits[id] ??= {});
  if (value) values[key] = value;
  else delete values[key];
  pruneFashion(p);
}

// Drop adjustments for clothes no longer worn. A new finish of the same cut
// keeps them.
export function pruneFashion(p, catalog = [], previous = {}) {
  if (!p.fashion) return;
  const { edits } = p.fashion,
    wear = p.wear ?? {};
  const cut = (id) => {
    const row = catalog.find((r) => r.id === id);
    return row && (row.family ?? row.id);
  };
  for (const [slot, id] of Object.entries(wear)) {
    const old = previous[slot];
    if (old && old !== id && edits[old] && cut(old) && cut(old) === cut(id))
      edits[id] = edits[old];
  }
  const worn = new Set(Object.values(wear));
  for (const [id, values] of Object.entries(edits))
    if (!worn.has(id) || !Object.keys(values).length) delete edits[id];
  if (!Object.keys(edits).length) delete p.fashion;
}

// The travel of each control in metres on the Astrid rig.
export function fashionMoves(p, row) {
  const values = p.fashion?.edits?.[row.id];
  if (!values) return null;
  const moves = [];
  for (const [key, c] of Object.entries(fashionControls(row, p.build))) {
    const v = Math.max(c.min, Math.min(c.max, values[key] ?? 0));
    if (v) moves.push({ ...c, key, amount: (v / 100) * (v < 0 ? c.less : c.more) });
  }
  return moves.length ? moves : null;
}

// Every shift is read from the original point. The controls add up in any
// order and parts of one garment stay in register.
const arm = { y: 1.23, z: -0.024 },
  leg = 0.076;
function displace(moves, x, y, z, out) {
  let dx = 0,
    dy = 0,
    dz = 0;
  const side = x < 0 ? -1 : 1,
    a = Math.abs(x);
  for (const { key, from, to, amount, legs } of moves) {
    if (key === "hemLength") {
      const t = (from - y) / (from - to);
      if (t > 0)
        dy -=
          amount *
          (t < 1 ? t ** 1.5 : 1.5 * t - 0.5) *
          (1 - smooth(a, from > 1 ? 0.15 : 0.28, from > 1 ? 0.21 : 0.36));
    } else if (key === "flare") {
      const t = clamp((from - y) / (from - to)) * (1 - smooth(a, 0.28, 0.36));
      if (!t) continue;
      const cx = legs ? side * leg : 0,
        cz = legs ? -0.02 : 0.01;
      const rx = x - cx,
        rz = z - cz;
      const r = Math.hypot(rx, rz, 0.02);
      // Keep the two trouser legs from growing through each other.
      const inner = legs && rx * side < 0 ? 0.25 : 1;
      dx += (amount * t ** 1.3 * inner * rx) / r;
      dz += (amount * t ** 1.3 * rz) / r;
    } else if (key === "garmentEase") {
      const t = smooth(y, 1.2, 1.09) * (1 - smooth(a, 0.145, 0.2));
      const r = Math.hypot(x, z - 0.03, 0.02);
      dx += (amount * t * x) / r;
      dz += (amount * t * (z - 0.03)) / r;
    } else if (key === "sleeveLength") {
      const t = (a - from) / (to - from);
      if (t > 0) dx += side * amount * (t < 1 ? t ** 1.5 : 1.5 * t - 0.5);
    } else if (key === "cuffWidth") {
      const t = clamp((a - from) / (to - from));
      if (!t) continue;
      const ry = y - arm.y,
        rz = z - arm.z,
        r = Math.hypot(ry, rz, 0.01);
      dy += (amount * t ** 1.3 * ry) / r;
      dz += (amount * t ** 1.3 * rz) / r;
    }
  }
  out[0] = x + dx;
  out[1] = y + dy;
  out[2] = z + dz;
}

// Returns new arrays. The sources point into the shared library cache.
export function shapeGarment(source, sourceNormal, moves, unit = 1) {
  const pos = source.slice(),
    normal = sourceNormal.slice();
  const h = 1e-4,
    at = [0, 0, 0],
    step = [0, 0, 0],
    J = new Float64Array(9);
  for (let i = 0; i < pos.length; i += 3) {
    const p = [source[i] / unit, source[i + 1] / unit, source[i + 2] / unit];
    displace(moves, ...p, at);
    if (at.every((v, k) => Math.abs(v - p[k]) < 1e-9)) {
      let near = false;
      for (let k = 0; k < 3 && !near; k++) {
        const q = p.slice();
        q[k] += h;
        displace(moves, ...q, step);
        near = step.some((v, j) => Math.abs(v - q[j]) > 1e-7);
      }
      if (!near) continue;
    }
    for (let k = 0; k < 3; k++) {
      const q = p.slice();
      q[k] += h;
      displace(moves, ...q, step);
      for (let j = 0; j < 3; j++) J[3 * j + k] = (step[j] - at[j]) / h;
      pos[i + k] = at[k] * unit;
    }
    // Normals follow the cofactors of the Jacobian.
    const [a, b, c, d, e, f, g, l, m] = J;
    const n = [normal[i], normal[i + 1], normal[i + 2]];
    const t = [
      (e * m - f * l) * n[0] + (f * g - d * m) * n[1] + (d * l - e * g) * n[2],
      (c * l - b * m) * n[0] + (a * m - c * g) * n[1] + (b * g - a * l) * n[2],
      (b * f - c * e) * n[0] + (c * d - a * f) * n[1] + (a * e - b * d) * n[2],
    ];
    const length = Math.hypot(...t);
    if (length > 1e-9) for (let k = 0; k < 3; k++) normal[i + k] = t[k] / length;
  }
  return { pos, normal };
}
