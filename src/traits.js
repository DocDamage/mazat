export const earDefaults = {
  primary: "#9f5530",
  secondary: "#f0a774",
  tertiary: "#ffe7b6",
};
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
    p.toenails !== undefined &&
    p.toenails !== "none" &&
    (typeof p.toenails !== "string" || !/^#[\da-f]{6}$/i.test(p.toenails))
  )
    throw Error("Invalid nail color");
}
