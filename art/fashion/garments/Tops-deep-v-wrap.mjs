// Deep-V wrap blouse: plunging crossover V-neckline, softly flared 3/4
// sleeves, draped crossover panels and a tied waist band.
import {
  HEAD, LEG, P, S, T, aroundArm, armpit, at, dash, frontness, horizontal,
  is, line, mix, scale, smoothstep, stitch, topShell,
} from "../kit.mjs";

export const id = "Tops-deep-v-wrap";
export const slot = "Tops";
export const names = ["Deep-V wrap blouse"];
export const tints = ["Blush"];

const hem = 1.0;
const sleeve = 0.345;
const vDepth = 1.112;
const vWidth = 0.072;

// Dramatic plunging V in front, clean high boat/round neck in back.
function deepVWrap([x, y, z]) {
  const a = Math.abs(x);
  const front = vDepth + 0.158 * smoothstep(0.0, vWidth, a) ** 0.92;
  const back = 1.288 - 0.014 * smoothstep(0.03, 0.085, a);
  return mix(back, front, frontness(z)) - y;
}

export function build() {
  const shell = topShell({
    neck: deepVWrap,
    hem,
    sleeve,
    iterations: 160,
    max: (p) => mix(0.048, 0.018, armpit(p)),
    offset: ([x, y]) => {
      const a = Math.abs(x);
      return 0.008 + 0.005 * smoothstep(1.12, hem, y) + 0.014 * smoothstep(0.18, sleeve, a);
    },
    extra: (p) => {
      const a = Math.abs(p[0]);
      // Softly flared 3/4 sleeves tapering smoothly from the upper arm to the cuff.
      if (a > 0.18) return scale(aroundArm(p), 0.008 * smoothstep(0.26, sleeve, a));
      return scale(horizontal(p), 0.008 * smoothstep(1.06, hem, p[1]));
    },
    min: () => 0.0055,
    hang: [0.06, 0.0085],
    sleeves: [0.06, 0.018],
    relax: { iterations: 10, min: () => 0.0055 },
  });
  return {
    parts: [{ part: shell, size: 2048, paint: paintWrap, zone: true }],
    mask: (i) => {
      const p = at(i);
      return p[1] > hem + 0.028 && Math.abs(p[0]) < sleeve - 0.045 && deepVWrap(p) > 0.03 && !is(i, HEAD) && !is(i, LEG);
    },
  };
}

function paintWrap([x, y, z]) {
  const a = Math.abs(x);
  let c = P,
    zone = 1,
    ink = 0;
  // Piped V-neck & back neckline facing.
  const frontTop = vDepth + 0.158 * smoothstep(0.0, vWidth, a) ** 0.92;
  const backTop = 1.288 - 0.014 * smoothstep(0.03, 0.085, a);
  const topEdge = mix(backTop, frontTop, frontness(z));
  if (topEdge - y < 0.016 && a < 0.12) {
    (c = S), (zone = 2);
    ink = Math.max(ink, line(topEdge - y - 0.016, 0.0014));
  }
  // Wrap crossover seam sweeping diagonally across the lower front chest to the hip.
  if (z > 0.025 && y > hem + 0.032 && y < vDepth + 0.01) {
    const diagX = mix(0.0, 0.072, (vDepth + 0.006 - y) / (vDepth - hem - 0.028));
    ink = Math.max(ink, line(x - diagX, 0.0016), line(x - diagX - 0.004, 0.0011) * dash(y));
    if (x > diagX && x < diagX + 0.014) (c = S), (zone = 2);
  }
  // Tied wrap waist sash band sitting smoothly along the bottom hem.
  if (y < hem + 0.034) {
    (c = S), (zone = 2);
    ink = Math.max(ink, line(y - (hem + 0.034), 0.0014), line(y - (hem + 0.005), 0.0011) * dash(x + z));
    // Side tie knot accent on wearer's left hip.
    if (z > 0.02 && Math.hypot(x - 0.068, y - (hem + 0.017)) < 0.013) {
      c = T;
      zone = 3;
      ink = Math.max(ink, line(Math.hypot(x - 0.068, y - (hem + 0.017)) - 0.011, 0.0012));
    }
  }
  // Flared sleeve cuff trim.
  if (a > sleeve - 0.022) {
    (c = S), (zone = 2);
    ink = Math.max(ink, line(a - (sleeve - 0.022), 0.0013), line(a - (sleeve - 0.006), 0.001) * dash(y + z));
  }
  // Soft center back vertical dart seam.
  if (z < -0.02 && y > hem + 0.034 && y < 1.24) ink = Math.max(ink, line(a, 0.001) * 0.45);
  return { c: stitch(c, ink), zone };
}
