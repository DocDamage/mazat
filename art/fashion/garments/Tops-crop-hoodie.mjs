// Cropped hoodie: long sleeves with ribbed cuffs, wide cropped ribbed hem,
// drawstrings and a lowered hood resting across the upper back.
import {
  HEAD, P, S, T, aroundArm, armpit, at, dash, is, line, loweredHood, mix, necklines, scale,
  smoothstep, stitch, topShell, wrist,
} from "../kit.mjs";

export const id = "Tops-crop-hoodie";
export const slot = "Tops";
export const names = ["Cropped hoodie", "Hoodie", "Hood"];
export const tints = ["Iris", "Iris"];

const hem = 1.03;

export function build() {
  const neck = necklines.crew(1.258, 1.3);
  const cuff = wrist - 0.015;
  const shell = topShell({
    neck,
    hem,
    sleeve: cuff,
    iterations: 180,
    max: (p) => mix(0.056, 0.022, armpit(p)),
    offset: ([x, y]) => {
      const a = Math.abs(x);
      return 0.014 + 0.006 * smoothstep(1.12, hem + 0.04, y) - 0.005 * smoothstep(hem + 0.05, hem, y) + 0.006 * smoothstep(0.2, 0.4, a);
    },
    extra: (p) => {
      const a = Math.abs(p[0]);
      // Sleeves blouse softly above the ribbed cuffs.
      if (a > 0.16) return scale(aroundArm(p), 0.008 * smoothstep(0.3, cuff - 0.05, a) * smoothstep(cuff, cuff - 0.04, a));
      return null;
    },
    min: ([x, y]) => (Math.abs(x) > 0.16 ? 0.012 : 0.009) - 0.003 * smoothstep(hem + 0.04, hem, y),
    hang: [0.16, 0.015],
    sleeves: [0.05, 0.018],
    relax: { iterations: 10, min: () => 0.007 },
  });
  const hood = loweredHood(shell, { size: 0.92 });
  return {
    parts: [
      { part: shell, size: 2048, paint: (p) => paintCropHoodie(p, cuff), zone: true },
      { part: hood, size: [512, 512], paint: paintHood },
    ],
    mask: (i) => {
      const p = at(i);
      return p[1] > hem + 0.032 && Math.abs(p[0]) < cuff - 0.05 && neck(p) > 0.03 && !is(i, HEAD);
    },
  };
}

function paintCropHoodie([x, y, z], cuff) {
  const a = Math.abs(x);
  let c = P,
    zone = 1,
    ink = 0;
  const rib = (t) => line(((t / 0.006) % 1) - 0.5, 0.18) * 0.45;
  // Ribbed cuffs.
  if (a > cuff - 0.045) {
    (c = S), (zone = 2);
    ink = Math.max(rib(Math.atan2(z, y - 1.22) * 0.03), line(a - (cuff - 0.045), 0.0014));
  }
  // Wide cropped ribbed hem band.
  if (y < hem + 0.038) {
    (c = S), (zone = 2);
    ink = Math.max(rib(Math.atan2(x, z) * 0.15), line(y - (hem + 0.038), 0.0014));
  }
  // Subtle front raglan/panel stitching and side seam lines.
  ink = Math.max(ink, line(a - 0.162, 0.0013) * smoothstep(1.12, 1.18, y) * dash(y + z));
  if (z > 0.03 && y > hem + 0.038 && y < 1.12) {
    ink = Math.max(ink, line(a - 0.068, 0.0011) * dash(y) * 0.7);
  }
  // Contrast sleeve piping band.
  if (a > 0.25 && a < 0.264) {
    (c = T), (zone = 3);
    ink = Math.max(ink, line(a - 0.25, 0.001), line(a - 0.264, 0.001));
  }
  // Drawstrings with eyelets and aglet tips hanging above the bust.
  for (const s of [-1, 1]) {
    const dx = x - s * 0.026;
    if (z > 0.04 && Math.abs(dx) < 0.0033 && y > 1.17 && y < 1.262) {
      c = T;
      zone = 3;
      ink = Math.max(line(Math.abs(dx) - 0.003, 0.0008), y < 1.18 ? 0.5 : 0);
    }
    if (z > 0.04 && Math.hypot(dx, y - 1.258) < 0.0046) {
      (c = T), (zone = 3), (ink = line(Math.hypot(dx, y - 1.258) - 0.004, 0.0008));
    }
  }
  return { c: stitch(c, ink), zone };
}

function paintHood(_, [u, v]) {
  const edge = v > 0.88 ? 0.25 : 0;
  const ink = Math.max(edge, line(v - 0.88, 0.01), line(u - 0.5, 0.004) * 0.7 * dash(v, 0.02), line(v - 0.06, 0.01));
  return { c: stitch(P, ink) };
}
