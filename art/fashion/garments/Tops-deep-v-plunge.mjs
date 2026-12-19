// Plunge-neck evening top: sleeveless tailored deep-V bodice with a sculpted
// low scoop back, piped plunge binding and structured hem band.
import {
  ARM, FOOT, HAND, HEAD, LOWLEG, P, S, T, at, dash, frontness, is, line, mix, smoothstep, stitch,
} from "../kit.mjs";
import { buildSleevelessBodice } from "./Tops-halter-top.mjs";

export const id = "Tops-deep-v-plunge";
export const slot = "Tops";
export const names = ["Plunge-neck evening top"];
export const tints = ["Midnight"];

const hem = 1.005;
const vDepth = 1.096;
const vWidth = 0.066;

// Deep plunging V in front widening smoothly over the shoulder straps, dipping
// into a sleek open scoop at the back.
function plungeField([x, y, z]) {
  const a = Math.abs(x);
  const front = vDepth + 0.172 * smoothstep(0.0, vWidth, a) ** 0.9;
  const back = 1.18 + 0.092 * smoothstep(0.04, 0.092, a) ** 1.25;
  const upper = mix(back, front, frontness(z));
  // Taper out smoothly past the strap edges so shoulder straps stay clean and slim.
  const outer = 0.128 - 0.024 * smoothstep(1.19, 1.26, y);
  return Math.min(upper - y, y - hem, outer - a);
}

export function build() {
  const shell = buildSleevelessBodice({
    field: plungeField,
    excludeShoulder: false,
    max: () => 0.016,
    offset: ([, y]) => 0.0062 + 0.002 * smoothstep(1.14, hem, y),
    min: () => 0.0044,
    relaxMin: 0.004,
  });
  return {
    parts: [{ part: shell, size: 2048, paint: paintPlunge, zone: true }],
    mask: (i) => {
      const p = at(i);
      if (is(i, HEAD) || is(i, HAND) || is(i, FOOT) || is(i, LOWLEG) || is(i, ARM)) return false;
      return plungeField(p) > 0.024 && p[1] > hem + 0.025;
    },
  };
}

function paintPlunge([x, y, z]) {
  const a = Math.abs(x);
  let c = P,
    zone = 1,
    ink = 0;
  // Crisp piped trim along the plunge front and scoop back.
  const frontTop = vDepth + 0.172 * smoothstep(0.0, vWidth, a) ** 0.9;
  const backTop = 1.18 + 0.092 * smoothstep(0.04, 0.092, a) ** 1.25;
  const topEdge = mix(backTop, frontTop, frontness(z));
  if (topEdge - y < 0.013 && a < 0.1) {
    (c = S), (zone = 2);
    ink = Math.max(ink, line(topEdge - y - 0.013, 0.0013));
    if (topEdge - y < 0.004 && z > 0.01) (c = T), (zone = 3);
  }
  // Structured bottom waist hem band.
  if (y < hem + 0.024) {
    (c = S), (zone = 2);
    ink = Math.max(ink, line(y - (hem + 0.024), 0.0014), line(y - (hem + 0.005), 0.0011) * dash(x + z));
  }
  // Tailored princess seams framing the bust and waist.
  if (y > hem + 0.024 && y < topEdge - 0.013) {
    const px = mix(0.046, 0.068, smoothstep(hem, 1.15, y));
    ink = Math.max(ink, line(a - px, 0.0012) * 0.65);
  }
  // Small accent bar at the base of the plunge V.
  if (z > 0.03 && a < 0.011 && Math.abs(y - (vDepth - 0.008)) < 0.004) {
    c = T;
    zone = 3;
    ink = Math.max(ink, line(Math.abs(y - (vDepth - 0.008)) - 0.0034, 0.0008));
  }
  return { c: stitch(c, ink), zone };
}
