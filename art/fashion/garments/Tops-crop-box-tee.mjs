// Cropped box tee: relaxed crew neck, short sleeves, wide cropped hem sitting
// above the waist, and a contrast neckband, sleeve cuffs and sporty chest band.
import {
  HEAD, LEG, P, S, T, aroundArm, armpit, at, dash, horizontal, is, line, mix,
  necklines, scale, smoothstep, stitch, topShell,
} from "../kit.mjs";

export const id = "Tops-crop-box-tee";
export const slot = "Tops";
export const names = ["Cropped box tee"];
export const tints = ["Coral"];

const hem = 1.045;
const sleeve = 0.255;

export function build() {
  const neck = necklines.crew(1.258, 1.302);
  const shell = topShell({
    neck,
    hem,
    sleeve,
    iterations: 160,
    max: (p) => mix(0.052, 0.018, armpit(p)),
    offset: ([x, y]) => {
      const a = Math.abs(x);
      return 0.009 + 0.006 * smoothstep(1.18, hem, y) + 0.012 * smoothstep(0.15, sleeve, a);
    },
    extra: (p) => {
      const a = Math.abs(p[0]);
      if (a > 0.15) return scale(aroundArm(p), 0.01 * smoothstep(0.18, sleeve, a));
      // Slight boxy ease flaring away from the ribcage down to the cropped hem.
      return scale(horizontal(p), 0.011 * smoothstep(1.14, hem, p[1]));
    },
    min: () => 0.007,
    hang: [0.14, 0.013],
    sleeves: [0.03, 0.015],
    relax: { iterations: 8, min: () => 0.006 },
  });
  return {
    parts: [{ part: shell, size: 2048, paint: paintTee, zone: true }],
    mask: (i) => {
      const p = at(i);
      return p[1] > hem + 0.03 && Math.abs(p[0]) < sleeve - 0.045 && neck(p) > 0.03 && !is(i, HEAD) && !is(i, LEG);
    },
  };
}

const crewNeck = necklines.crew(1.258, 1.302);

function paintTee([x, y, z]) {
  const a = Math.abs(x);
  let c = P,
    zone = 1,
    ink = 0;
  // Ribbed crew neckband following the true rounded neckline.
  const neckDist = crewNeck([x, y, z]);
  if (neckDist >= 0 && neckDist < 0.015) {
    (c = S), (zone = 2);
    ink = Math.max(ink, line(neckDist - 0.015, 0.0014));
  }
  // Contrast sleeve cuffs and twin sport stripes.
  if (a > sleeve - 0.022) {
    (c = S), (zone = 2);
    ink = Math.max(ink, line(a - (sleeve - 0.022), 0.0013), line(a - (sleeve - 0.005), 0.0011) * dash(y + z));
  } else if (a > sleeve - 0.046 && a < sleeve - 0.038) {
    (c = T), (zone = 3);
  }
  // Wide cropped bottom hem band with twin topstitching.
  if (y < hem + 0.024) {
    (c = S), (zone = 2);
    ink = Math.max(ink, line(y - (hem + 0.024), 0.0014), line(y - (hem + 0.006), 0.0011) * dash(x + z));
  }
  // Subtle chest stripe across the upper torso for anime graphic contrast.
  if (y > 1.158 && y < 1.174 && a < 0.145) {
    (c = T), (zone = 3);
    ink = Math.max(ink, line(y - 1.158, 0.001), line(y - 1.174, 0.001));
  }
  // Dropped shoulder and back yoke stitching.
  ink = Math.max(ink, line(a - 0.155, 0.0012) * smoothstep(1.13, 1.18, y) * dash(y + z));
  return { c: stitch(c, ink), zone };
}
