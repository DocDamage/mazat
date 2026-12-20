// Regent: an asymmetric suit. A sash from the right shoulder to the left
// hip, one contrasting arm and leg, chevron wings at the chest and a
// diamond on the back.
import { boots, diamond, emblem, gloves, sash, sides, side, suitGarment, wings } from "../suit.mjs";

export const id = "Onepiece-hero-regent";
export const slot = "Onepiece";
export const names = ["Regent hero suit"];
export const tints = [];
export const zones = ["Grape", "Honey", "Ivory"];

// The character's right is -x.
const right = (f) => side(-1, f);
export function build() {
  return suitGarment({
    neck: "vee",
    layers: [
      { field: right(gloves(0.2, 0)), zone: 2 },
      { field: right(sides(0.035, { arms: false })), zone: 2 },
      { field: gloves(0.43, 0.03), zone: 2 },
      { field: boots(0.38, 0.04), zone: 2 },
      { field: sash({ from: [-0.15, 1.235], to: [0.13, 0.93], w: 0.05 }), zone: 2 },
      { field: sash({ from: [-0.15, 1.235], to: [0.13, 0.93], w: 0.012 }), zone: 3, edge: 0.3 },
      { field: emblem(wings, { y: 1.04, size: 0.05 }), zone: 3 },
      { field: emblem(diamond, { y: 1.12, size: 0.06, back: true }), zone: 2 },
      { field: emblem(diamond, { y: 1.12, size: 0.035, back: true }), zone: 3 },
    ],
  });
}
