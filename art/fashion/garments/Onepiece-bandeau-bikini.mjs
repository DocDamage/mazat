// Bandeau bikini set: strapless bandeau swim top with center cinch and a
// retro high-waisted swim brief with contrast waistband trim.
import {
  ARM, FOOT, HAND, HEAD, LOWLEG, P, S, T, at, frontness, is, line, mix, smoothstep, stitch,
} from "../kit.mjs";
import { buildSleevelessBodice } from "./Tops-halter-top.mjs";
import { buildSwimBrief, swimBriefField } from "./Onepiece-halter-bikini.mjs";

export const id = "Onepiece-bandeau-bikini";
export const slot = "Onepiece";
export const names = ["Bandeau bikini set", "Top", "Bottoms"];
export const tints = ["Aqua", "Aqua"];

const topHem = 1.084;
const topHigh = 1.196;

function bandeauField([x, y, z]) {
  const a = Math.abs(x);
  const f = frontness(z);
  // Slight sweetheart dip at center front; clean straight bandeau band across the back.
  const frontTop = topHigh - 0.016 * (1 - smoothstep(0.0, 0.04, a)) - 0.022 * smoothstep(0.08, 0.125, a);
  const backTop = 1.168;
  const low = mix(1.094, topHem, f);
  return Math.min(mix(backTop, frontTop, f) - y, y - low);
}

export function build() {
  const top = buildSleevelessBodice({
    field: bandeauField,
    max: () => 0.018,
    offset: () => 0.0074,
    min: () => 0.0054,
    relaxMin: 0.0048,
  });
  const briefField = swimBriefField({
    frontRise: 0.976,
    backRise: 0.986,
    hipArchF: 0.878,
    hipArchB: 0.855,
    crotchY: 0.742,
  });
  const bottom = buildSwimBrief({ field: briefField, offset: 0.0072, min: 0.0054 });
  return {
    parts: [
      { part: top, size: 1024, paint: paintBandeau, zone: true },
      { part: bottom, size: 1024, paint: (p) => paintHighWaistBrief(p, briefField) },
    ],
    mask: (i) => {
      const p = at(i);
      if (is(i, HEAD) || is(i, HAND) || is(i, FOOT) || is(i, LOWLEG) || is(i, ARM)) return false;
      return (bandeauField(p) > 0.018 && p[1] > topHem + 0.018) || (briefField(p) > 0.018 && p[1] > 0.76);
    },
  };
}

function paintBandeau([x, y, z]) {
  const a = Math.abs(x);
  let c = P,
    zone = 1,
    ink = 0;
  const edge = bandeauField([x, y, z]);
  if (edge < 0.011) {
    (c = S), (zone = 2);
    ink = Math.max(ink, line(edge - 0.011, 0.0014));
  }
  // Center twist cinch panel and ring accent.
  if (z > 0.04 && a < 0.016) {
    (c = S), (zone = 2);
    ink = Math.max(ink, line(a - 0.016, 0.0012));
    if (Math.hypot(x, y - 1.132) < 0.009) {
      c = T;
      zone = 3;
      ink = Math.max(ink, line(Math.hypot(x, y - 1.132) - 0.0075, 0.0012));
    }
  }
  return { c: stitch(c, ink), zone };
}

function paintHighWaistBrief([x, y, z], field) {
  const a = Math.abs(x);
  let c = P,
    ink = 0;
  const edge = field([x, y, z]);
  // Retro folded high-waistband stripe.
  if (y > 0.946) {
    c = S;
    ink = Math.max(ink, line(y - 0.946, 0.0014));
  } else if (edge < 0.011) {
    c = S;
    ink = Math.max(ink, line(edge - 0.011, 0.0013));
  }
  // Crisp twin center-front accent buttons on the waistband.
  if (z > 0.03 && y > 0.952 && y < 0.972 && Math.abs(a - 0.018) < 0.0055) {
    c = T;
    ink = Math.max(ink, line(Math.abs(a - 0.018) - 0.0045, 0.001));
  }
  return { c: stitch(c, ink) };
}
