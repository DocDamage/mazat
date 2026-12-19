// A-line midi skirt: falls from the hips to below the knee, with a
// waistband, a back zip and a contrast hem band.
import { ARM, HAND, P, S, T, at, band, dash, is, line, smoothstep, stitch, tubeSkirt } from "../kit.mjs";

export const id = "Bottoms-midi-skirt";
export const slot = "Bottoms";
export const names = ["A-line midi skirt", "Skirt", "Waistband"];
export const tints = ["Plum", "Plum"];

const top = 0.995,
  hem = 0.42;

export function build() {
  const skirt = tubeSkirt({
    top,
    hem,
    step: 0.015,
    clear: (t) => 0.006 + 0.008 * smoothstep(0.98, 0.88, t) + 0.075 * smoothstep(0.88, hem, t),
  });
  const waistband = band([skirt], [1.002, 0.966], { pad: 0.003 });
  return {
    parts: [
      { part: skirt, size: [1024, 1024], paint: paintSkirt, zone: true },
      { part: waistband, size: [1024, 64], paint: paintWaistband },
    ],
    mask: (i) => {
      const [, y] = at(i);
      return y > 0.86 && y < 0.97 && !is(i, ARM) && !is(i, HAND);
    },
  };
}

function paintSkirt([x, y, z]) {
  const a = Math.abs(x);
  let c = P,
    zone = 1,
    ink = 0;
  // Side seams where the front panel meets the back.
  const th = Math.atan2(x, z - 0.01);
  ink = Math.max(ink, line(Math.abs(th) - Math.PI / 2, 0.012) * 0.6);
  // Back zip from the waist.
  if (z < 0 && y > 0.83) {
    if (a < 0.006) (c = T), (zone = 3), (ink = Math.max(line(a - 0.0055, 0.0009), dash(y, 0.003) * line(a, 0.003) * 0.5));
    if (Math.hypot(x, y - 0.835) < 0.006) (c = T), (zone = 3), (ink = 0.3);
  }
  // Contrast band at the hem.
  if (y < hem + 0.045) {
    (c = S), (zone = 2);
    ink = Math.max(ink, line(y - (hem + 0.045), 0.0016), line(y - (hem + 0.04), 0.0011) * dash(x + z));
  }
  ink = Math.max(ink, line(y - (hem + 0.01), 0.0012) * dash(x + z));
  return { c: stitch(c, ink), zone };
}
function paintWaistband([x, , z], [u, v]) {
  let c = S;
  const ink = Math.max(line(v - 0.24, 0.04) * dash(u, 0.006), line(v - 0.76, 0.04) * dash(u, 0.006));
  // A button at the back where the zip starts.
  if (z < 0 && Math.abs(x) < 0.006 && v > 0.3 && v < 0.7) c = T;
  return { c: stitch(c, ink) };
}
