// Volt: a dark suit traced with bright piping. A yoke over the shoulders,
// a lightning bolt on the chest and panels down the front and legs, all
// edged in the accent colour so the Energy look makes them glow.
import { armband, bolt, boots, emblem, gloves, legband, princess, sides, suitGarment, yoke } from "../suit.mjs";

export const id = "Onepiece-hero-volt";
export const slot = "Onepiece";
export const names = ["Volt hero suit"];
export const tints = [];
export const zones = ["Ink", "Cobalt", "Aqua"];

const pipe = 0.0028;
export function build() {
  return suitGarment({
    neck: "mock",
    layers: [
      { field: princess(0.04, 0.085), zone: 2, pipe },
      { field: sides(0.03), zone: 2, pipe },
      { field: yoke({ tip: 1.17, shoulder: 1.25, cap: 0.26 }), zone: 2, pipe },
      { field: gloves(0.39, 0.03), zone: 2, pipe },
      { field: boots(0.43, 0.05), zone: 2, pipe },
      { field: armband(0.31, 0.012), zone: 3 },
      { field: legband(0.6, 0.014), zone: 3 },
      { field: emblem(bolt, { y: 1.075, size: 0.058 }), zone: 3 },
    ],
    trim: 3,
  });
}
