// Wide-leg cargo pants: waistband, belt loops, fly, slant pockets and cargo
// pockets with flaps and snaps.
import { ARM, FOOT, P, S, T, at, dash, is, legAxis, line, paintWaist, pantsShell, smoothstep, stitch } from "../kit.mjs";

export const id = "Bottoms-wide-cargo";
export const slot = "Bottoms";
export const names = ["Wide-leg cargo pants"];
export const tints = ["Olive"];

const waistAt = (z) => 0.985 - 0.012 * smoothstep(0, 0.08, z);

export function build() {
  const shell = pantsShell({
    waist: ([, y, z]) => waistAt(z) - y,
    hem: 0.1,
    max: ([x, y]) => (Math.abs(x) < 0.06 && y > 0.66 && y < 0.84 ? 0.012 : 0.03),
    offset: ([, y]) => 0.007 + 0.002 * smoothstep(0.9, 0.7, y),
    flare: (y) => 0.052 * smoothstep(0.74, 0.2, y) + 0.004,
  });
  return {
    parts: [{ part: shell, size: 2048, paint: paintTrousers, zone: true }],
    mask: (i) => {
      const [, y, z] = at(i);
      return y < 0.95 - 0.012 * smoothstep(0, 0.08, z) && y > 0.27 && !is(i, FOOT) && !is(i, ARM);
    },
  };
}

function paintTrousers([x, y, z]) {
  const side = Math.sign(x) || 1;
  let { c, zone, ink } = paintWaist([x, y, z], waistAt(z), P, 1, 0);
  // Cargo pockets on the outer thighs.
  if (y < 0.66 && y > 0.4) {
    const [cx, cz] = legAxis(y);
    const phi = Math.atan2(z - cz, side * (x - side * cx));
    if (Math.abs(phi) < 0.62 && y > 0.45 && y < 0.6) {
      (c = S), (zone = 2);
      const edge = Math.min(0.62 - Math.abs(phi), (y - 0.45) * 12, (0.6 - y) * 12);
      ink = Math.max(ink, line(edge - 0.06, 0.012) * dash(y + phi * 0.05));
    }
    if (Math.abs(phi) < 0.68 && y >= 0.585 && y < 0.628) {
      c = stitch(S, 0.25);
      zone = 2;
      ink = Math.max(ink, line(y - 0.586, 0.0013), line(y - 0.623, 0.0011) * dash(phi * 0.05));
      if (Math.abs(phi) < 0.09 && Math.abs(y - 0.598) < 0.006) (c = T), (zone = 3);
    }
  }
  // Side and hem seams.
  {
    const [cx, cz] = legAxis(Math.min(y, 0.78));
    const phi = Math.atan2(z - cz, side * (x - side * cx));
    if (y < 0.78 && (Math.abs(phi) > 0.62 || y > 0.63 || y < 0.45)) ink = Math.max(ink, line(phi, 0.012) * 0.6);
  }
  ink = Math.max(ink, line(y - 0.118, 0.0012) * dash(x + z));
  return { c: stitch(c, ink), zone };
}
