// Resort wrap sarong: breezy mid-thigh beach wrap skirt with a tied waist
// band, diagonal overlap seam and woven tropical border stripe.
import {
  ARM, FOOT, P, S, T, at, dash, is, line, mix, smoothstep, stitch, tubeSkirt,
} from "../kit.mjs";

export const id = "Bottoms-wrap-sarong";
export const slot = "Bottoms";
export const names = ["Resort wrap sarong"];
export const tints = ["Seafoam"];

const top = 0.985;
const hem = 0.49;

export function build() {
  const skirt = tubeSkirt({
    top,
    hem,
    clear: (t) => mix(0.009, 0.028, smoothstep(top, 0.84, t)) + 0.036 * smoothstep(0.84, hem, t),
    cols: 64,
    step: 0.02,
    spread: 0.56,
  });
  return {
    parts: [{ part: skirt, size: [1024, 512], paint: paintSarong, zone: true }],
    mask: (i) => {
      const [, y] = at(i);
      return y < top - 0.035 && y > hem + 0.08 && !is(i, FOOT) && !is(i, ARM);
    },
  };
}

function paintSarong([x, y, z]) {
  let c = P,
    zone = 1,
    ink = 0;
  // Knotted wrap waistband.
  if (y > top - 0.042) {
    (c = S), (zone = 2);
    ink = Math.max(ink, line(y - (top - 0.042), 0.0014), line(y - (top - 0.006), 0.0011) * dash(x + z));
    // Soft tie knot accent on the wearer's left hip.
    if (z > 0.02 && Math.hypot(x - 0.072, y - (top - 0.022)) < 0.014) {
      c = T;
      zone = 3;
      ink = Math.max(ink, line(Math.hypot(x - 0.072, y - (top - 0.022)) - 0.012, 0.0012));
    }
  }
  // Diagonal wrap front overlap seam.
  if (z > 0.02 && y < top - 0.042) {
    const overlapX = mix(0.068, 0.018, (top - 0.042 - y) / (top - hem));
    ink = Math.max(ink, line(x - overlapX, 0.0016), line(x - overlapX - 0.005, 0.0011) * dash(y));
    if (x > overlapX && x < overlapX + 0.014) (c = S), (zone = 2);
  }
  // Woven resort border stripes near the lower hem.
  if (y < hem + 0.055 && y > hem + 0.038) {
    (c = T), (zone = 3);
    ink = Math.max(ink, line(y - (hem + 0.055), 0.001), line(y - (hem + 0.038), 0.001));
  } else if (y < hem + 0.022) {
    (c = S), (zone = 2);
    ink = Math.max(ink, line(y - (hem + 0.022), 0.0013));
  }
  return { c: stitch(c, ink), zone };
}
