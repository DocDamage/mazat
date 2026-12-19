// Pullover hoodie: long sleeves with ribbed cuffs, a ribbed hem, a kangaroo
// pocket, drawstrings and a lowered hood.
import {
  HEAD, P, S, T, aroundArm, armpit, at, dash, is, line, loweredHood, mix, necklines, scale,
  smoothstep, stitch, topShell, wrist,
} from "../kit.mjs";

export const id = "Tops-hoodie";
export const slot = "Tops";
export const names = ["Pullover hoodie", "Hoodie", "Hood"];
export const tints = ["Sage", "Sage"];

const hem = 0.875;

export function build() {
  const neck = necklines.crew(1.258, 1.3);
  const cuff = wrist - 0.015;
  const shell = topShell({
    neck,
    hem,
    sleeve: cuff,
    iterations: 180,
    max: (p) => mix(0.055, 0.022, armpit(p)),
    offset: ([x, y]) => {
      const a = Math.abs(x);
      return 0.015 + 0.006 * smoothstep(1.08, 0.95, y) - 0.006 * smoothstep(0.92, hem, y) + 0.006 * smoothstep(0.2, 0.4, a);
    },
    extra: (p) => {
      const a = Math.abs(p[0]);
      // Sleeves blouse above the cuffs.
      if (a > 0.16) return scale(aroundArm(p), 0.007 * smoothstep(0.3, cuff - 0.05, a) * smoothstep(cuff, cuff - 0.04, a));
      return null;
    },
    min: ([x, y]) => (Math.abs(x) > 0.16 ? 0.012 : 0.01) - 0.004 * smoothstep(0.91, hem, y),
    hang: [0.16, 0.016],
    sleeves: [0.05, 0.018],
    relax: { iterations: 10, min: () => 0.008 },
  });
  const hood = loweredHood(shell, { size: 0.95 });
  return {
    parts: [
      { part: shell, size: 2048, paint: (p) => paintHoodie(p, cuff), zone: true },
      { part: hood, size: [512, 512], paint: paintHood },
    ],
    mask: (i) => {
      const p = at(i);
      return p[1] > hem + 0.04 && Math.abs(p[0]) < cuff - 0.05 && neck(p) > 0.03 && !is(i, HEAD);
    },
  };
}

function paintHoodie([x, y, z], cuff) {
  const a = Math.abs(x);
  let c = P,
    zone = 1,
    ink = 0;
  // Ribbed cuffs and hem.
  const rib = (t) => line(((t / 0.006) % 1) - 0.5, 0.18) * 0.45;
  if (a > cuff - 0.045) {
    (c = S), (zone = 2);
    ink = Math.max(rib(Math.atan2(z, y - 1.22) * 0.03), line(a - (cuff - 0.045), 0.0014));
  }
  if (y < hem + 0.04) {
    (c = S), (zone = 2);
    ink = Math.max(rib(Math.atan2(x, z) * 0.15), line(y - (hem + 0.04), 0.0014));
  }
  // Kangaroo pocket: a front panel with slanted openings at the sides.
  if (z > 0.02 && y > hem + 0.04 && y < 1.0) {
    const half = 0.085 - 0.25 * (y - (hem + 0.04)) * 0.35;
    const open = a - (0.085 - 0.3 * (y - (hem + 0.04)));
    if (a < 0.095) ink = Math.max(ink, line(y - 0.998, 0.0014), line(y - 0.994, 0.0011) * dash(x));
    if (y < 0.998) ink = Math.max(ink, line(open, 0.0016) * (a < 0.095 ? 1 : 0), line(a - half - 0.005, 0.0011) * dash(y) * (a < half + 0.006 ? 1 : 0));
  }
  // Shoulder and armhole seams.
  ink = Math.max(ink, line(a - 0.165, 0.0013) * smoothstep(1.12, 1.18, y) * dash(y + z));
  // Drawstrings hanging from the neckline.
  for (const s of [-1, 1]) {
    const dx = x - s * 0.026;
    if (z > 0.04 && Math.abs(dx) < 0.0032 && y > 1.165 && y < 1.262) {
      c = T;
      zone = 3;
      ink = Math.max(line(Math.abs(dx) - 0.003, 0.0008), y < 1.175 ? 0.5 : 0);
    }
    if (z > 0.04 && Math.hypot(dx, y - 1.258) < 0.0045) (c = T), (zone = 3), (ink = line(Math.hypot(dx, y - 1.258) - 0.004, 0.0008));
  }
  return { c: stitch(c, ink), zone };
}
function paintHood(_, [u, v]) {
  // Lined edge round the face opening and a seam down the middle.
  const edge = v > 0.88 ? 0.25 : 0;
  const ink = Math.max(edge, line(v - 0.88, 0.01), line(u - 0.5, 0.004) * 0.7 * dash(v, 0.02), line(v - 0.06, 0.01));
  return { c: stitch(P, ink) };
}
