// Hooded raincoat: a long-sleeved coat with an A-line skirt, a belt over the
// join and a lowered hood.
import {
  HEAD, P, S, T, aroundArm, armpit, at, band, dash, is, line, loweredHood, mix, necklines,
  scale, smoothstep, stitch, topShell, tubeSkirt, wrist,
} from "../kit.mjs";

export const id = "Outerwear-raincoat";
export const slot = "Outerwear";
export const names = ["Hooded raincoat", "Coat", "Skirt", "Belt", "Hood"];
export const tints = ["Honey", "Honey", "Espresso", "Honey"];

export function build() {
  const neck = necklines.crew(1.262, 1.302);
  const cuff = wrist - 0.02;
  const shell = topShell({
    neck,
    hem: 0.945,
    sleeve: cuff,
    thigh: 0.82,
    iterations: 200,
    max: (p) => mix(0.075, 0.034, armpit(p)),
    offset: ([x, y]) => {
      const a = Math.abs(x);
      return 0.027 + 0.005 * smoothstep(1.1, 0.95, y) + 0.01 * smoothstep(0.2, cuff, a);
    },
    extra: (p) => {
      const a = Math.abs(p[0]);
      if (a > 0.16) return scale(aroundArm(p), 0.006 * smoothstep(0.3, cuff, a));
      return null;
    },
    min: ([x]) => (Math.abs(x) > 0.16 ? 0.024 : 0.022),
    hang: [0.16, 0.026],
    sleeves: [0.07, 0.03],
    relax: { iterations: 10, min: () => 0.022 },
  });
  const skirt = tubeSkirt({
    top: 1.0,
    hem: 0.6,
    clear: (t) => mix(0.014, 0.034, smoothstep(1.0, 0.86, t)) + 0.055 * smoothstep(0.86, 0.6, t),
  });
  const belt = band([shell, skirt], [0.977, 0.926]);
  const hood = loweredHood(shell);
  return {
    parts: [
      { part: shell, size: 2048, paint: (p) => paintCoat(p, cuff), zone: true },
      { part: skirt, size: [1024, 512], paint: paintCoatSkirt },
      { part: belt, size: [1024, 64], paint: paintBelt },
      { part: hood, size: [512, 512], paint: paintHood },
    ],
    mask: (i) => {
      const p = at(i);
      return p[1] > 0.99 && Math.abs(p[0]) < cuff - 0.05 && neck(p) > 0.03 && !is(i, HEAD);
    },
  };
}

function paintCoat([x, y, z], cuff) {
  const a = Math.abs(x);
  let c = P,
    zone = 1,
    ink = 0;
  if (a > cuff - 0.06) {
    (c = S), (zone = 2);
    ink = Math.max(ink, line(a - (cuff - 0.06), 0.0013), line(a - (cuff - 0.006), 0.0012) * dash(y + z));
  }
  if (z > 0 && x > -0.004 && x < 0.034 && a < 0.16) {
    (c = S), (zone = 2);
    ink = Math.max(ink, line(x - 0.034, 0.0013), line(x - 0.03, 0.0011) * dash(y));
    for (const by of [1.225, 1.15, 1.075, 1.0]) {
      const r = Math.hypot(x - 0.018, y - by);
      if (r < 0.0075) (c = T), (zone = 3), (ink = Math.max(line(r - 0.0068, 0.001), r < 0.0025 ? 0.4 : 0));
    }
  }
  if (z < 0 && y > 1.16 && a < 0.17) {
    (c = S), (zone = 2);
    ink = Math.max(ink, line(y - 1.163, 0.0013), line(y - 1.168, 0.0011) * dash(x));
  }
  if (z > 0 && y > 1.2 && a > 0.04 && a < 0.17 && !(x > -0.004 && x < 0.034)) {
    (c = S), (zone = 2);
    ink = Math.max(ink, line(y - 1.203, 0.0013));
  }
  ink = Math.max(ink, line(y - 0.95, 0.0012));
  return { c: stitch(c, ink), zone };
}
function paintCoatSkirt([x, y, z]) {
  let c = P,
    ink = 0;
  if (z > 0 && x > -0.004 && x < 0.034 + 0.03 * smoothstep(0.98, 0.6, y)) {
    const edge = 0.034 + 0.03 * smoothstep(0.98, 0.6, y);
    c = S;
    ink = Math.max(line(x - edge, 0.0013), line(x - edge + 0.004, 0.0011) * dash(y));
    for (const by of [0.9, 0.79])
      if (Math.hypot(x - 0.018, y - by) < 0.0075) (c = T), (ink = line(Math.hypot(x - 0.018, y - by) - 0.0068, 0.001));
  }
  const a = Math.abs(x);
  if (z > 0.02 && a > 0.07 && a < 0.15 && y > 0.8 && y < 0.84) {
    c = S;
    ink = Math.max(ink, line(y - 0.8, 0.0013), line(y - 0.836, 0.0011) * dash(x));
  }
  ink = Math.max(ink, line(y - 0.612, 0.0013) * dash(x + z), line(y - 0.604, 0.0012));
  return { c: stitch(c, ink) };
}
export function paintBelt([x, , z], [u, v]) {
  let c = S,
    ink = Math.max(line(v - 0.26, 0.04) * dash(u, 0.006), line(v - 0.74, 0.04) * dash(u, 0.006));
  if (z > 0 && Math.abs(x - 0.03) < 0.018) {
    const e = Math.min(0.018 - Math.abs(x - 0.03), Math.min(v - 0.1, 0.9 - v) * 0.04);
    c = e > 0.0035 ? [150, 146, 140] : T;
  }
  return { c: stitch(c, ink) };
}
export function paintHood(_, [u, v]) {
  const ink = Math.max(line(v - 0.93, 0.012) * dash(u, 0.012), line(u - 0.5, 0.004) * 0.7, line(v - 0.06, 0.01));
  return { c: stitch(P, ink) };
}
