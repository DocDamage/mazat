// Halter cutout monokini: sculpted one-piece swimsuit with halter neck strap,
// symmetric side-waist cutouts, open back and contrast piping.
import {
  A, ARM, FOOT, HAND, HEAD, LOWLEG, P, S, T, at, base, bodies,
  frontness, is, line, mix, smoothstep, stitch, units,
} from "../kit.mjs";
import { clip, inflate, normals, region, relax } from "../geometry.mjs";
import { halterStrap } from "./Tops-halter-top.mjs";

export const id = "Onepiece-halter-monokini";
export const slot = "Onepiece";
export const names = ["Halter cutout monokini", "Suit", "Neck strap"];
export const tints = ["Midnight", "Midnight"];

const apexY = 1.228;
const apexX = 0.044;

function monokiniField([x, y, z]) {
  const a = Math.abs(x);
  const f = frontness(z);

  // Upper halter neckline dropping cleanly to a straight low open back at y = 0.948.
  const frontTop = mix(apexY, 1.148, smoothstep(apexX, 0.125, a) ** 1.15);
  const backTop = 0.948;
  const upper = mix(backTop, frontTop, f);

  // Swim brief leg arch below.
  const archH = mix(0.862, 0.892, f);
  const low = mix(0.742, archH, smoothstep(0.022, 0.125, a) ** 1.15);

  const outer = Math.min(upper - y, y - low);

  // Symmetric sculpted side-waist cutouts strictly above y = 0.948 and in front/side (z > -0.025),
  // leaving a sleek ~7.6 cm center front bridge and a completely clean glute/back band.
  const cutY = Math.min(y - 0.948, 1.08 - y);
  const cutX = a - 0.038;
  const rx = (a - 0.095) / 0.062;
  const ry = (y - 1.013) / 0.068;
  const waistOval = (1 - Math.hypot(rx, ry)) * 0.066;
  const carve = z > -0.025 ? Math.min(cutY, cutX, waistOval) : -1;

  return Math.min(outer, -carve);
}

export function build() {
  const body = region(bodies, (i) => {
    if (is(i, HEAD) || is(i, HAND) || is(i, FOOT) || is(i, LOWLEG) || is(i, ARM)) return false;
    return A.pos[3 * i + 1] > 0.7 && A.pos[3 * i + 1] < 1.29;
  });
  const shell = clip(body, (i) => monokiniField(base(body, i)));
  inflate(shell, {
    units,
    iterations: 130,
    max: () => 0.017,
    offset: () => 0.0072,
    min: () => 0.0052,
  });
  relax(shell, { units, iterations: 8, min: () => 0.0046 });
  normals(shell);

  const strap = halterStrap(shell, {
    width: 0.011,
    clear: 0.0028,
    sideX: 0.038,
    frontEndY: apexY - 0.006,
  });

  return {
    parts: [
      { part: shell, size: 2048, paint: paintMonokini, zone: true },
      { part: strap, size: [1024, 128], paint: paintStrap },
    ],
    mask: (i) => {
      const p = at(i);
      if (is(i, HEAD) || is(i, HAND) || is(i, FOOT) || is(i, LOWLEG) || is(i, ARM)) return false;
      return monokiniField(p) > 0.022 && p[1] > 0.76;
    },
  };
}

function paintMonokini([x, y, z]) {
  const a = Math.abs(x);
  let c = P,
    zone = 1,
    ink = 0;
  const edge = monokiniField([x, y, z]);
  if (edge < 0.011) {
    (c = S), (zone = 2);
    ink = Math.max(ink, line(edge - 0.011, 0.0014));
  }
  // Subtle vertical princess seam running down the torso bridge.
  if (z > 0.025 && y > 0.88 && y < 1.18) {
    ink = Math.max(ink, line(a - 0.024, 0.001) * 0.45);
  }
  // Metallic/contrast ring accent at the center waist bridge.
  if (z > 0.04 && Math.hypot(x, y - 1.078) < 0.009) {
    c = T;
    zone = 3;
    ink = Math.max(ink, line(Math.hypot(x, y - 1.078) - 0.0072, 0.0012));
  }
  return { c: stitch(c, ink), zone };
}

function paintStrap(_, [u, v]) {
  let c = S,
    ink = Math.max(line(v - 0.18, 0.035) * 0.45, line(v - 0.82, 0.035) * 0.45);
  if (Math.abs(u - 0.5) < 0.025) c = T;
  return { c: stitch(c, ink) };
}
