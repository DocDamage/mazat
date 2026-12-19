// Halter bikini set: triangle halter swim top with tight neck strap and a
// mid-rise swim brief with curved leg openings and contrast binding.
import {
  A, ARM, FOOT, HAND, HEAD, LOWLEG, P, S, T, at, base, bodies,
  frontness, is, line, mix, smoothstep, stitch, units,
} from "../kit.mjs";
import { clip, inflate, normals, region, relax } from "../geometry.mjs";
import { buildSleevelessBodice, halterStrap } from "./Tops-halter-top.mjs";

export const id = "Onepiece-halter-bikini";
export const slot = "Onepiece";
export const names = ["Halter bikini set", "Top", "Neck strap", "Bottoms"];
export const tints = ["Poppy", "Poppy", "Poppy"];

const topHem = 1.078;
const apexY = 1.222;
const apexX = 0.056;
const backBand = 1.13;
const riseF = 0.922;
const riseB = 0.938;

// Shared swim-brief signed field: high-cut hip arches curving down to full crotch/glute coverage.
export function swimBriefField({ frontRise = riseF, backRise = riseB, hipArchF = 0.89, hipArchB = 0.862, crotchY = 0.742 } = {}) {
  return ([x, y, z]) => {
    const a = Math.abs(x);
    const f = frontness(z);
    const top = mix(backRise, frontRise, f) + 0.012 * smoothstep(0.06, 0.135, a);
    const archH = mix(hipArchB, hipArchF, f);
    // Keep narrow crotch gusset covered at |x| <= 0.032, then arch smoothly up to the hip sides.
    const low = mix(crotchY, archH, smoothstep(0.022, 0.125, a) ** 1.15);
    return Math.min(top - y, y - low);
  };
}

// Shared swim-brief shell builder using pelvis + upper-thigh vertices cleanly.
export function buildSwimBrief({ field, offset = 0.007, min = 0.0052, max = 0.016 }) {
  const body = region(bodies, (i) => {
    if (is(i, HEAD) || is(i, HAND) || is(i, FOOT) || is(i, LOWLEG) || is(i, ARM)) return false;
    return A.pos[3 * i + 1] > 0.7 && A.pos[3 * i + 1] < 1.04;
  });
  const shell = clip(body, (i) => field(base(body, i)));
  inflate(shell, {
    units,
    iterations: 110,
    max: () => max,
    offset: () => offset,
    min: () => min,
  });
  relax(shell, { units, iterations: 8, min: () => min - 0.0006 });
  normals(shell);
  return shell;
}

// Triangle/halter bikini top field: two soft peaked cups meeting above center sternum.
function bikiniTopField([x, y, z]) {
  const a = Math.abs(x);
  const f = frontness(z);
  // Peaks around |x| = 0.056 (bust apex line), dips slightly at center sternum and out to side band.
  const cupPeak = Math.exp(-(((a - apexX) / 0.044) ** 2));
  const frontTop = 1.156 + (apexY - 1.156) * cupPeak;
  const backTop = backBand + 0.018 * smoothstep(0.07, 0.125, a);
  const frontLow = topHem + 0.014 * (1 - smoothstep(0.0, 0.042, a));
  const backLow = 1.092;
  return Math.min(mix(backTop, frontTop, f) - y, y - mix(backLow, frontLow, f));
}

export function build() {
  const top = buildSleevelessBodice({
    field: bikiniTopField,
    max: () => 0.018,
    offset: () => 0.0072,
    min: () => 0.0052,
    relaxMin: 0.0046,
  });
  const strap = halterStrap(top, {
    width: 0.011,
    clear: 0.0028,
    sideX: apexX,
    frontEndY: apexY - 0.008,
  });
  const briefField = swimBriefField();
  const bottom = buildSwimBrief({ field: briefField });
  return {
    parts: [
      { part: top, size: 1024, paint: paintTop, zone: true },
      { part: strap, size: [1024, 128], paint: paintStrap },
      { part: bottom, size: 1024, paint: (p) => paintBrief(p, briefField) },
    ],
    mask: (i) => {
      const p = at(i);
      if (is(i, HEAD) || is(i, HAND) || is(i, FOOT) || is(i, LOWLEG) || is(i, ARM)) return false;
      return (bikiniTopField(p) > 0.018 && p[1] > topHem + 0.018) || (briefField(p) > 0.018 && p[1] > 0.76);
    },
  };
}

function paintTop([x, y, z]) {
  const a = Math.abs(x);
  const f = frontness(z);
  let c = P,
    zone = 1,
    ink = 0;
  const edge = bikiniTopField([x, y, z]);
  if (edge < 0.011) {
    (c = S), (zone = 2);
    ink = Math.max(ink, line(edge - 0.011, 0.0014));
  }
  // Subtle center bust seam + ring accent.
  if (f > 0.6 && a < 0.012 && y < 1.16) ink = Math.max(ink, line(a, 0.0011) * 0.45);
  if (z > 0.04 && Math.hypot(x, y - 1.125) < 0.0075) {
    c = T;
    zone = 3;
    ink = Math.max(ink, line(Math.hypot(x, y - 1.125) - 0.006, 0.0012));
  }
  return { c: stitch(c, ink), zone };
}

function paintStrap(_, [u, v]) {
  let c = S,
    ink = Math.max(line(v - 0.18, 0.035) * 0.45, line(v - 0.82, 0.035) * 0.45);
  if (Math.abs(u - 0.5) < 0.025) c = T;
  return { c: stitch(c, ink) };
}

function paintBrief([x, y, z], field) {
  const a = Math.abs(x);
  let c = P,
    ink = 0;
  const edge = field([x, y, z]);
  if (edge < 0.012) {
    c = S;
    ink = Math.max(ink, line(edge - 0.012, 0.0014));
  }
  // Tiny side-tie accent tabs at the hip bones.
  if (a > 0.1 && y > riseF - 0.03 && y < riseF + 0.005) {
    c = T;
    ink = Math.max(ink, line(y - (riseF - 0.012), 0.0014) * 0.5);
  }
  return { c: stitch(c, ink) };
}
