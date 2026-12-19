// Halter neck top: open-shoulder cropped halter bodice with a low open back
// and a separate neck strap hugging each rig's neck seamlessly.
import {
  A, ARM, FOOT, HAND, HEAD, LOWLEG, N, P, S, T, at, base, bodies, dash,
  frontness, is, joint, line, mix, pos, rigs, smoothstep, stitch, units,
} from "../kit.mjs";
import {
  bindNearest, clip, grid, inflate, normals, orient, region, relax,
} from "../geometry.mjs";

export const id = "Tops-halter-top";
export const slot = "Tops";
export const names = ["Halter neck top", "Bodice", "Neck strap"];
export const tints = ["Teal", "Teal"];

const hem = 1.035;
const apexY = 1.238;
const apexX = 0.04;
const backY = 1.128;

// Halter bodice field: positive on the front diamond/triangle rising from the
// side chest up to the front neck apex, wrapping into a low straight back band.
export function halterField({ hemY, topY, halfApex = 0.04, sideY = 1.158, sideX = 0.12, backBand = 1.128, dip = 0 }) {
  return ([x, y, z]) => {
    const a = Math.abs(x);
    const t = smoothstep(halfApex, sideX, a);
    const frontTop = mix(topY, sideY, t ** 1.15) - dip * (1 - smoothstep(0, 0.032, a));
    const backTop = backBand + 0.025 * smoothstep(0.06, sideX, a);
    const upper = mix(backTop, frontTop, frontness(z));
    return Math.min(upper - y, y - hemY);
  };
}

// Builds a fitted sleeveless torso bodice excluding arms and shoulders so
// neither Astrid nor Rimor gets side-chest clipping or armhole webbing.
export function buildSleevelessBodice({ field, offset, min, max, relaxMin = 0.005, excludeShoulder = true, iterations = 130 }) {
  const drop = excludeShoulder ? /UpperArm|LowerArm|Shoulder/ : /UpperArm|LowerArm/;
  const body = region(bodies, (i) => {
    if (is(i, HEAD) || is(i, HAND) || is(i, FOOT) || is(i, LOWLEG) || is(i, drop)) return false;
    return !is(i, /UpperLeg/) || A.pos[3 * i + 1] > 0.85;
  });
  const shell = clip(body, (i) => field(base(body, i)));
  inflate(shell, {
    units,
    iterations,
    max: (i) => max(base(shell, i), i),
    offset: (i) => offset(base(shell, i), i),
    min: (i) => min(base(shell, i), i),
  });
  relax(shell, { units, iterations: 8, min: () => relaxMin });
  normals(shell);
  return shell;
}

// Builds a halter strap wrapping from the left front bodice apex up around the
// back of each rig's actual neck and down to the right front bodice apex.
export function halterStrap(shell, { width = 0.013, clear = 0.0028, neckY = 1.294, sideX = 0.034, frontEndY = apexY - 0.008, cols = 46, rows = 4 } = {}) {
  const anchor = {};
  const neckInfo = {};
  for (const rig of rigs) {
    const u = units[rig];
    const b = bodies[rig];
    // Find actual left/right top-front anchor vertices on the built shell.
    const findAnchor = (sign) => {
      let best = -1,
        score = -1e9;
      for (let i = 0; i < shell.n; i++) {
        const p = pos(shell, i, rig);
        if (p[2] < 0) continue;
        const dx = Math.abs(p[0] - sign * sideX * u);
        const s = p[1] - dx * 2.2;
        if (s > score) (score = s), (best = i);
      }
      return pos(shell, best, rig);
    };
    anchor[rig] = { L: findAnchor(1), R: findAnchor(-1) };

    // Fit a tight ellipse to the narrow neck slice around neckY (ignoring shoulders below).
    let xMax = 0,
      zMin = 9,
      zMax = -9;
    for (let j = 0; j < N; j++) {
      const y = b.pos[3 * j + 1] / u;
      if (Math.abs(y - neckY) > 0.014) continue;
      const x = Math.abs(b.pos[3 * j] / u);
      if (x > 0.07) continue;
      const z = b.pos[3 * j + 2] / u;
      xMax = Math.max(xMax, x);
      zMin = Math.min(zMin, z);
      zMax = Math.max(zMax, z);
    }
    const cz = ((zMin + zMax) * 0.5) * u;
    const rx = Math.max(0.032, xMax) * u;
    const rz = Math.max(0.03, (zMax - zMin) * 0.5) * u;
    neckInfo[rig] = { cz, rx, rz };
  }

  // Wrap cleanly around the back of the neck, then angle straight down the collarbone.
  const frontAngle = 1.62;
  const strap = grid(
    rows,
    cols,
    (row, col, rig) => {
      const u = units[rig];
      const s = col / (cols - 1); // 0 = L front, 0.5 = nape, 1 = R front
      const th = mix(frontAngle, -frontAngle, s);
      const side = Math.abs(th) / frontAngle; // 0 = nape, 1 = front anchor
      const { cz, rx, rz } = neckInfo[rig];
      const pad = (clear + 0.0012 * smoothstep(0.6, 1.0, side)) * u;
      const nx = Math.sin(th) * (rx + pad);
      const nz = cz - Math.cos(th) * (rz + pad);
      const ny = (neckY - 0.018 * smoothstep(0.25, 0.85, side)) * u;

      const end = th >= 0 ? anchor[rig].L : anchor[rig].R;
      const pull = smoothstep(0.54, 1.0, side);
      const endY = Math.min(end[1], frontEndY * u);
      const arc = Math.sin(pull * Math.PI);
      // Slight forward lift over the collarbone so the descending strap never sinks inside skin.
      let px = mix(nx, end[0], pull);
      let py = mix(ny, endY, pull) + arc * 0.004 * u;
      let pz = mix(nz, end[2] + 0.001 * u, pull) + arc * 0.012 * u;

      const v = row / (rows - 1) - 0.5;
      const w = width * u * (0.9 + 0.16 * smoothstep(0.65, 1.0, side));
      py += v * w;
      return [px, py, pz];
    },
    { uv: (row, col) => [0.02 + (0.96 * col) / (cols - 1), 0.1 + (0.8 * row) / (rows - 1)] },
  );

  orient(strap, (i) => {
    const p = strap.pos.Astrid;
    const x = p[3 * i],
      z = p[3 * i + 2] + 0.024;
    const l = Math.hypot(x, z) || 1;
    return [x / l, 0, z / l];
  });
  bindNearest(strap, A, { k: 6, filter: (j) => /Neck|UpperChest|Shoulder/.test(joint[j]) });
  normals(strap);
  return strap;
}

export function build() {
  const field = halterField({ hemY: hem, topY: apexY, halfApex: apexX, sideY: 1.158, sideX: 0.12, backBand: backY });
  const shell = buildSleevelessBodice({
    field,
    max: () => 0.018,
    offset: ([, y, z]) => 0.0065 + 0.002 * smoothstep(1.18, hem, y) * (z > 0 ? 1 : 0.6),
    min: () => 0.0045,
    relaxMin: 0.004,
  });
  const strap = halterStrap(shell, { width: 0.014, clear: 0.0028, sideX: 0.035, frontEndY: apexY - 0.005 });
  return {
    parts: [
      { part: shell, size: 2048, paint: paintHalter, zone: true },
      { part: strap, size: [1024, 128], paint: paintStrap },
    ],
    mask: (i) => {
      const p = at(i);
      if (is(i, HEAD) || is(i, HAND) || is(i, FOOT) || is(i, LOWLEG) || is(i, ARM)) return false;
      return field(p) > 0.022 && p[1] > hem + 0.026;
    },
  };
}

function paintHalter([x, y, z]) {
  const a = Math.abs(x);
  let c = P,
    zone = 1,
    ink = 0;
  // Bound bottom hem band.
  if (y < hem + 0.022) {
    (c = S), (zone = 2);
    ink = Math.max(ink, line(y - (hem + 0.022), 0.0014), line(y - (hem + 0.006), 0.0011) * dash(x + z));
  }
  // Diagonal halter neckline binding (front) & open-back band binding.
  const t = smoothstep(apexX, 0.12, a);
  const topEdge = mix(backY + 0.025 * smoothstep(0.06, 0.12, a), mix(apexY, 1.158, t ** 1.15), frontness(z));
  if (topEdge - y < 0.013) {
    (c = S), (zone = 2);
    ink = Math.max(ink, line(topEdge - y - 0.013, 0.0013));
  }
  // Center front gathered seam & subtle princess darts.
  if (z > 0.03 && y > hem + 0.022 && y < apexY - 0.01) {
    ink = Math.max(ink, line(a, 0.0011) * 0.45);
    ink = Math.max(ink, line(a - mix(0.048, 0.062, smoothstep(hem, 1.15, y)), 0.0011) * dash(y) * 0.55);
  }
  // Accent ring hardware at the center halter apex.
  if (z > 0.03 && Math.hypot(x, y - (apexY - 0.018)) < 0.008) {
    c = T;
    zone = 3;
    ink = Math.max(ink, line(Math.hypot(x, y - (apexY - 0.018)) - 0.0065, 0.0012));
  }
  return { c: stitch(c, ink), zone };
}

function paintStrap(_, [u, v]) {
  let c = S,
    ink = Math.max(line(v - 0.16, 0.035) * 0.55, line(v - 0.84, 0.035) * 0.55);
  // Subtle contrast clasp / tie detail at the back of the neck (u ≈ 0.5).
  if (Math.abs(u - 0.5) < 0.025) {
    c = T;
    ink = Math.max(ink, line(Math.abs(u - 0.5) - 0.025, 0.005) * 0.6);
  }
  return { c: stitch(c, ink) };
}
