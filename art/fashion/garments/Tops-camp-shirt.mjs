// Camp collar shirt: short sleeves, open collar, buttons and a chest pocket.
import {
  HEAD, LEG, P, S, T, aroundArm, armpit, at, campCollar, dash, horizontal, is, line, mix,
  necklines, scale, smoothstep, stitch, topShell,
} from "../kit.mjs";

export const id = "Tops-camp-shirt";
export const slot = "Tops";
export const names = ["Camp collar shirt", "Shirt", "Collar"];
export const tints = ["Coral", "Coral"];

export function build() {
  const neck = necklines.vee(1.165, 1.292);
  const shell = topShell({
    neck,
    hem: 0.855,
    sleeve: 0.275,
    max: (p) => mix(0.045, 0.016, armpit(p)),
    offset: ([x, y]) => {
      const a = Math.abs(x);
      return 0.009 + 0.006 * smoothstep(1.1, 0.9, y) + 0.012 * smoothstep(0.15, 0.27, a);
    },
    extra: (p) => {
      const a = Math.abs(p[0]);
      if (a > 0.15) return scale(aroundArm(p), 0.01 * smoothstep(0.18, 0.275, a));
      return scale(horizontal(p), 0.012 * smoothstep(0.95, 0.855, p[1]));
    },
    min: () => 0.006,
    hang: [0.07, 0.009],
    sleeves: [0.03, 0.014],
    relax: { iterations: 8, min: () => 0.006 },
  });
  const collar = campCollar(shell);
  return {
    parts: [
      { part: shell, size: 2048, paint: paintShirt, zone: true },
      { part: collar, size: [1024, 256], paint: paintCollar },
    ],
    mask: (i) => {
      const p = at(i);
      return p[1] > 0.92 && Math.abs(p[0]) < 0.235 && neck(p) > 0.035 && !is(i, HEAD) && !is(i, LEG);
    },
  };
}

function paintShirt([x, y, z]) {
  const a = Math.abs(x);
  let c = P,
    zone = 1;
  if (a > 0.255) (c = S), (zone = 2);
  if (z > 0 && a < 0.013 && y < 1.17) (c = S), (zone = 2);
  let ink = line(a - 0.0115, 0.0012) * (z > 0 && y < 1.17 ? dash(y) : 0);
  ink = Math.max(ink, line(y - 0.868, 0.0012) * dash(x), line(a - 0.262, 0.0012) * dash(y + z));
  if (z < 0) ink = Math.max(ink, line(y - 1.215, 0.0012) * dash(x));
  // Chest pocket on the wearer's left.
  if (x > 0.045 && x < 0.095 && y > 1.14 && y < 1.2 && z > 0) {
    const edge = Math.min(x - 0.045, 0.095 - x, y - 1.14);
    ink = Math.max(ink, line(edge - 0.003, 0.0012) * dash(x + y));
    if (y > 1.192) ink = Math.max(ink, 0.5);
  }
  for (const by of [1.135, 1.055, 0.975, 0.895]) {
    const r = Math.hypot(x, y - by);
    if (z > 0 && r < 0.0058) {
      c = T;
      zone = 3;
      ink = Math.max(ink, line(r - 0.0052, 0.0009), r < 0.0022 && Math.min(Math.hypot(x - 0.0012, y - by), Math.hypot(x + 0.0012, y - by)) < 0.0007 ? 0.8 : 0);
    }
  }
  return { c: stitch(c, ink), zone };
}
export function paintCollar(_, [u, v]) {
  const ink = Math.max(line(v - 0.82, 0.012) * dash(u, 0.01), line(v - 0.42, 0.01) * 0.4);
  return { c: stitch(P, ink) };
}
