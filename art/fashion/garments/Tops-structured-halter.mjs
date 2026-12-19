// Structured cropped halter: sculpted bust-skimming cropped bodice with a
// sweetheart dip, corset-inspired princess panels, metallic front bar accent,
// and a slim halter neck strap.
import { P, S, T, at, dash, frontness, is, line, mix, smoothstep, stitch, HEAD, HAND, FOOT, LOWLEG, ARM } from "../kit.mjs";
import { buildSleevelessBodice, halterField, halterStrap } from "./Tops-halter-top.mjs";

export const id = "Tops-structured-halter";
export const slot = "Tops";
export const names = ["Structured cropped halter", "Bodice", "Neck strap"];
export const tints = ["Wine", "Wine"];

const hem = 1.062;
const apexY = 1.228;
const apexX = 0.046;
const backY = 1.132;

export function build() {
  const field = halterField({
    hemY: hem,
    topY: apexY,
    halfApex: apexX,
    sideY: 1.158,
    sideX: 0.122,
    backBand: backY,
    dip: 0.022,
  });
  const shell = buildSleevelessBodice({
    field,
    max: () => 0.018,
    offset: ([, y]) => 0.0078 + 0.0012 * smoothstep(1.18, hem, y),
    min: () => 0.0058,
    relaxMin: 0.005,
  });
  const strap = halterStrap(shell, {
    width: 0.01,
    clear: 0.0028,
    sideX: 0.042,
    frontEndY: apexY - 0.006,
  });
  return {
    parts: [
      { part: shell, size: 2048, paint: paintStructured, zone: true },
      { part: strap, size: [1024, 128], paint: paintSlimStrap },
    ],
    mask: (i) => {
      const p = at(i);
      if (is(i, HEAD) || is(i, HAND) || is(i, FOOT) || is(i, LOWLEG) || is(i, ARM)) return false;
      return field(p) > 0.02 && p[1] > hem + 0.022;
    },
  };
}

function paintStructured([x, y, z]) {
  const a = Math.abs(x);
  let c = P,
    zone = 1,
    ink = 0;
  // Structured boned hem band.
  if (y < hem + 0.019) {
    (c = S), (zone = 2);
    ink = Math.max(ink, line(y - (hem + 0.019), 0.0014), line(y - (hem + 0.005), 0.001) * dash(x + z));
  }
  // Sweetheart / halter neckline piping.
  const t = smoothstep(apexX, 0.122, a);
  const frontTop = mix(apexY, 1.158, t ** 1.15) - 0.022 * (1 - smoothstep(0, 0.032, a));
  const backTop = backY + 0.025 * smoothstep(0.06, 0.122, a);
  const topEdge = mix(backTop, frontTop, frontness(z));
  if (topEdge - y < 0.011) {
    (c = S), (zone = 2);
    ink = Math.max(ink, line(topEdge - y - 0.011, 0.0013));
  }
  // Corset-inspired vertical boning seams on front & back.
  if (y > hem + 0.019 && y < topEdge - 0.011) {
    if (z > 0.02) {
      ink = Math.max(ink, line(a - 0.044, 0.0013) * 0.75, line(a - 0.088, 0.0012) * 0.6);
      if (a < 0.008) (c = S), (zone = 2), (ink = Math.max(ink, line(a - 0.008, 0.001)));
    } else {
      ink = Math.max(ink, line(a - 0.042, 0.0012) * 0.55);
    }
  }
  // Crisp metallic/contrast bar accent sitting cleanly at the sweetheart dip.
  if (z > 0.03 && a < 0.016 && Math.abs(y - (apexY - 0.034)) < 0.0038) {
    c = T;
    zone = 3;
    ink = Math.max(ink, line(Math.abs(y - (apexY - 0.034)) - 0.0032, 0.0008));
  }
  return { c: stitch(c, ink), zone };
}

function paintSlimStrap(_, [u, v]) {
  let c = S,
    ink = Math.max(line(v - 0.18, 0.035) * 0.45, line(v - 0.82, 0.035) * 0.45);
  if (Math.abs(u - 0.5) < 0.022) c = T;
  return { c: stitch(c, ink) };
}
