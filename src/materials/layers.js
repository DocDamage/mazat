import { convertIndexedToRgb, decode, encode } from "fast-png";

const linear = (x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
const srgb = (x) => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);
const toLinear = Float32Array.from({ length: 256 }, (_, i) => linear(i / 255));

// Straight-alpha source-over in linear light.
export function compositeRGBA(dst, src, opacity = 1) {
  if (dst.length !== src.length || dst.length % 4 || !(opacity >= 0 && opacity <= 1))
    throw Error("Invalid layer");
  const out = new Uint8ClampedArray(dst);
  for (let i = 0; i < dst.length; i += 4) {
    const a = (src[i + 3] / 255) * opacity;
    if (!a) continue;
    const b = dst[i + 3] / 255,
      c = a + b * (1 - a);
    for (let k = 0; k < 3; k++)
      out[i + k] =
        255 *
        srgb((toLinear[src[i + k]] * a + toLinear[dst[i + k]] * b * (1 - a)) / c);
    out[i + 3] = 255 * c;
  }
  return out;
}

// PNG bytes as 8-bit RGBA.
export function rgba(png, limit = 4096) {
  if (png.length < 24) throw Error("Choose a valid PNG file.");
  const header = new DataView(png.buffer, png.byteOffset, png.length);
  if (Math.max(header.getUint32(16), header.getUint32(20)) > limit)
    throw Error("Choose a PNG up to 4096 pixels wide and tall.");
  const image = decode(png);
  const { width, height } = image;
  const data = image.palette ? convertIndexedToRgb(image) : image.data;
  if (image.depth > 8) throw Error("Choose an 8-bit PNG.");
  const n = data.length / (width * height);
  if (n === 4) return { width, height, data };
  const out = new Uint8ClampedArray(4 * width * height);
  for (let i = 0, j = 0; i < data.length; i += n, j += 4) {
    const grey = n < 3;
    for (let k = 0; k < 3; k++) out[j + k] = data[i + (grey ? 0 : k)];
    out[j + 3] = n === 2 ? data[i + 1] : 255;
  }
  return { width, height, data: out };
}
const pack = (width, height, data) =>
  encode({ width, height, channels: 4, data }, { zlib: { level: 2 } });

// Nearest texel keeps hard edges and never mixes in hidden colors.
function fit({ width, height, data }, w, h) {
  if (width === w && height === h) return data;
  const out = new Uint8ClampedArray(4 * w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i =
        4 *
        (Math.floor(((y + 0.5) * height) / h) * width +
          Math.floor(((x + 0.5) * width) / w));
      out.set(data.subarray(i, i + 4), 4 * (y * w + x));
    }
  return out;
}

// Lay a decal over a texture with the same UV layout. Cutouts stay cut out.
export function applyDecal(png, decal, opacity) {
  if (!opacity) return png;
  const base = rgba(png, 8192);
  const data = compositeRGBA(
    base.data,
    fit(rgba(decal), base.width, base.height),
    opacity / 100,
  );
  for (let i = 3; i < data.length; i += 4) data[i] = base.data[i];
  return pack(base.width, base.height, data);
}

// Dye the ends of each lock. Strand textures run from root (top) to tip.
export function tipColor(png, hex, start) {
  const { width, height, data } = rgba(png, 8192);
  const tip = hex.match(/\w\w/g).map((s) => linear(parseInt(s, 16) / 255));
  const light = (i) =>
    0.2126 * toLinear[data[i]] + 0.7152 * toLinear[data[i + 1]] + 0.0722 * toLinear[data[i + 2]];
  // Measure the painted shading against the lit color, so it carries over.
  let top = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i + 3]) top = Math.max(top, light(i));
  if (!top) return png;
  const out = new Uint8ClampedArray(data);
  const from = start / 100;
  for (let y = 0; y < height; y++) {
    const u = Math.max(0, Math.min(1, ((y + 0.5) / height - from) / Math.max(0.05, 1 - from)));
    const amount = u * u * (3 - 2 * u);
    if (!amount) continue;
    for (let i = 4 * y * width; i < 4 * (y + 1) * width; i += 4) {
      const shade = Math.sqrt(light(i) / top);
      for (let k = 0; k < 3; k++) {
        const own = toLinear[data[i + k]];
        out[i + k] = 255 * srgb(own + (tip[k] * shade - own) * amount);
      }
    }
  }
  return pack(width, height, out);
}

// Apply a pixel function to a PNG and keep its size and alpha.
export function mapPixels(png, run) {
  const { width, height, data } = rgba(png, 8192);
  return pack(width, height, run(data));
}

const png64 = /^iVBORw0KGgo[A-Za-z0-9+/]+=*$/;
const maxDecal = 24 * 2 ** 20;
export function validateLayers(p) {
  const { decals, hairTips } = p;
  if (decals !== undefined) {
    if (!decals || typeof decals !== "object" || Array.isArray(decals))
      throw Error("Invalid decals.");
    const rows = Object.entries(decals);
    if (rows.length > 32) throw Error("Use at most 32 decals.");
    for (const [key, d] of rows)
      if (
        !d ||
        typeof d !== "object" ||
        Object.keys(d).some((k) => k !== "image" && k !== "opacity") ||
        typeof d.image !== "string" ||
        d.image.length > maxDecal ||
        !png64.test(d.image) ||
        (d.opacity !== undefined && !(d.opacity >= 0 && d.opacity <= 100))
      )
        throw Error("Invalid decal: " + key);
  }
  if (
    hairTips !== undefined &&
    (!hairTips ||
      typeof hairTips !== "object" ||
      Object.keys(hairTips).some((k) => k !== "color" && k !== "start") ||
      typeof hairTips.color !== "string" ||
      !/^#[\da-f]{6}$/i.test(hairTips.color) ||
      (hairTips.start !== undefined && !(hairTips.start >= 0 && hairTips.start <= 90)))
  )
    throw Error("Invalid hair tips.");
}
// Short cache key for long image data.
export function textKey(s = "") {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return s.length + ":" + (h >>> 0).toString(36);
}
