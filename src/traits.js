import labWings from "./lab-wings.json" with { type: "json" };
export const earDefaults = {
  primary: "#9f5530",
  secondary: "#f0a774",
  tertiary: "#ffe7b6",
};
// Each wing style's own palette, matching its painted texture in public/library/wings.
const labPalette = ([primary, secondary, tertiary]) => ({
  primary,
  secondary,
  tertiary,
});
export const wingDefaults = {
  feathered: { primary: "#f6f2ea", secondary: "#bcc6d8", tertiary: "#7d879e" },
  bat: { primary: "#30263a", secondary: "#62465e", tertiary: "#e5dccb" },
  fairy: { primary: "#bfe8ff", secondary: "#f2a6e0", tertiary: "#6a7fd8" },
  dragon: { primary: "#7a2638", secondary: "#c8644a", tertiary: "#efe1bb" },
  ...Object.fromEntries(labWings.map((s) => [s.id, labPalette(s.colors)])),
};
// Picker tabs, in order. Character Lab's 60 sets come from art/wings/import_lab.mjs.
export const wingGroups = { Classic: ["feathered", "bat", "fairy", "dragon"] };
for (const { id, group } of labWings) (wingGroups[group] ??= []).push(id);
// The rest pose saved in the VRM. Flight modes play from it in the editor and engines.
export const wingPoses = { open: "Open", folded: "Folded" };
export const wingModes = {
  folded: "Folded",
  open: "Open",
  flap: "Flap",
  glide: "Glide",
};
// Either hand can hold any of these. weapon is the right hand, offhand the left.
const held = {
  sword: "Sword",
  wand: "Wand",
  pistol: "Pistol",
  shield: "Shield",
  katana: "Silver katana",
  "plasma-katana": "Plasma katana",
  "energy-katana": "Energy katana",
  tanto: "Tanto",
  kunai: "Kunai",
  "hunting-knife": "Hunting knife",
  cleaver: "Vibro-cleaver",
  greatsword: "UV greatsword",
  glaive: "Silver glaive",
  "drake-glaive": "Drake glaive",
  battleaxe: "Battleaxe",
  baton: "Shock baton",
  stake: "Wooden stake",
  "burst-pistol": "Burst pistol",
  revolver: "Revolver",
  smg: "SMG",
  "rail-rifle": "Rail rifle",
  blunderbuss: "Stake blunderbuss",
  shuriken: "Shuriken",
  claws: "Claw gauntlet",
  "stake-gauntlet": "Stake gauntlet",
  "exo-gauntlet": "Exo gauntlet",
};
// Picker tabs for the held items, in display order.
export const weaponGroups = {
  Blades: ["sword", "katana", "plasma-katana", "energy-katana", "tanto", "kunai", "hunting-knife", "cleaver", "greatsword"],
  Polearms: ["glaive", "drake-glaive", "battleaxe", "baton", "stake", "wand"],
  Guns: ["pistol", "burst-pistol", "revolver", "smg", "rail-rifle", "blunderbuss"],
  Gear: ["shield", "shuriken", "claws", "stake-gauntlet", "exo-gauntlet"],
};
export const heldSlots = { right: "weapon", left: "offhand" };
export const traitImage = (key, value) =>
  "pieces/" + (key === "offhand" ? "weapon" : key) + "-" + value + ".webp";
export const traits = {
  ears: {
    deer: "Deer",
    rabbit: "Rabbit",
    dog: "Dog",
    cat: "Cat",
    horse: "Horse",
    elf: "Elf",
    orc: "Orc",
  },
  horns: {
    ram: "Ram",
    demon: "Demon",
    dragon: "Dragon",
    oni: "Oni",
  },
  tusks: {
    small: "Small tusks",
    large: "Large tusks",
  },
  beast: {
    wolf: "Wolf",
    dragon: "Dragon",
  },
  tail: {
    devil: "Devil",
    dragon: "Dragon",
    wolf: "Wolf",
  },
  facePaint: {
    fawn: "Fawn",
    cat: "Cat whiskers",
    scar: "Cheek scar",
    brow: "Eyebrow scar",
    kiss: "Kiss print",
    bandage: "Bandage",
    war: "Crimson stripe",
    bindi: "Bindi",
    stars: "Star dust",
    freckles: "Freckles",
  },
  facialHair: {
    thin: "Pencil mustache",
    thick: "Thick mustache",
    handlebar: "Handlebar",
    stubble: "Stubble",
    medium: "Trimmed beard",
    full: "Full beard",
    braided: "Braided beard",
  },
  headwear: {
    "visor-helmet": "Visor helmet",
    "heavy-helmet": "Heavy helmet",
    "racing-helmet": "Racing helmet",
    "oni-helmet": "Oni helmet",
    "goggle-helmet": "Goggle helmet",
    headset: "Headset",
    hood: "Hood",
  },
  facewear: {
    shades: "Round shades",
    goggles: "Goggles",
    "vr-visor": "VR visor",
    "shinobi-mask": "Shinobi mask",
    "gas-mask": "Gas mask",
    "half-mask": "Half mask",
  },
  earrings: {
    stud: "Gold studs",
    hoop: "Small gold hoops",
    large: "Large gold hoops",
  },
  wings: {
    feathered: "Feathered",
    bat: "Bat",
    fairy: "Fairy",
    dragon: "Dragon",
    ...Object.fromEntries(labWings.map((s) => [s.id, s.label])),
  },
  weapon: held,
  offhand: held,
};
export const enabled = (v) => !!v && v !== "none";
export function validateTraits(p) {
  for (const [k, choices] of Object.entries(traits))
    if (
      p[k] !== undefined &&
      p[k] !== "none" &&
      (typeof p[k] !== "string" || !Object.hasOwn(choices, p[k]))
    )
      throw Error("Unknown " + k);
  if (
    p.earColors !== undefined &&
    (!p.earColors ||
      typeof p.earColors !== "object" ||
      Array.isArray(p.earColors) ||
      Object.entries(p.earColors).some(
        ([k, v]) =>
          !Object.hasOwn(earDefaults, k) ||
          typeof v !== "string" ||
          !/^#[\da-f]{6}$/i.test(v),
      ))
  )
    throw Error("Invalid ear colors");
  if (
    p.wingColors !== undefined &&
    (!p.wingColors ||
      typeof p.wingColors !== "object" ||
      Array.isArray(p.wingColors) ||
      Object.entries(p.wingColors).some(
        ([k, v]) =>
          !Object.hasOwn(wingDefaults.feathered, k) ||
          typeof v !== "string" ||
          !/^#[\da-f]{6}$/i.test(v),
      ))
  )
    throw Error("Invalid wing colors");
  for (const key of ["hornColors", "tailColors", "beastColors", "headwearColors", "facewearColors"])
    if (
      p[key] !== undefined &&
      (!p[key] ||
        typeof p[key] !== "object" ||
        Array.isArray(p[key]) ||
        Object.entries(p[key]).some(
          ([k, v]) =>
            !(key.endsWith("wearColors") ? ["primary", "secondary", "tertiary"] : ["primary", "secondary"]).includes(k) ||
            typeof v !== "string" ||
            !/^#[\da-f]{6}$/i.test(v),
        ))
    )
      throw Error("Invalid " + key.replace("Colors", "") + " colors");
  if (p.wingPose !== undefined && !Object.hasOwn(wingPoses, p.wingPose))
    throw Error("Unknown wing pose");
  if (
    p.toenails !== undefined &&
    p.toenails !== "none" &&
    (typeof p.toenails !== "string" || !/^#[\da-f]{6}$/i.test(p.toenails))
  )
    throw Error("Invalid nail color");
}
