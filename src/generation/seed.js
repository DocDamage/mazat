// Small seeded generator (xorshift32). The same seed always gives the same
// sequence, on every platform.
export function rng(seed) {
  let x = seed >>> 0;
  if (!x) x = 0x6d2b79f5;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 4294967296;
  };
}
// Nearby seeds start out alike, so mix them and skip the first values.
export function seeded(seed, label = "") {
  let h = 0x811c9dc5 ^ (seed >>> 0);
  for (const c of label) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  const next = rng(h ^ (h >>> 15));
  for (let i = 0; i < 4; i++) next();
  return next;
}
export const pick = (next, list) => list[Math.floor(next() * list.length)];
// Roughly normal, within -1 to 1.
export const spread = (next) => (next() + next() + next()) / 1.5 - 1;

export function checkSeed(seed) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)
    throw Error("Choose a whole number seed from 0 to 4294967295.");
  return seed;
}
// Projects note the seed they came from. It is a record, not an input.
export function validateGeneration(g) {
  if (g === undefined) return;
  if (!g || typeof g !== "object" || !Number.isInteger(g.version))
    throw Error("Invalid generation record.");
  checkSeed(g.seed);
}

export function blendValues(a, b, t, locked = new Set()) {
  if (!(t >= 0 && t <= 1)) throw Error("Invalid blend");
  const out = { ...a };
  for (const k of Object.keys(a)) {
    if (locked.has(k) || !Object.hasOwn(b, k)) continue;
    if (!Number.isFinite(a[k]) || !Number.isFinite(b[k])) throw Error("Expected numeric field");
    out[k] = a[k] * (1 - t) + b[k] * t;
  }
  return out;
}
