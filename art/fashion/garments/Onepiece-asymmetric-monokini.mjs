// One-shoulder monokini: asymmetric single-strap swimsuit sweeping across
// the chest with a single right-waist cutout and color-block trim.
import {
  A, FOOT, HAND, HEAD, LOWLEG, P, S, T, at, base, bodies,
  frontness, is, line, mix, smoothstep, stitch, units,
} from "../kit.mjs";
import { clip, inflate, normals, region, relax } from "../geometry.mjs";

export const id = "Onepiece-asymmetric-monokini";
export const slot = "Onepiece";
export const names = ["One-shoulder monokini"];
export const tints = ["Emerald"];

function asymmetricField([x, y, z]) {
  const a = Math.abs(x);
  const f = frontness(z);

  // Diagonal neckline: high over the wearer's left shoulder (x > 0), dipping under the right arm (x < 0).
  const diag = mix(1.158, 1.27, smoothstep(-0.075, 0.055, x));
  const frontTop = diag;
  const backTop = mix(1.075, 1.268, smoothstep(-0.02, 0.065, x));
  const upper = mix(backTop, frontTop, f);

  // Exclude outer shoulder beyond the single strap, keeping torso sides full.
  const strapOuter = 0.132 - 0.026 * smoothstep(1.19, 1.26, y);

  // High-cut swim brief leg arches.
  const archH = mix(0.862, 0.892, f);
  const low = mix(0.742, archH, smoothstep(0.022, 0.125, a) ** 1.15);

  const outer = Math.min(upper - y, y - low, strapOuter - a);

  // Single sculpted oval cutout on the wearer's right waist (x < 0), fading cleanly at back.
  const rx = (x + 0.088) / 0.054;
  const ry = (y - 1.015) / 0.056;
  const rightCut = x < -0.015 ? (1 - Math.hypot(rx, ry)) * 0.055 : -1;

  return Math.min(outer, -rightCut);
}

export function build() {
  const body = region(bodies, (i) => {
    if (is(i, HEAD) || is(i, HAND) || is(i, FOOT) || is(i, LOWLEG) || is(i, /UpperArm|LowerArm/)) return false;
    return A.pos[3 * i + 1] > 0.7 && A.pos[3 * i + 1] < 1.3;
  });
  const shell = clip(body, (i) => asymmetricField(base(body, i)));
  inflate(shell, {
    units,
    iterations: 130,
    max: () => 0.017,
    offset: () => 0.0074,
    min: () => 0.0054,
  });
  relax(shell, { units, iterations: 8, min: () => 0.0048 });
  normals(shell);

  return {
    parts: [{ part: shell, size: 2048, paint: paintAsymmetric, zone: true }],
    mask: (i) => {
      const p = at(i);
      if (is(i, HEAD) || is(i, HAND) || is(i, FOOT) || is(i, LOWLEG) || is(i, /UpperArm|LowerArm/)) return false;
      return asymmetricField(p) > 0.022 && p[1] > 0.76;
    },
  };
}

function paintAsymmetric([x, y, z]) {
  let c = P,
    zone = 1,
    ink = 0;
  const edge = asymmetricField([x, y, z]);
  if (edge < 0.012) {
    (c = S), (zone = 2);
    ink = Math.max(ink, line(edge - 0.012, 0.0014));
  }
  // Sweeping resort color-block diagonal stripe across the torso.
  const stripeDist = (y - 1.07) - (x * 0.65);
  if (z > 0.01 && Math.abs(stripeDist) < 0.016) {
    (c = T), (zone = 3);
    ink = Math.max(ink, line(Math.abs(stripeDist) - 0.016, 0.0011));
  }
  return { c: stitch(c, ink), zone };
}
