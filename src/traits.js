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
const held = { sword: "Sword", wand: "Wand", pistol: "Pistol", shield: "Shield" };
export const heldSlots = { right: "weapon", left: "offhand" };
export const traitImage = (key, value) =>
  "pieces/" + (key === "offhand" ? "weapon" : key) + "-" + value + ".webp";
export const hatDefaults = {
  ranger: { primary: "#ad6340", secondary: "#493044", tertiary: "#ffcb68" },
  beret: { primary: "#29847e", secondary: "#203452", tertiary: "#f2be58" },
  officer: { primary: "#35446c", secondary: "#1e2036", tertiary: "#efbd62" },
  witch: { primary: "#392c50", secondary: "#ad4671", tertiary: "#ffc667" },
  sun: { primary: "#f3cb86", secondary: "#e7604b", tertiary: "#ffc954" },
  cap: { primary: "#c43e40", secondary: "#55253b", tertiary: "#fff1d5" },
  beanie: { primary: "#35496a", secondary: "#536889", tertiary: "#ffbf49" },
};
export const traits = {
  hat: {
    ranger: "Frontier hat",
    beret: "Feather beret",
    officer: "Peaked cap",
    witch: "Starlight hat",
    sun: "Straw sun hat",
    cap: "Baseball cap",
    beanie: "Cuffed beanie",
  },
  ears: {
    deer: "Deer",
    rabbit: "Rabbit",
    dog: "Dog",
    cat: "Cat",
    horse: "Horse",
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
  for (const field of ["earColors", "hatColors"]) {
    const colors = p[field];
    if (colors === undefined) continue;
    if (
      !colors ||
      typeof colors !== "object" ||
      Array.isArray(colors) ||
      Object.entries(colors).some(
        ([k, v]) =>
          !Object.hasOwn(earDefaults, k) ||
          typeof v !== "string" ||
          !/^#[\da-f]{6}$/i.test(v),
      )
    )
      throw Error(
        field === "earColors" ? "Invalid ear colors" : "Invalid hat colors",
      );
  }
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
  if (p.wingPose !== undefined && !Object.hasOwn(wingPoses, p.wingPose))
    throw Error("Unknown wing pose");
  if (
    p.toenails !== undefined &&
    p.toenails !== "none" &&
    (typeof p.toenails !== "string" || !/^#[\da-f]{6}$/i.test(p.toenails))
  )
    throw Error("Invalid nail color");
}
