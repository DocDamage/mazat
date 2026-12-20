import { bald, hairColors, hairStyle } from "../hair.js";
import { selectPiece } from "../pieces.js";
import { physiques, sculptSettings, usesSculpt } from "../physiques.js";
import { defaultTints, dyeOptions, fabrics, fits } from "../wardrobe.js";
import { cloneShared } from "../state/history.js";
import {
  brows,
  deepTones,
  findModel,
  irises,
  project,
  sculptStarter,
} from "../catalog.js";
import { blendValues, checkSeed, pick, seeded, spread } from "./seed.js";

// Bump when the same seed would build a different character.
export const generationVersion = 1;
export const sections = ["Face", "Hair", "Body", "Clothes"];
const eyes = ["#3f2922", "#7c4731", "#c67e24", "#76b783", "#2ea8ab", "#629eee", "#535ad0", "#9858cf", "#a0acbe"];
const lips = ["#743a3e", "#ad474b", "#c57068", "#b63151", "#dc6377", "#a74372"];
const limit = (v, most = 100) => Math.round(Math.max(-most, Math.min(most, v)));

export function checkSections(locked = []) {
  if (!Array.isArray(locked) || locked.some((s) => !sections.includes(s)))
    throw Error("Lock any of: " + sections.join(", "));
  return new Set(locked);
}

// A few shared tendencies drive related controls, so faces and figures stay
// coherent instead of every slider landing on its own extreme.
function faceValues(next) {
  const soft = spread(next),
    open = spread(next),
    own = () => 10 * spread(next);
  return {
    eyeSize: limit(22 * open + 8 * soft + own(), 45),
    spacing: limit(own(), 30),
    tilt: limit(-16 * soft + own(), 40),
    browHeight: limit(14 * open + own(), 40),
    browAngle: limit(-14 * soft + own(), 35),
    jaw: limit(-12 * soft + own(), 40),
    chin: limit(-14 * soft + own(), 40),
    nose: limit(own(), 30),
    mouth: limit(10 * open + own(), 35),
    cheeks: limit(22 * soft + own(), 45),
    noseWidth: limit(own(), 30),
    lips: limit(14 * soft + own(), 40),
  };
}
function face(p, next) {
  const { hairLength, hairVolume } = p.values;
  p.values = {
    ...p.values,
    ...faceValues(next),
    ...(hairLength != null ? { hairLength } : {}),
    ...(hairVolume != null ? { hairVolume } : {}),
  };
  p.iris = pick(next, irises);
  p.eyeColor = pick(next, eyes);
  p.brow = pick(next, brows);
  p.lip = pick(next, lips);
}
function hair(p, next, lib) {
  const body = findModel(p.base).body;
  const rows = lib.pieces.filter(
    (r) => r.slot === "AllHair" && !r.hidden && r.id !== bald && Number.isFinite(hairStyle(r).order) && fits(r, body),
  );
  p.locks = {};
  selectPiece(p, "AllHair", pick(next, rows).id, lib.pieces);
  // Natural colors first. The rest of the palette is an occasional accent.
  const colors = hairColors(lib.hair).map((h) => h.label);
  p.hair = pick(next, next() < 0.75 ? colors.slice(0, 9) : colors);
  p.browColor = "hair";
  p.values.hairLength = limit(25 * spread(next), 50);
  p.values.hairVolume = limit(20 * spread(next), 40);
  delete p.hairTips;
}
function body(p, next, lib) {
  const kind = findModel(p.base).body;
  const tones = [...lib.skins.map((_, i) => i + 1), ...deepTones.map((t) => t.value)];
  p.tone = pick(next, tones);
  if (!usesSculpt(p.build)) return;
  // Dwarf reshapes the whole figure, so it is chosen, never rolled.
  const names = Object.keys(physiques[kind]).filter((k) => k !== "Dwarf");
  const preset = pick(next, names),
    other = pick(next, names);
  const blended = blendValues(
    { ...Object.fromEntries(Object.keys(physiques[kind][other]).map((k) => [k, 0])), ...physiques[kind][preset] },
    { ...Object.fromEntries(Object.keys(physiques[kind][preset]).map((k) => [k, 0])), ...physiques[kind][other] },
    0.4 * next(),
  );
  const tall = spread(next);
  p.sculpt = {
    preset,
    values: {
      ...Object.fromEntries(Object.entries(blended).map(([k, v]) => [k, limit(v)])),
      legLength: limit(45 * tall + 12 * spread(next)),
      torsoLength: limit(30 * tall + 12 * spread(next)),
      armLength: limit(40 * tall + 10 * spread(next)),
    },
  };
}
function clothes(p, next, lib) {
  const kind = findModel(p.base).body;
  const rack = (slot) =>
    lib.pieces.filter(
      (r) => r.slot === slot && r.parts && !r.hidden && !r.legacySlot && (!r.family || r.family === r.id) && fits(r, kind),
    );
  const wear = { ...p.wear };
  for (const slot of ["Tops", "Bottoms", "Onepiece", "Shoes", "Outerwear", "Socks"]) delete wear[slot];
  for (const slot of Object.keys(wear)) if (slot.startsWith("Accessory")) delete wear[slot];
  p.outfit = p.base;
  p.wear = wear;
  p.tints = {};
  p.textures = {};
  delete p.fashion;
  for (const key of Object.keys(p.decals ?? {}))
    if (key !== "body" && key !== "face") delete p.decals[key];
  if (p.decals && !Object.keys(p.decals).length) delete p.decals;
  const suits = rack("Onepiece");
  const slots = suits.length && next() < 0.2 ? ["Onepiece", "Shoes"] : ["Tops", "Bottoms", "Shoes"];
  // Two main colors and one accent, shared by the whole outfit.
  const palette = Object.values(fabrics);
  const colors = [pick(next, palette), pick(next, palette), pick(next, palette)];
  for (const [n, slot] of slots.entries()) {
    const row = pick(next, rack(slot));
    if (!row) continue;
    selectPiece(p, slot, row.id, lib.pieces);
    Object.assign(p.tints, defaultTints(row));
    dyeOptions(row)
      .slice(0, 3)
      .forEach(({ key }, i) => (p.tints[key] = colors[(n + i) % 3]));
  }
}
const builders = { Face: face, Hair: hair, Body: body, Clothes: clothes };

// lib needs its fitted pieces: { ...index.json, pieces: wardrobeCatalog(...) }.
export function randomCharacter(seed, lib, { body: kind, build = "Sculpt" } = {}) {
  checkSeed(seed);
  if (!lib.pieces?.length) throw Error("The character library is unavailable.");
  if (kind && !["Female", "Male"].includes(kind)) throw Error("Choose Female or Male.");
  kind ??= seeded(seed, "Base")() < 0.5 ? "Female" : "Male";
  const id = kind === "Male" ? "Rimor" : "Yvette-Proto";
  const p = usesSculpt(build) ? sculptStarter(id) : project(id, true);
  p.build = build;
  p.name = "Character " + seed;
  for (const name of sections) builders[name](p, seeded(seed, name), lib);
  p.generation = { version: generationVersion, seed };
  return p;
}

// A new take on an existing character. Locked sections stay exactly as they
// are. Numbers move part of the way toward the new ones.
export function varyCharacter(recipe, seed, lib, { locked = [], strength = 0.5 } = {}) {
  checkSeed(seed);
  const keep = checkSections(locked);
  if (!(strength >= 0 && strength <= 1)) throw Error("Choose a strength from 0 to 1.");
  if (recipe.base === "import") throw Error("Variations need a library character.");
  const p = cloneShared(recipe);
  for (const name of sections) {
    if (keep.has(name)) continue;
    const before = cloneShared(p);
    builders[name](p, seeded(seed, name), lib);
    if (name === "Face" || name === "Hair") p.values = blendRounded(before.values, p.values, strength);
    if (name === "Body" && p.sculpt)
      p.sculpt.values = blendRounded(
        sculptSettings(findModel(p.base).body, before.sculpt).values,
        p.sculpt.values,
        strength,
      );
  }
  p.generation = { version: generationVersion, seed };
  return p;
}
function blendRounded(a, b, t) {
  const all = Object.fromEntries([...Object.keys(a), ...Object.keys(b)].map((k) => [k, a[k] ?? 0]));
  const full = Object.fromEntries(Object.keys(all).map((k) => [k, b[k] ?? all[k]]));
  return Object.fromEntries(
    Object.entries(blendValues(all, full, t)).map(([k, v]) => [k, Math.round(v)]),
  );
}
