// Looks that are baked into the textures, so any MToon viewer shows them.
export const accents = {
  None: null,
  Eyes: /_EyeIris_|_EyeHighlight_/,
  Hair: /_Hair_\d+_HAIR|_HairBack_/,
  Clothing: /_CLOTH/,
};
export const keepsColor = (accent, name) => !!accents[accent]?.test(name);

const clamp = (v) => Math.max(0, Math.min(1, v));
const luma = (d, i) => (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;

// mask holds one byte per pixel. 255 keeps the pixel's own color.
export function noirRGBA(input, mask, strength = 1, contrast = 0) {
  if (
    input.length % 4 ||
    mask.length !== input.length / 4 ||
    !(strength >= 0 && strength <= 1) ||
    !(contrast >= 0 && contrast <= 1)
  )
    throw Error("Invalid noir mask");
  const out = new Uint8ClampedArray(input);
  for (let i = 0, j = 0; i < input.length; i += 4, j++) {
    const amount = strength * (1 - mask[j] / 255);
    if (!amount) continue;
    const g = luma(input, i);
    const grey = 255 * (g + (g * g * (3 - 2 * g) - g) * contrast);
    for (let k = 0; k < 3; k++) out[i + k] = input[i + k] + (grey - input[i + k]) * amount;
  }
  return out;
}

// One modelling-clay color with a trace of the painted detail. Eyes and brows
// keep more of theirs, or the face would go blank.
export function clayRGBA(input, detail = 0.28, clay = [205, 187, 168]) {
  if (input.length % 4 || !(detail >= 0 && detail <= 1)) throw Error("Invalid clay input");
  const out = new Uint8ClampedArray(input);
  for (let i = 0; i < input.length; i += 4) {
    const v = 1 - detail + detail * clamp(luma(input, i) * 1.15);
    for (let k = 0; k < 3; k++) out[i + k] = clay[k] * v;
  }
  return out;
}
