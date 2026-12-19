import { accents, keepsColor } from "./render/palettes.js";
// All strengths, threshold, warmth, outline and light power are percentages.
// The scene light lives in the project. Surface settings are standard VRM 1 MToon.
export const shadowColors = {
  Slate: "#82899f",
  Lilac: "#9986be",
  Iris: "#7980bd",
  Ocean: "#6495b2",
  Jade: "#769d93",
  Rose: "#bb7888",
  Clay: "#b9826b",
  Graphite: "#858585",
};
// Where each lighting look aims its key light. Their colors and extra lights
// are in integration/loader.mjs. Studio, Warm and Cool come from Character Lab,
// with the key scaled by the same balance as the rest of that rig.
export const lightings = {
  Classic: { azimuth: 31, elevation: 41, intensity: 100 },
  Studio: { azimuth: 23, elevation: 34, intensity: 83 },
  Warm: { azimuth: -34, elevation: 31, intensity: 99 },
  Cool: { azimuth: 39, elevation: 30, intensity: 95 },
};
// Energy edges the figure in two glowing colors, like a comic cover.
lightings.Energy = {
  azimuth: 12,
  elevation: 38,
  intensity: 80,
  primary: "#ff3b0a",
  secondary: "#ffc21a",
  backdrop: "Swirl",
  glow: 100,
  hairGlow: 70,
  eyeGlow: 80,
};
export const energies = {
  Flame: ["#ff3b0a", "#ffc21a"],
  Volt: ["#12d8ff", "#ffe93b"],
  Azure: ["#0a7dff", "#5fe6ff"],
  Nebula: ["#ff35d0", "#1fcfff"],
  Violet: ["#7a2bff", "#ff5fe0"],
  Venom: ["#2bff2b", "#d4ff2e"],
  Crimson: ["#ff1420", "#ff6a3d"],
  Blossom: ["#ff2477", "#ffd23a"],
};
export const backdrops = { Swirl: 0, Lightning: 1, Dark: 2 };
const light = lightings.Classic;
// Looks baked in shades of one color. Their own outlines and no colored rims.
const inks = { Manga: 0.002, Noir: 0.002, Clay: 0.09 };
export const presets = {
  Flat: {
    skin: 0,
    hair: 0,
    clothing: 0,
    color: shadowColors.Graphite,
    warmth: 0,
    threshold: 38,
    outline: 75,
    ...light,
  },
  Anime: {
    skin: 36,
    hair: 60,
    clothing: 65,
    color: shadowColors.Slate,
    warmth: 12,
    threshold: 55,
    outline: 100,
    ...light,
  },
  Hoyo: {
    skin: 54,
    hair: 100,
    clothing: 96,
    color: shadowColors.Lilac,
    warmth: 28,
    threshold: 53,
    outline: 90,
    ...light,
  },
  Manga: {
    skin: 60,
    hair: 100,
    clothing: 95,
    color: "#141414",
    warmth: 0,
    threshold: 54,
    outline: 158,
    ...light,
  },
  Noir: {
    skin: 82,
    hair: 90,
    clothing: 92,
    color: "#1c1c20",
    warmth: 0,
    threshold: 58,
    outline: 110,
    accent: "Eyes",
    ...light,
  },
  Clay: {
    skin: 48,
    hair: 48,
    clothing: 48,
    color: "#8d7a6a",
    warmth: 10,
    threshold: 50,
    outline: 45,
    ...light,
  },
};
export const monochrome = (preset) => Object.hasOwn(inks, preset);
export const ranges = {
  skin: ["Skin", 0, 100],
  hair: ["Hair", 0, 100],
  clothing: ["Clothing", 0, 100],
  warmth: ["Warmth", -100, 100],
  threshold: ["Cel threshold", 0, 100],
  outline: ["Outline thickness", 0, 200],
  azimuth: ["Direction", -180, 180, "°"],
  elevation: ["Elevation", -90, 90, "°"],
  intensity: ["Intensity", 0, 200],
};
// Only the Energy light has these.
export const energyRanges = {
  glow: ["Glow", 0, 200],
  hairGlow: ["Hair energy", 0, 100],
  eyeGlow: ["Eye glow", 0, 100],
};
export function chooseLight(p, name) {
  p.shading ??= { preset: "Anime" };
  for (const key of ["lighting", ...Object.keys(lightings.Energy)])
    delete p.shading[key];
  if (name !== "Studio") p.shading.lighting = name;
}
export function shadingFor(p) {
  const s = p.shading;
  if (s === undefined && p.base === "import") return null;
  if (s !== undefined && (!s || typeof s !== "object" || Array.isArray(s)))
    throw Error("Invalid shading settings.");
  const preset = s?.preset === "Illustrated" ? "Hoyo" : (s?.preset ?? "Anime");
  if (typeof preset !== "string" || !Object.hasOwn(presets, preset))
    throw Error("Unknown shading preset.");
  for (const [key, value] of Object.entries(s || {})) {
    if (key === "preset") continue;
    if (key === "accent" && typeof value === "string" && Object.hasOwn(accents, value))
      continue;
    if (
      key === "lighting" &&
      typeof value === "string" &&
      Object.hasOwn(lightings, value)
    )
      continue;
    if (
      key === "backdrop" &&
      typeof value === "string" &&
      Object.hasOwn(backdrops, value)
    )
      continue;
    if (
      ["color", "primary", "secondary"].includes(key) &&
      typeof value === "string" &&
      /^#[\da-f]{6}$/i.test(value)
    )
      continue;
    const range = Object.hasOwn(ranges, key)
      ? ranges[key]
      : Object.hasOwn(energyRanges, key) && energyRanges[key];
    if (
      !range ||
      !Number.isFinite(value) ||
      value < range[1] ||
      value > range[2]
    )
      throw Error("Invalid shading control: " + key);
  }
  // The PS2 shader is lit on its own terms.
  const lighting = p.build === "PS2" ? "Classic" : (s?.lighting ?? "Studio");
  return { ...presets[preset], ...lightings[lighting], ...s, preset, lighting };
}
function region(name) {
  if (/_(Face|Body)_\d+_SKIN|^(face|body|skin)$|\bskin\b/i.test(name))
    return "skin";
  if (/hair/i.test(name)) return "hair";
  if (
    /_CLOTH|outfit|shirt|pants|jacket|dress|boots|shoes|accessor|cloth|fabric|skirt/i.test(
      name,
    )
  )
    return "clothing";
}
export function surface(name, s) {
  const group = region(name);
  if (!s || !group) return;
  const strength = s[group] / 100;
  const warm = s.preset === "Manga" ? 0 : s.warmth / 100;
  const shade = (s.preset === "Manga" ? "#141414" : s.color)
    .match(/\w\w/g)
    .map((c, k) => {
      const tint =
        parseInt(c, 16) / 255 +
        [warm * 0.22, -Math.abs(warm) * 0.045, -warm * 0.22][k];
      return 1 - strength * (1 - Math.min(1, Math.max(0, tint)) ** 2.2);
    });
  // Raise the light cutoff on skin so the eyes and nose stay readable.
  const shift = 1 - (2 * s.threshold) / 100;
  return {
    shadeColorFactor: shade,
    shadingToonyFactor: group === "skin" ? 0.9 : 0.965,
    shadingShiftFactor:
      group === "skin" ? shift + 0.24 * (1 - Math.abs(shift)) : shift,
    outlineWidthFactor: (0.0008 * s.outline) / 100,
  };
}
export function shadeMaterial(m, s) {
  const t = m.extensions?.VRMC_materials_mtoon;
  const props = surface(m.name || "", s);
  if (monochrome(s?.preset) && !(s.preset === "Noir" && keepsColor(s.accent, m.name || ""))) {
    const pbr = m.pbrMetallicRoughness;
    if (pbr?.baseColorFactor) {
      const [r, g, b, a] = pbr.baseColorFactor,
        v = s.preset === "Clay" ? 1 : 0.3 * r + 0.59 * g + 0.11 * b;
      pbr.baseColorFactor = [v, v, v, a];
    }
    m.emissiveFactor = [0, 0, 0];
    if (t) {
      delete t.matcapTexture;
      delete t.rimMultiplyTexture;
      t.parametricRimColorFactor = [0, 0, 0];
      t.outlineColorFactor = [1, 0.85, 0.72].map((v) => inks[s.preset] * (s.preset === "Clay" ? v : 1));
      t.outlineLightingMixFactor = 0;
      if (pbr?.baseColorTexture)
        t.shadeMultiplyTexture = structuredClone(pbr.baseColorTexture);
      if (!props && s.preset === "Manga") t.shadeColorFactor = [1, 1, 1];
    }
  }
  if (!t || !props) return;
  if (s.preset === "Hoyo") {
    const strength = s[region(m.name)] / 100;
    t.parametricRimColorFactor = (
      region(m.name) === "skin" ? [0.05, 0.022, 0.014] : [0.093, 0.07, 0.11]
    ).map((v) => v * strength);
    t.parametricRimFresnelPowerFactor = 4.2;
    t.parametricRimLiftFactor = 0;
    t.rimLightingMixFactor = 0.25;
  }
  if (t.outlineWidthMode !== "worldCoordinates")
    delete props.outlineWidthFactor;
  Object.assign(t, props);
}
