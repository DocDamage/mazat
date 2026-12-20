import { proportionKeys } from "./anatomy/proportions.js";
// Independent of the original body sliders. Overrides are absolute control
// values so recipes, double-click reset and switching styles agree.
export const builds = ["Chibi", "Sculpt", "PS2"];
export const buildLabel = (id) => (id === "Sculpt" ? "Anime" : id);
export const usesSculpt = (build) => build === "Sculpt" || build === "PS2";
export const bodyKeys = ["shoulders", "bust", "waist", "hips", "thighs"];
export const sculptLabels = {
  frame: "Shoulder width",
  delts: "Deltoids",
  arms: "Upper arms",
  forearms: "Forearms",
  chest: "Chest",
  bust: "Bust volume",
  lift: "Bust height",
  separation: "Separation",
  ribs: "Rib cage",
  back: "Upper back",
  waist: "Waist",
  hips: "Hip width",
  seat: "Glutes",
  thighs: "Thighs",
  calves: "Calves",
  neck: "Neck width",
  definition: "Definition",
  pecs: "Pec shape",
  pecLines: "Pec definition",
  abs: "Ab size",
  abLines: "Ab definition",
  obliques: "Obliques",
  armLines: "Arm definition",
  legLines: "Leg definition",
  abRows: "Ab rows",
  abStyle: "Ab style",
  pecStyle: "Pec style",
  lats: "Back shape",
  backLines: "Back definition",
  backStyle: "Back style",
  sulcus: "Chest separation detail",
  underfold: "Inframammary fold",
  rootWidth: "Breast root width",
  rootHeight: "Breast root position",
  bustLeft: "Left breast volume",
  bustRight: "Right breast volume",
  cleft: "Gluteal cleft depth",
  cleftWidth: "Gluteal cleft width",
  gluteShape: "Gluteal contour",
  seatFold: "Infragluteal fold",
  seatLeft: "Left glute volume",
  seatRight: "Right glute volume",
  softness: "Contour softness",
  asymmetry: "Anatomical asymmetry",
  legLength: "Leg length",
  torsoLength: "Torso length",
  neckLength: "Neck length",
  armLength: "Arm length",
  handSize: "Hand size",
  footSize: "Foot size",
};
// Zero is a smooth surface, so these only go up.
export const fromZero = [
  "pecs",
  "pecLines",
  "abs",
  "abLines",
  "obliques",
  "lats",
  "backLines",
  "armLines",
  "legLines",
  "sulcus",
  "underfold",
  "cleft",
  "gluteShape",
  "seatFold",
  "softness",
];
// Patterns for the painted lines. Each belongs to a definition slider.
export const patterns = {
  pecStyle: {
    lines: "pecLines",
    base: 0,
    choices: { Rounded: 0, Square: 1, Striated: 2 },
  },
  abRows: {
    lines: "abLines",
    base: 6,
    choices: { "4-pack": 4, "6-pack": 6, "8-pack": 8 },
  },
  abStyle: {
    lines: "abLines",
    base: 0,
    choices: { Even: 0, Staggered: 1, Tapered: 2 },
  },
  backStyle: {
    lines: "backLines",
    base: 0,
    choices: { Natural: 0, Winged: 1, Demon: 2 },
  },
};
export function sculptGroups(body) {
  return {
    Proportions: proportionKeys,
    Torso: [
      ...(body === "Female"
        ? ["bust", "lift", "separation"]
        : ["chest", "definition"]),
      "ribs",
      "back",
      "waist",
    ],
    ...(body === "Male" ? { Pecs: ["pecs", "pecLines", "pecStyle"] } : {}),
    Abs: ["abs", "abLines", "obliques", "abRows", "abStyle"],
    "Back muscles": ["lats", "backLines", "backStyle"],
    "Lower body": ["hips", "seat", "thighs", "calves", "legLines"],
    "Anatomical definition": [
      ...(body === "Female"
        ? ["sulcus", "underfold", "rootWidth", "rootHeight", "bustLeft", "bustRight"]
        : []),
      "cleft",
      "cleftWidth",
      "gluteShape",
      "seatFold",
      "seatLeft",
      "seatRight",
      "softness",
      "asymmetry",
    ],
    "Shoulders & arms": [
      "frame",
      "delts",
      "arms",
      "forearms",
      "armLines",
      "neck",
    ],
  };
}
export const physiques = {
  Female: {
    Slim: {
      frame: -14,
      arms: -10,
      waist: -18,
      ribs: -12,
      bust: -38,
      hips: -27,
      seat: -18,
      thighs: -25,
      calves: -14,
    },
    Athletic: {
      frame: 40,
      delts: 40,
      arms: 32,
      forearms: 26,
      back: 24,
      ribs: 12,
      bust: 6,
      lift: 20,
      waist: -18,
      hips: 12,
      seat: 40,
      thighs: 36,
      calves: 41,
      neck: 12,
    },
    Curvy: {
      frame: 13,
      arms: 15,
      forearms: 10,
      bust: 46,
      lift: 10,
      waist: -25,
      hips: 79,
      seat: 78,
      thighs: 84,
      calves: 42,
    },
    Hourglass: {
      frame: 26,
      delts: 8,
      arms: 14,
      forearms: 12,
      bust: 88,
      lift: 17,
      separation: -10,
      ribs: 18,
      waist: -59,
      hips: 64,
      seat: 60,
      thighs: 48,
      calves: 28,
    },
    // Short limbs and neck on a broad, strong frame.
    Dwarf: {
      legLength: -170,
      armLength: -120,
      torsoLength: -20,
      neckLength: -55,
      handSize: 45,
      footSize: 35,
      frame: 52,
      delts: 40,
      arms: 46,
      forearms: 44,
      back: 30,
      ribs: 34,
      bust: 20,
      waist: 12,
      hips: 30,
      seat: 36,
      thighs: 58,
      calves: 52,
      neck: 40,
    },
  },
  Male: {
    Slim: {
      frame: -23,
      arms: -13,
      forearms: -10,
      chest: -14,
      ribs: -20,
      back: -15,
      waist: -25,
      hips: -15,
      thighs: -18,
      calves: -9,
    },
    Athletic: {
      frame: 34,
      delts: 34,
      arms: 28,
      forearms: 27,
      chest: 37,
      ribs: 13,
      back: 27,
      waist: -24,
      definition: 42,
      neck: 22,
      seat: 15,
      thighs: 24,
      calves: 30,
    },
    Muscular: {
      frame: 66,
      delts: 65,
      arms: 64,
      forearms: 57,
      chest: 69,
      ribs: 30,
      back: 62,
      waist: -17,
      definition: 78,
      neck: 53,
      hips: 9,
      seat: 25,
      thighs: 50,
      calves: 49,
    },
    Heavyweight: {
      frame: 97,
      delts: 95,
      arms: 98,
      forearms: 95,
      chest: 97,
      ribs: 77,
      back: 94,
      waist: 42,
      definition: 63,
      neck: 98,
      hips: 16,
      seat: 47,
      thighs: 85,
      calves: 82,
    },
    // Short limbs and neck on a barrel chest.
    Dwarf: {
      legLength: -170,
      armLength: -120,
      torsoLength: -20,
      neckLength: -55,
      handSize: 50,
      footSize: 40,
      frame: 80,
      delts: 75,
      arms: 80,
      forearms: 82,
      chest: 85,
      ribs: 70,
      back: 72,
      waist: 30,
      definition: 40,
      neck: 60,
      hips: 20,
      seat: 40,
      thighs: 78,
      calves: 74,
    },
  },
};
export const defaultPreset = () => "Athletic";
export function sculptSettings(body, sculpt) {
  const preset =
    sculpt?.preset === undefined ? defaultPreset(body) : sculpt.preset;
  if (
    (sculpt !== undefined &&
      (!sculpt || typeof sculpt !== "object" || Array.isArray(sculpt))) ||
    typeof preset !== "string" ||
    !Object.hasOwn(physiques[body], preset) ||
    Object.keys(sculpt ?? {}).some((k) => k !== "preset" && k !== "values")
  )
    throw Error("Choose a physique for this body.");
  const values = sculpt?.values;
  if (
    values !== undefined &&
    (!values || typeof values !== "object" || Array.isArray(values))
  )
    throw Error("Invalid Sculpt values.");
  const keys = Object.values(sculptGroups(body)).flat();
  for (const [key, v] of Object.entries(values ?? {}))
    if (
      !keys.includes(key) ||
      !Number.isFinite(v) ||
      Math.abs(v) > 100 ||
      (fromZero.includes(key) && v < 0) ||
      (Object.hasOwn(patterns, key) &&
        !Object.values(patterns[key].choices).includes(v))
    )
      throw Error("Invalid Sculpt control: " + key);
  return { preset, values: { ...physiques[body][preset], ...values } };
}
