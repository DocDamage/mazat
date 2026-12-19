// Cargo shorts: mid-thigh, rolled cuffs, cargo pockets and back patch pockets.
import { ARM, FOOT, P, S, T, at, dash, is, legAxis, line, paintWaist, pantsShell, smoothstep, stitch } from "../kit.mjs";

export const id = "Bottoms-cargo-shorts";
export const slot = "Bottoms";
export const names = ["Cargo shorts"];
export const tints = ["Denim"];

const waistAt = (z) => 0.985 - 0.012 * smoothstep(0, 0.08, z);
const hem = 0.56;

export function build() {
  const shell = pantsShell({
    waist: ([, y, z]) => waistAt(z) - y,
    hem,
    max: ([x, y]) => (Math.abs(x) < 0.06 && y > 0.66 && y < 0.84 ? 0.012 : 0.028),
    offset: ([, y]) => 0.007 + 0.003 * smoothstep(0.85, 0.62, y),
    flare: (y) => 0.016 * smoothstep(0.74, hem, y) + 0.005,
  });
  return {
    parts: [{ part: shell, size: 2048, paint: paintShorts, zone: true }],
    mask: (i) => {
      const [, y, z] = at(i);
      return y < 0.95 - 0.012 * smoothstep(0, 0.08, z) && y > hem + 0.045 && !is(i, FOOT) && !is(i, ARM);
    },
  };
}

function paintShorts([x, y, z]) {
  const a = Math.abs(x),
    side = Math.sign(x) || 1;
  let { c, zone, ink } = paintWaist([x, y, z], waistAt(z), P, 1, 0);
  const [cx, cz] = legAxis(Math.min(y, 0.78));
  const phi = Math.atan2(z - cz, side * (x - side * cx));
  // Cargo pockets on the outer thighs, with flaps and snaps.
  if (Math.abs(phi) < 0.6 && y > 0.6 && y < 0.71) {
    (c = S), (zone = 2);
    const edge = Math.min(0.6 - Math.abs(phi), (y - 0.6) * 10, (0.71 - y) * 10);
    ink = Math.max(ink, line(edge - 0.05, 0.012) * dash(y + phi * 0.05));
  }
  if (Math.abs(phi) < 0.66 && y >= 0.7 && y < 0.735) {
    c = stitch(S, 0.25);
    zone = 2;
    ink = Math.max(ink, line(y - 0.701, 0.0013), line(y - 0.731, 0.0011) * dash(phi * 0.05));
    if (Math.abs(phi) < 0.09 && Math.abs(y - 0.711) < 0.006) (c = T), (zone = 3);
  }
  // Back patch pockets.
  if (z < -0.02 && a > 0.03 && a < 0.11 && y > 0.83 && y < 0.92) {
    const edge = Math.min(a - 0.03, 0.11 - a, y - 0.83, 0.92 - y);
    ink = Math.max(ink, line(edge - 0.004, 0.0012) * dash(x + y));
    if (y > 0.905) ink = Math.max(ink, 0.3);
  }
  // Rolled cuffs.
  if (y < hem + 0.035) {
    (c = S), (zone = 2);
    ink = Math.max(ink, line(y - (hem + 0.035), 0.0016), line(y - (hem + 0.006), 0.0011) * dash(x + z));
  }
  // Side seams.
  if (y < 0.78 && (Math.abs(phi) > 0.6 || y > 0.735)) ink = Math.max(ink, line(phi, 0.012) * 0.6);
  return { c: stitch(c, ink), zone };
}
