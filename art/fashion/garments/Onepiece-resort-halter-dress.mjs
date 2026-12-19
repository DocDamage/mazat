// Halter resort dress: open-shoulder cropped halter bodice joined to a breezy
// A-line mini skirt with a fitted waist sash and tight neck strap.
import {
  ARM, FOOT, HAND, HEAD, LOWLEG, P, S, T, at, band, dash, frontness, is,
  line, mix, smoothstep, stitch, tubeSkirt,
} from "../kit.mjs";
import { buildSleevelessBodice, halterField, halterStrap } from "./Tops-halter-top.mjs";

export const id = "Onepiece-resort-halter-dress";
export const slot = "Onepiece";
export const names = ["Halter resort dress", "Bodice", "Skirt", "Sash", "Neck strap"];
export const tints = ["Salmon", "Salmon", "Ivory", "Salmon"];

const waistY = 1.035;
const hem = 0.56;
const apexY = 1.236;
const apexX = 0.042;
const backBand = 1.125;

export function build() {
  const field = halterField({
    hemY: waistY - 0.03,
    topY: apexY,
    halfApex: apexX,
    sideY: 1.158,
    sideX: 0.12,
    backBand,
  });
  const bodice = buildSleevelessBodice({
    field,
    max: () => 0.018,
    offset: () => 0.007,
    min: () => 0.005,
    relaxMin: 0.0045,
  });
  const skirt = tubeSkirt({
    top: waistY,
    hem,
    clear: (t) => mix(0.01, 0.03, smoothstep(waistY, 0.86, t)) + 0.048 * smoothstep(0.86, hem, t),
    cols: 64,
    step: 0.02,
    spread: 0.58,
  });
  const sash = band([bodice, skirt], [waistY + 0.018, waistY - 0.024], { pad: 0.005 });
  const strap = halterStrap(bodice, {
    width: 0.013,
    clear: 0.0028,
    sideX: 0.036,
    frontEndY: apexY - 0.005,
  });
  return {
    parts: [
      { part: bodice, size: 1024, paint: paintBodice, zone: true },
      { part: skirt, size: [1024, 512], paint: paintSkirt },
      { part: sash, size: [1024, 96], paint: paintSash },
      { part: strap, size: [1024, 128], paint: paintStrap },
    ],
    mask: (i) => {
      const p = at(i);
      if (is(i, HEAD) || is(i, HAND) || is(i, FOOT) || is(i, LOWLEG) || is(i, ARM)) return false;
      const inTop = field(p) > 0.022 && p[1] > waistY - 0.01;
      const inSkirt = p[1] < waistY - 0.02 && p[1] > hem + 0.09;
      return inTop || inSkirt;
    },
  };
}

function paintBodice([x, y, z]) {
  const a = Math.abs(x);
  let c = P,
    zone = 1,
    ink = 0;
  const t = smoothstep(apexX, 0.12, a);
  const topEdge = mix(backBand + 0.025 * smoothstep(0.06, 0.12, a), mix(apexY, 1.158, t ** 1.15), frontness(z));
  if (topEdge - y < 0.012) {
    (c = S), (zone = 2);
    ink = Math.max(ink, line(topEdge - y - 0.012, 0.0013));
  }
  if (z > 0.03 && y < apexY - 0.015) ink = Math.max(ink, line(a, 0.001) * 0.4);
  if (z > 0.03 && Math.hypot(x, y - (apexY - 0.02)) < 0.008) {
    c = T;
    zone = 3;
    ink = Math.max(ink, line(Math.hypot(x, y - (apexY - 0.02)) - 0.0065, 0.0012));
  }
  return { c: stitch(c, ink), zone };
}

function paintSkirt([x, y, z]) {
  let c = P,
    ink = 0;
  // Crisp resort border stripes near the mini dress hem.
  if (y < hem + 0.045 && y > hem + 0.03) {
    c = T;
    ink = Math.max(ink, line(y - (hem + 0.045), 0.001), line(y - (hem + 0.03), 0.001));
  } else if (y < hem + 0.018) {
    c = S;
    ink = Math.max(ink, line(y - (hem + 0.018), 0.0013) * dash(x + z));
  }
  return { c: stitch(c, ink) };
}

function paintSash([x, , z], [u, v]) {
  let c = S,
    ink = Math.max(line(v - 0.2, 0.04) * 0.5, line(v - 0.8, 0.04) * 0.5);
  if (z > 0 && Math.abs(x) < 0.016) c = T;
  return { c: stitch(c, ink) };
}

function paintStrap(_, [u, v]) {
  let c = S,
    ink = Math.max(line(v - 0.18, 0.035) * 0.45, line(v - 0.82, 0.035) * 0.45);
  if (Math.abs(u - 0.5) < 0.025) c = T;
  return { c: stitch(c, ink) };
}
