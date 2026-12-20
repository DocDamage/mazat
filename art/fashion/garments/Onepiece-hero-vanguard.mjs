// Vanguard: a classic hero suit. Contrast stripes down the sides, pointed
// gloves and boots, a belt and a star on a disc at the chest.
import { belt, boots, disc, emblem, gloves, ring, sides, star, suitGarment, union } from "../suit.mjs";

export const id = "Onepiece-hero-vanguard";
export const slot = "Onepiece";
export const names = ["Vanguard hero suit"];
export const tints = [];
export const zones = ["Navy", "Scarlet", "Honey"];

const crest = { y: 1.145, size: 0.05 };
export function build() {
  return suitGarment({
    neck: "mock",
    layers: [
      { field: sides(0.022), zone: 2 },
      { field: gloves(0.41), zone: 2 },
      { field: boots(0.4), zone: 2 },
      { field: belt(0.985, 0.03), zone: 2 },
      { field: union(emblem((p) => disc(p), crest), emblem(ring(0.2), { ...crest, size: 0.056 })), zone: 2 },
      { field: emblem(ring(0.12), crest), zone: 3, edge: 0.3 },
      { field: emblem(star, { ...crest, size: 0.036 }), zone: 3 },
      { field: emblem((p) => Math.max(Math.abs(p[0]) - 0.9, Math.abs(p[1]) - 0.7), { y: 0.985, size: 0.022 }), zone: 3 },
    ],
  });
}
