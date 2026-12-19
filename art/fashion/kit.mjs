// Shared parts of Mazat's scripted garments: the starter bodies and their
// landmarks, shell builders for tops and trousers, extra parts (collar, skirt,
// belt, hood) and the paint helpers. Each garment in garments/ is a short
// design made from these. See build_garments.mjs.
import { readBodies, units } from "./body.mjs";
import {
  bindNearest,
  blur,
  clip,
  dominant,
  grid,
  hang,
  inflate,
  loops,
  mix,
  normals,
  orient,
  region,
  relax,
  rigs,
  sample,
  smoothstep,
} from "./geometry.mjs";

export { units, rigs, mix, smoothstep };

export const bodies = await readBodies();
export const A = bodies.Astrid;
export const N = A.pos.length / 3;
export const at = (i) => [A.pos[3 * i], A.pos[3 * i + 1], A.pos[3 * i + 2]];
export const joint = Array.from({ length: N }, (_, i) => dominant(A.skin[i]));
export const is = (i, re) => re.test(joint[i]);
export const HEAD = /Head|Eye/,
  HAND = /Hand|Thumb|Index|Middle|Ring|Little/,
  FOOT = /Foot|Toe/,
  LOWLEG = /LowerLeg/,
  LEG = /UpperLeg|LowerLeg/,
  ARM = /UpperArm|LowerArm|Shoulder/,
  SLEEVE = /UpperArm|LowerArm|Hand/;

// Landmarks on the female starter (Astrid units). Front is +z, arms run
// along x in the T-pose.
export let wrist = 9;
for (let i = 0; i < N; i++) if (is(i, HAND)) wrist = Math.min(wrist, Math.abs(A.pos[3 * i]));
export const arm = { y: 1.23, z: -0.024 };
export const height = { crotch: 0.78, waist: 1.04, bust: 1.12, shoulder: 1.22, knee: 0.44, ankle: 0.09 };

// Average leg axis by height, for flared trouser legs.
export const legAxis = (() => {
  const bins = new Map();
  for (let i = 0; i < N; i++) {
    if (!is(i, LEG)) continue;
    const [x, y, z] = at(i);
    const k = Math.round(y / 0.02);
    const b = bins.get(k) ?? { x: 0, z: 0, n: 0 };
    b.x += Math.abs(x);
    b.z += z;
    b.n++;
    bins.set(k, b);
  }
  return (y) => {
    const k = Math.round(y / 0.02);
    for (let d = 0; d < 8; d++)
      for (const j of [k - d, k + d]) {
        const b = bins.get(j);
        if (b) return [b.x / b.n, b.z / b.n];
      }
    return [0.08, 0];
  };
})();

export const frontness = (z) => smoothstep(-0.02, 0.05, z);
export const horizontal = ([x, , z], cz = 0.01) => {
  const l = Math.hypot(x, z - cz) || 1;
  return [x / l, 0, (z - cz) / l];
};
export const aroundArm = ([x, y, z]) => {
  const l = Math.hypot(y - arm.y, z - arm.z) || 1;
  return [0, (y - arm.y) / l, (z - arm.z) / l];
};
// Where the arm meets the torso. Cloth there must not web across the gap.
export const armpit = ([x, y]) =>
  smoothstep(0.05, 0.0, Math.abs(Math.abs(x) - 0.15) - 0.03) * smoothstep(0.05, 0.0, Math.abs(y - 1.17) - 0.03);
export const add = (a, b, s = 1) => a.map((v, k) => v + b[k] * s);
export const scale = (a, s) => a.map((v) => v * s);

export function base(mesh, i) {
  return [mesh.base.Astrid[3 * i], mesh.base.Astrid[3 * i + 1], mesh.base.Astrid[3 * i + 2]];
}
export function pos(part, i, rig = "Astrid") {
  return [part.pos[rig][3 * i], part.pos[rig][3 * i + 1], part.pos[rig][3 * i + 2]];
}
export function vnorm(part, i, rig = "Astrid") {
  return [part.vnormal[rig][3 * i], part.vnormal[rig][3 * i + 1], part.vnormal[rig][3 * i + 2]];
}
export const Y = (part, i) => part.pos.Astrid[3 * i + 1];
export function topLoop(mesh) {
  const all = loops(mesh);
  const mean = (l) => l.reduce((s, i) => s + mesh.base.Astrid[3 * i + 1], 0) / l.length;
  const centered = all.filter((l) => Math.abs(l.reduce((s, i) => s + mesh.base.Astrid[3 * i], 0) / l.length) < 0.05);
  return centered.sort((a, b) => mean(b) - mean(a))[0];
}

// ------------------------------------------------------------ necklines ----
// Each returns a field that is positive below the neckline.
export const necklines = {
  // Open V at the front, for collared shirts.
  vee: (depth = 1.165, back = 1.292) => ([x, y, z]) => {
    const a = Math.abs(x);
    const front = depth + 0.11 * smoothstep(0, 0.075, a);
    const b = back - 0.012 * smoothstep(0.03, 0.08, a);
    return mix(b, front, frontness(z)) - y;
  },
  // Round neck sitting at the base of the neck.
  crew: (front = 1.262, back = 1.302) => ([x, y, z]) =>
    mix(back, front, frontness(z)) - y - 0.004 * smoothstep(0.03, 0.08, Math.abs(x)),
  // Lower, wide scoop.
  scoop: (depth = 1.2, back = 1.27) => ([x, y, z]) => {
    const a = Math.abs(x);
    const front = depth + 0.07 * smoothstep(0.02, 0.1, a) ** 1.5;
    return mix(back, front, frontness(z)) - y;
  },
};

// ---------------------------------------------------------------- shells ---
// A top cut from the skin: hem height, sleeve end (|x| from the centre; 0.15
// is sleeveless), a neckline field and how far it covers the thighs. It is
// lifted by `offset`, shifted by `extra`, draped, hung from the chest and
// given tube sleeves.
export function topShell({
  neck,
  hem,
  sleeve,
  thigh = 0.8,
  iterations = 150,
  offset,
  extra,
  max,
  min,
  hang: [drop, gap],
  sleeves,
  relax: settle,
}) {
  const body = region(bodies, (i) => {
    if (is(i, HEAD) || is(i, HAND) || is(i, FOOT) || is(i, LOWLEG)) return false;
    return !is(i, /UpperLeg/) || A.pos[3 * i + 1] > thigh;
  });
  const shell = clip(body, (i) => {
    const p = base(body, i);
    return Math.min(p[1] - hem, sleeve - Math.abs(p[0]), neck(p));
  });
  inflate(shell, {
    units,
    iterations,
    max: (i) => max(base(shell, i), i),
    offset: (i) => offset(base(shell, i), i),
    extra: extra ? (i) => extra(base(shell, i), i) : undefined,
    min: (i) => min(base(shell, i), i),
  });
  hangTorso(shell, drop, gap);
  if (sleeves) smoothSleeves(shell, sleeves[0], sleeves[1]);
  relax(shell, { units, iterations: settle.iterations, min: (i) => settle.min(base(shell, i), i) });
  normals(shell);
  return shell;
}

// Trousers or shorts cut from the waist to `hem`. `flare(y)` pushes each leg
// out from its own axis; the inner leg takes 30% of it.
export function pantsShell({ waist, hem, iterations = 60, offset, flare, max, min = () => 0.005 }) {
  const body = region(bodies, (i) => {
    if (is(i, HEAD) || is(i, HAND) || is(i, FOOT) || is(i, ARM)) return false;
    return A.pos[3 * i + 1] < 1.06;
  });
  const shell = clip(body, (i) => {
    const p = base(body, i);
    return Math.min(waist(p), p[1] - hem);
  });
  inflate(shell, {
    units,
    iterations,
    max: (i) => max(base(shell, i), i),
    offset: (i) => offset(base(shell, i), i),
    extra: (i) => {
      const p = base(shell, i);
      if (p[1] > 0.78) return null;
      const side = Math.sign(p[0]) || 1;
      const [cx, cz] = legAxis(p[1]);
      const dx = p[0] - side * cx,
        dz = p[2] - cz;
      const l = Math.hypot(dx, dz) || 1;
      const inner = dx * side < 0 ? 0.3 : 1;
      const f = flare(p[1]) * inner;
      return [(dx / l) * f, 0, (dz / l) * f];
    },
    min: (i) => min(base(shell, i), i),
  });
  normals(shell);
  return shell;
}

// Sleeves are smooth tubes: each point clears the widest part of the arm
// within `span` along it, measured around the arm's own axis.
export function smoothSleeves(shell, span, gap) {
  const bins = 48,
    step = 0.01;
  for (const rig of rigs) {
    const u = units[rig],
      b = bodies[rig];
    const axis = new Map(),
      table = new Map();
    for (let j = 0; j < N; j++) {
      if (!is(j, SLEEVE)) continue;
      const a = Math.abs(b.pos[3 * j]) / u;
      if (a < 0.17) continue;
      const k = Math.round(a / step);
      const c = axis.get(k) ?? [0, 0, 0];
      c[0] += b.pos[3 * j + 1];
      c[1] += b.pos[3 * j + 2];
      c[2]++;
      axis.set(k, c);
    }
    const center = (a) => {
      const k = Math.round(a / step);
      for (let d = 0; d < 10; d++)
        for (const q of [k - d, k + d]) {
          const c = axis.get(q);
          if (c) return [c[0] / c[2], c[1] / c[2]];
        }
      return [arm.y * u, arm.z * u];
    };
    const angle = (y, z, c) => Math.round(((Math.atan2(z - c[1], y - c[0]) / (2 * Math.PI)) * bins + bins) % bins) % bins;
    for (let j = 0; j < N; j++) {
      if (!is(j, SLEEVE)) continue;
      const a = Math.abs(b.pos[3 * j]) / u;
      if (a < 0.17) continue;
      const c = center(a),
        y = b.pos[3 * j + 1],
        z = b.pos[3 * j + 2];
      const k = Math.round(a / step);
      if (!table.has(k)) table.set(k, new Float64Array(bins));
      const t = table.get(k),
        ang = angle(y, z, c),
        r = Math.hypot(y - c[0], z - c[1]);
      for (let d = -2; d <= 2; d++) t[(ang + d + bins) % bins] = Math.max(t[(ang + d + bins) % bins], r * Math.cos((2 * Math.PI * d) / bins));
    }
    for (const [k, t] of table) table.set(k, blur(t));
    const p = shell.pos[rig];
    for (let i = 0; i < shell.n; i++) {
      const a0 = Math.abs(base(shell, i)[0]);
      const w = smoothstep(0.15, 0.21, a0);
      if (!w) continue;
      const a = Math.abs(p[3 * i]) / u;
      const c = center(a),
        y = p[3 * i + 1],
        z = p[3 * i + 2];
      const th = Math.atan2(z - c[1], y - c[0]);
      let want = 0;
      for (let k = Math.round((a - span) / step); k <= Math.round((a + span) / step); k++) {
        const t = table.get(k);
        if (t) want = Math.max(want, sample(t, th));
      }
      want += gap * u;
      const r = Math.hypot(y - c[0], z - c[1]);
      if (want <= r || r < 1e-6) continue;
      const s = 1 + (w * (want - r)) / r;
      p[3 * i + 1] = c[0] + (y - c[0]) * s;
      p[3 * i + 2] = c[1] + (z - c[1]) * s;
    }
  }
}
export function hangTorso(shell, drop, gap) {
  hang(shell, bodies, {
    units,
    drop,
    gap,
    torso: (j) => !is(j, ARM) && !is(j, HAND) && !is(j, HEAD) && !is(j, LOWLEG),
    weight: (i) => {
      const [x, y] = base(shell, i);
      return smoothstep(0.175, 0.135, Math.abs(x)) * smoothstep(1.23, 1.16, y);
    },
  });
}

// ---------------------------------------------------------------- parts ----
// Camp collar: a stand and a fall laid over the shell from the neckline,
// open at the front below `open`.
export function campCollar(shell, { open = 1.185, rows = 4 } = {}) {
  const neckLoop = topLoop(shell);
  const start = neckLoop.reduce((b, i, k) => (Y(shell, i) < Y(shell, neckLoop[b]) ? k : b), 0);
  const ordered = [...neckLoop.slice(start), ...neckLoop.slice(0, start)];
  const chain = ordered.filter((i) => Y(shell, i) > open);
  const collar = grid(rows, chain.length, (r, c, rig) => collarPoint(shell, chain, c, r, rig), {
    uv: (r, c) => [0.02 + (0.96 * c) / (chain.length - 1), 0.1 + 0.8 * (r / (rows - 1))],
  });
  collar.skin = [];
  for (let r = 0; r < rows; r++) for (const i of chain) collar.skin.push(shell.skin[i]);
  orient(collar, (i) => vnorm(shell, chain[i % chain.length]));
  normals(collar);
  return collar;
}
function collarPoint(shell, chain, c, r, rig) {
  const u = units[rig];
  const i = chain[c];
  const prev = chain[Math.max(0, c - 1)],
    next = chain[Math.min(chain.length - 1, c + 1)];
  // The neckline zigzags a little where the clip crosses small triangles.
  // Average the position and normal along it so the collar rolls evenly.
  const near = [prev, i, next];
  const P = [0, 1, 2].map((k) => near.reduce((s, j) => s + pos(shell, j, rig)[k], 0) / 3);
  const n0 = [0, 1, 2].map((k) => near.reduce((s, j) => s + vnorm(shell, j, rig)[k], 0));
  const Nn = n0.map((v) => v / (Math.hypot(...n0) || 1));
  // The fall turns out from the neck and down over the shirt.
  const out = [P[0], 0, P[2] + 0.01 * u];
  const lo = Math.hypot(out[0], out[2]) || 1;
  let D = [out[0] / lo, -0.8, out[2] / lo];
  const l = Math.hypot(...D);
  D = D.map((v) => v / l);
  const z = base(shell, i)[2];
  const w = (0.038 + 0.014 * smoothstep(0.02, 0.09, z)) * u;
  const rowsAt = [
    add(P, Nn, 0.002 * u),
    add(add(P, Nn, 0.009 * u), [0, 1, 0], 0.006 * u),
    add(add(P, D, 0.55 * w), Nn, 0.011 * u),
    add(add(P, D, w), Nn, 0.007 * u),
  ];
  return rowsAt[r];
}

// A skirt: a tube around both legs from `top` down to `hem`, clearing the
// body by `clear(y)` (Astrid metres, height in Astrid units) and never
// narrowing on the way down. Skinned from the hips into the thighs.
export function tubeSkirt({ top, hem, clear, cols = 64, step = 0.02, spread = 0.62 }) {
  const rowsN = Math.round((top - hem) / step) + 1;
  const tubeR = {};
  for (const rig of rigs) {
    const b = bodies[rig],
      u = units[rig];
    const r = [];
    let carry = new Float64Array(cols);
    for (let row = 0; row < rowsN; row++) {
      const y = (top - row * step) * u;
      const env = new Float64Array(cols);
      for (let j = 0; j < b.pos.length / 3; j++) {
        const py = b.pos[3 * j + 1];
        if (Math.abs(py - y) > 0.016 * u || Math.abs(b.pos[3 * j]) > 0.32 * u) continue;
        const x = b.pos[3 * j],
          z = b.pos[3 * j + 2] - 0.01 * u;
        for (let c = 0; c < cols; c++) {
          const th = (2 * Math.PI * c) / cols;
          env[c] = Math.max(env[c], x * Math.sin(th) - z * Math.cos(th));
        }
      }
      carry = carry.map((v, c) => Math.max(v, env[c]));
      const t = top - row * step;
      r.push(Array.from(carry, (v) => v + clear(t) * u));
    }
    tubeR[rig] = r;
  }
  const tube = grid(
    rowsN,
    cols + 1,
    (row, c, rig) => {
      const u = units[rig];
      const th = (2 * Math.PI * c) / cols;
      const rr = tubeR[rig][row][c % cols];
      return [Math.sin(th) * rr, (top - row * step) * u, 0.01 * u - Math.cos(th) * rr];
    },
    { uv: (row, c) => [c / cols, 0.03 + (0.94 * row) / (rowsN - 1)] },
  );
  orient(tube, (i) => horizontal([tube.pos.Astrid[3 * i], 0, tube.pos.Astrid[3 * i + 2]]));
  bindNearest(tube, A, {
    pick: (i) => {
      const [x, y] = [tube.pos.Astrid[3 * i], tube.pos.Astrid[3 * i + 1]];
      const amount = spread * smoothstep(0.92, 0.62, y),
        side = 0.5 + 0.5 * Math.tanh(x / 0.085);
      const s = new Map([["J_Bip_C_Hips", 1 - amount]]);
      if (amount > 0) {
        s.set("J_Bip_L_UpperLeg", amount * side);
        s.set("J_Bip_R_UpperLeg", amount * (1 - side));
      }
      if (y > 0.97) s.set("J_Bip_C_Spine", 0.3), s.set("J_Bip_C_Hips", 0.7);
      return s;
    },
  });
  normals(tube);
  return tube;
}

// A band around the parts below it, between two heights.
export function band(parts, rows, { pad = 0.005, cols = 64 } = {}) {
  const [hi, lo] = [Math.max(...rows), Math.min(...rows)];
  const R = {};
  for (const rig of rigs) {
    const u = units[rig];
    const bins = new Float64Array(cols);
    const consider = (x, y, z) => {
      if (y < (lo - 0.011) * u || y > (hi + 0.013) * u) return;
      const th = Math.atan2(x, -(z - 0.01 * u));
      const c = Math.round(((th + 2 * Math.PI) % (2 * Math.PI)) / ((2 * Math.PI) / cols)) % cols;
      bins[c] = Math.max(bins[c], Math.hypot(x, z - 0.01 * u));
    };
    for (const part of parts)
      for (let i = 0; i < part.n; i++)
        consider(part.pos[rig][3 * i], part.pos[rig][3 * i + 1], part.pos[rig][3 * i + 2]);
    for (let pass = 0; pass < 3; pass++)
      for (let c = 0; c < cols; c++)
        if (!bins[c]) bins[c] = Math.max(bins[(c + cols - 1) % cols], bins[(c + 1) % cols]);
    let r = Array.from(bins);
    for (let pass = 0; pass < 2; pass++)
      r = r.map((v, c) => Math.max(v, (r[(c + cols - 1) % cols] + 2 * v + r[(c + 1) % cols]) / 4));
    R[rig] = r.map((v) => v + pad * u);
  }
  const part = grid(
    rows.length,
    cols + 1,
    (row, c, rig) => {
      const u = units[rig];
      const th = (2 * Math.PI * c) / cols;
      const rr = R[rig][c % cols];
      return [Math.sin(th) * rr, rows[row] * u, 0.01 * u - Math.cos(th) * rr];
    },
    { uv: (row, c) => [c / cols, 0.2 + (0.6 * row) / (rows.length - 1)] },
  );
  orient(part, (i) => horizontal([part.pos.Astrid[3 * i], 0, part.pos.Astrid[3 * i + 2]]));
  bindNearest(part, A, { filter: (j) => /Hips|Spine/.test(joint[j]) });
  normals(part);
  return part;
}

// A hood, lowered and resting on the upper back, built around the shell's
// neckline. `size` scales its profile.
export function loweredHood(shell, { size = 1, span = 1.75, cols = 25, rows = 11 } = {}) {
  const ring = topLoop(shell);
  const profile = [
    [0, 0],
    [0.012, 0.03],
    [0.05, 0.046],
    [0.09, 0.016],
    [0.106, -0.04],
    [0.096, -0.1],
  ].map(([a, b]) => [a * size, b * size]);
  const curve = (t) => {
    const s = t * (profile.length - 1),
      k = Math.min(profile.length - 2, Math.floor(s)),
      f = s - k;
    const p0 = profile[Math.max(0, k - 1)],
      p1 = profile[k],
      p2 = profile[k + 1],
      p3 = profile[Math.min(profile.length - 1, k + 2)];
    return [0, 1].map(
      (d) =>
        0.5 *
        (2 * p1[d] +
          (-p0[d] + p2[d]) * f +
          (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * f * f +
          (-p0[d] + 3 * p1[d] - 3 * p2[d] + p3[d]) * f * f * f),
    );
  };
  const neckAt = {};
  for (const rig of rigs) {
    const pts = ring.map((i) => pos(shell, i, rig));
    const cz = pts.reduce((s, p) => s + p[2], 0) / pts.length;
    const polar = pts
      .map((p) => ({ th: Math.atan2(p[0], -(p[2] - cz)), r: Math.hypot(p[0], p[2] - cz), y: p[1] }))
      .sort((a, b) => a.th - b.th);
    neckAt[rig] = (th) => {
      let k = polar.findIndex((q) => q.th >= th);
      if (k <= 0) k = Math.max(1, k < 0 ? polar.length - 1 : 1);
      const a = polar[k - 1],
        b = polar[k],
        f = Math.max(0, Math.min(1, (th - a.th) / (b.th - a.th || 1)));
      return { r: mix(a.r, b.r, f), y: mix(a.y, b.y, f), cz };
    };
  }
  const hood = grid(
    rows,
    cols,
    (row, c, rig) => {
      const u = units[rig];
      const th = -span + (2 * span * c) / (cols - 1);
      const { r, y, cz } = neckAt[rig](th);
      const amp = 0.3 + 0.7 * Math.cos((th / span) * (Math.PI / 2)) ** 0.7;
      const [out, up] = curve(row / (rows - 1));
      const R = [Math.sin(th), 0, -Math.cos(th)];
      return [R[0] * (r + out * amp * u), y + up * amp * u, cz + R[2] * (r + out * amp * u)];
    },
    { uv: (row, c) => [0.02 + (0.96 * c) / (cols - 1), 0.04 + (0.92 * row) / (rows - 1)] },
  );
  // Rest it on the shell rather than inside it.
  for (const rig of rigs) {
    const u = units[rig];
    for (let pass = 0; pass < 3; pass++)
      for (let i = 0; i < hood.n; i++) {
        const p = hood.pos[rig].subarray(3 * i, 3 * i + 3);
        let best = 9,
          q = 0;
        for (let j = 0; j < shell.n; j++) {
          const d = (shell.pos[rig][3 * j] - p[0]) ** 2 + (shell.pos[rig][3 * j + 1] - p[1]) ** 2 + (shell.pos[rig][3 * j + 2] - p[2]) ** 2;
          if (d < best) (best = d), (q = j);
        }
        const n = vnorm(shell, q, rig);
        const d = (p[0] - shell.pos[rig][3 * q]) * n[0] + (p[1] - shell.pos[rig][3 * q + 1]) * n[1] + (p[2] - shell.pos[rig][3 * q + 2]) * n[2];
        if (d < 0.008 * u && Math.sqrt(best) < 0.06 * u) for (let k = 0; k < 3; k++) p[k] += n[k] * (0.008 * u - d);
      }
  }
  orient(hood, (i) => {
    const p = hood.pos.Astrid;
    return horizontal([p[3 * i], 0, p[3 * i + 2]], -0.02);
  });
  bindNearest(hood, { pos: shell.pos.Astrid, skin: shell.skin }, { k: 4 });
  normals(hood);
  return hood;
}

// ---------------------------------------------------------------- paint ----
// Maps are painted light neutral so tints dye them. P, S and T are the
// primary, secondary and accent fabrics, and the dye zones 1, 2 and 3.
export const P = [224, 221, 216],
  S = [200, 196, 190],
  T = [245, 243, 239];
export const line = (d, w) => Math.max(0, 1 - Math.abs(d) / w);
export const stitch = (c, amount) => c.map((v) => v * (1 - 0.2 * amount));
export function dash(t, period = 0.008) {
  return (t / period) % 1 < 0.6 ? 1 : 0;
}
// Round buttons down the centre front at the given heights.
export function buttons(x, y, z, heights, { dx = 0, r0 = 0.0058 } = {}) {
  if (z <= 0) return null;
  for (const by of heights) {
    const r = Math.hypot(x - dx, y - by);
    if (r < r0) {
      const holes = r < 0.0022 && Math.min(Math.hypot(x - dx - 0.0012, y - by), Math.hypot(x - dx + 0.0012, y - by)) < 0.0007;
      return { c: T, zone: 3, ink: Math.max(line(r - (r0 - 0.0006), 0.0009), holes ? 0.8 : 0) };
    }
  }
  return null;
}
// A simple label for a part with no details of its own.
export const plain = (c = P) => () => ({ c });

// Waistband, loops, fly and front pockets, shared with other trousers.
export function paintWaist([x, y, z], waist, c, zone, ink) {
  const a = Math.abs(x);
  if (y > waist - 0.032) {
    (c = S), (zone = 2);
    ink = Math.max(ink, line(y - (waist - 0.032), 0.0013), line(y - (waist - 0.005), 0.0011) * dash(x + z));
    // Belt loops.
    const th = Math.atan2(x, z);
    for (const t of [0.75, 1.6, 2.6, Math.PI, -0.75, -1.6, -2.6])
      if (Math.abs(th - t) < 0.045 || Math.abs(th - t + 2 * Math.PI) < 0.045) ink = Math.max(ink, 0.35);
    if (z > 0 && Math.hypot(x, y - (waist - 0.016)) < 0.0065) (c = T), (zone = 3), (ink = line(Math.hypot(x, y - (waist - 0.016)) - 0.006, 0.001));
  }
  // Fly and front pockets.
  if (z > 0.02 && y > 0.86 && y < waist - 0.032) {
    const fly = y > 0.885 ? line(x - 0.024, 0.0012) : line(Math.hypot(x - 0.0, y - 0.885) - 0.024, 0.0012) * (x > 0 ? 1 : 0);
    ink = Math.max(ink, fly * dash(y + x));
    const t = (waist - 0.032 - y) / 0.075;
    if (t > 0 && t < 1) ink = Math.max(ink, line(a - mix(0.07, 0.115, t), 0.0014));
  }
  return { c, zone, ink };
}
