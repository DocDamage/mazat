import { traits, wingDefaults, wingPoses } from "../src/traits.js";
import { beastDefaults, hornDefaults, tailDefaults } from "../src/races.js";
import { facewearDefaults, headwearDefaults } from "../src/headwear.js";
import {
  builds,
  physiques,
  sculptLabels,
  sculptGroups,
  patterns,
  defaultPreset,
} from "../src/physiques.js";
import {
  regionsFor,
  tissueLabels,
  tissueModes,
  tissuePresets,
  tissueQualities,
} from "../src/soft-tissue.js";
import { hairStyle, hairColors, normalizeHair } from "../src/hair.js";
import { defaultTints, normalizeOutfit, wardrobeCatalog, fabrics } from "../src/wardrobe.js";
import { backdrops, energies, energyRanges, lightings, presets, ranges, shadowColors } from "../src/shading.js";
import { readFile, writeFile, mkdir, mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { templates, fromTemplate } from "../src/templates.js";
import {
  cast,
  brows,
  irises,
  features,
  project,
  sculptStarter,
  deepTones,
  fantasyTones,
} from "../src/catalog.js";
import { compose } from "../src/compose.js";
import { fashionBuilds, fashionLabels, validateFashion } from "../src/fashion/fit.js";
import { readAvatar } from "../src/avatar.js";
import { accents } from "../src/render/palettes.js";

const root = fileURLToPath(new URL("../", import.meta.url));
const library = path.join(root, "public", "library");
export async function index() {
  try {
    return JSON.parse(await readFile(path.join(library, "index.json"), "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return { importOnly: true, skins: [], hair: [] };
  }
}
export async function availableOptions() {
  const lib = await index();
  if (lib.importOnly)
    return {
      importOnly: true,
      templates: [],
      rigs: [],
      fabrics,
      features,
      shading: { presets, ranges, shadowColors, lightings },
      usage:
        "Use inputVrm with a path to a self-contained VRM 1.0. Inspect that file for material indices before choosing tints. Starters require a local library.",
    };
  const rigs = cast.map(({ id, body, style, tone, color }) => ({
    id,
    body,
    style: hairStyle({ id, label: style }).label,
    tone,
    hair: color,
  }));
  return {
    builds,
    sculpt: {
      labels: sculptLabels,
      patterns,
      usage:
        "Set build to Sculpt (Anime) or PS2. New characters default to Athletic. Choose sculpt.preset and supply optional absolute overrides in sculpt.values from -100 to 100. abs, abLines, obliques, lats, backLines, armLines, legLines, cleft, gluteShape, seatFold, softness, (female only) sulcus and underfold and (male only) pecs and pecLines go from 0 to 100. patterns lists the values for abRows, abStyle, backStyle and (male only) pecStyle, which need their definition slider above 0. legLength, torsoLength, neckLength, armLength, handSize and footSize move the skeleton along with the mesh and clothes. Standard body sliders remain saved for other builds.",
      ...Object.fromEntries(
        Object.keys(physiques).map((body) => [
          body,
          {
            default: defaultPreset(body),
            presets: physiques[body],
            groups: sculptGroups(body),
          },
        ]),
      ),
    },
    softTissue: {
      labels: tissueLabels,
      modes: tissueModes,
      presets: tissuePresets,
      qualities: Object.keys(tissueQualities),
      regions: { Female: regionsFor("Female"), Male: regionsFor("Male") },
      usage:
        'Optional secondary motion for Sculpt and PS2. Set softTissue: { breast: { mode: "simulated", preset: "Average" } } per region. values, left and right override the preset from 0 to 100. The simulation runs in Mazat only. The VRM keeps the settings as asset.extras.mazatSoftTissue, and breast settings also become approximate VRM spring bone stiffness and drag. Glutes have no spring bones on these rigs.',
    },
    fashion: {
      labels: fashionLabels,
      builds: fashionBuilds,
      usage:
        'Optional fit changes for worn clothes: fashion: { version: 1, edits: { "Bottoms-104": { hemLength: 40, flare: 60 } } }. Use whole numbers within the adjustments range that list_pieces gives for each cut. 0 is the stock fit. Chibi keeps the settings without applying them.',
    },
    templates: templates.map(({ id, name, recipe }) => ({
      id,
      name,
      body: cast.find((x) => x.id === recipe.base).body,
      preview: "templates/" + id + "-full.webp",
      ...fromTemplate(id),
    })),
    rigs,
    fabrics,
    fittedParts:
      "Use list_pieces with body, slot or query. wear maps slots to fitted IDs, locks maps hair IDs. Use locks.AllHair = Bald by itself to remove hair. Scalp color follows hair automatically. Select a finish ID in wear, then use that finish's dyes[].key for Primary/Secondary/Tertiary hex tints or PNG textures. materials[].key edits a whole surface. Omit unwanted slots. Use outfit none for no clothes.",
    shading: {
      presets,
      ranges,
      shadowColors,
      lightings,
      accents: Object.keys(accents),
      energyRanges,
      energies,
      backdrops: Object.keys(backdrops),
      usage:
        'Use shading: { preset: "Anime" } with optional control overrides. Set lighting to a lightings key for a full light setup. Scene light settings are project-only. Noir and Clay are baked into the textures. Noir takes accent, one of accents, to leave that part in color.',
    },
    layers:
      'decals lays a transparent PNG over a texture: decals: { body: { image: "<base64 PNG>", opacity: 80 } }. Keys are body, face or a garment material key, and the PNG must follow that texture\'s UV layout. hairTips dyes the ends of the hair: hairTips: { color: "#e05a9c", start: 45 }, where start runs from 0 (root) to 90.',
    skinTones: lib.skins.map((s, i) => [i + 1, s.color]),
    deepSkinTones: deepTones.map(({ value, color }) => [value, color]),
    fantasySkinTones: fantasyTones.map(({ value, color }) => [value, color]),
    ...Object.fromEntries(
      Object.entries(traits).map(([k, v]) => [k, ["none", ...Object.keys(v)]]),
    ),
    toenails: "none or #RRGGBB",
    wingColors: wingDefaults,
    wingPose: Object.keys(wingPoses),
    hornColors: hornDefaults,
    tailColors: tailDefaults,
    beastColors: beastDefaults,
    headwearColors: headwearDefaults,
    facewearColors: facewearDefaults,
    hair: hairColors(lib.hair).map((h) => h.label),
    brows,
    irises,
    features,
    usage:
      "To edit your own model, supply inputVrm with a VRM 1.0 file path instead of a starter. Set template to a template id and override individual fields. Set body to Female or Male for a plain starter. Templates and starters default to Sculpt (Anime). Set build to PS2 for faceted geometry and retro lighting. Set build to Chibi for compact proportions and mobile VRM export. All share the wardrobe. Use rig IDs for base and style (hair mesh). Choose clothing with wear and list_pieces. Use Onepiece for a dress or costume. Use a tone number from skinTones, deepSkinTones or fantasySkinTones, hair label, iris name, brow number, browColor (#RRGGBB or hair to follow hair color), eyeColor and lip hex and values from -100 to 100. tints maps material keys to hex. With ears, earColors accepts primary (fur), secondary (inner ear) and tertiary (tuft) as #RRGGBB. With wings, wingColors accepts primary, secondary and tertiary (accent) as #RRGGBB over that style's palette, and wingPose sets the rest pose saved in the VRM (open or folded). Fantasy races: ears elf or orc are skin and follow the tone; horns (ram, demon, dragon, oni) take hornColors primary (base) and secondary (tip); tusks small or large; tail (devil, dragon, wolf) hangs on its own spring bones and takes tailColors primary and secondary; beast (wolf, dragon) adds a muzzle in the skin tone with beastColors primary (nose or spikes) and secondary (lower jaw); facialHair braided adds two plaits; sculpt.preset Dwarf shortens the limbs and neck. The VRM also carries Folded, Open, Flap and Glide wing animations. weapon (right hand) and offhand (left hand) each hold one item (blades: sword, katana, plasma-katana, energy-katana, tanto, kunai, hunting-knife, cleaver, greatsword; polearms: glaive, drake-glaive, battleaxe, baton, stake, wand; guns: pistol, burst-pistol, revolver, smg, rail-rifle, blunderbuss; gear: shield, shuriken, claws, stake-gauntlet, exo-gauntlet) on a Weapon_R or Weapon_L socket bone, with Weapon Grip Right and Weapon Grip Left finger animations. headwear (visor-helmet, heavy-helmet, racing-helmet, oni-helmet, goggle-helmet, headset, hood) and facewear (shades, goggles, vr-visor, shinobi-mask, gas-mask, half-mask) ride the head and take headwearColors or facewearColors primary (shell), secondary (trim) and tertiary (visor or lens; it glows on visors) as #RRGGBB. The closed helmets hide the hair; the headset sizes itself to the hair.",
  };
}
export async function createCharacter(input, stem = "avatar") {
  if (!/^[A-Za-z0-9_-]{1,60}$/.test(stem))
    throw Error(
      "Output name must contain 1–60 letters, digits, underscores or hyphens.",
    );
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw Error("Expected a JSON object.");
  const { body, template, inputVrm, ...options } = input;
  const lib = await index();
  if (inputVrm !== undefined) {
    if (
      typeof inputVrm !== "string" ||
      !inputVrm.toLowerCase().endsWith(".vrm") ||
      body ||
      template !== undefined ||
      options.base ||
      options.source
    )
      throw Error("Supply one VRM file without a starter or another source.");
    options.base = "import";
    const source = await readFile(path.resolve(root, inputVrm));
    readAvatar(source);
    options.source = source.toString("base64");
  }
  if (
    lib.importOnly &&
    (options.base !== "import" ||
      template !== undefined ||
      body ||
      options.iris ||
      options.brow ||
      options.hair ||
      options.tone)
  )
    throw Error(
      "The local asset library is unavailable. Supply an inputVrm path to edit a VRM 1.0 file.",
    );
  if (body && !["Female", "Male"].includes(body))
    throw Error("Choose Female or Male.");
  const starter = body === "Male" ? "Rimor" : "Yvette-Proto";
  const useSculptStarter =
    template === undefined &&
    ["PS2", "Sculpt"].includes(options.build ?? "Sculpt") &&
    !options.base &&
    !options.wear &&
    !options.outfit;
  const recipe =
    template !== undefined
      ? fromTemplate(template)
      : useSculptStarter
        ? sculptStarter(starter)
        : project(options.base ?? starter, !options.base);
  if (body && cast.find((m) => m.id === recipe.base)?.body !== body)
    throw Error("Base does not match the requested body.");
  for (const key of Object.keys(options))
    if (
      !Object.hasOwn(recipe, key) &&
      key !== "shading" &&
      key !== "sculpt" &&
      key !== "softTissue" &&
      key !== "fashion" &&
      key !== "decals" &&
      key !== "hairTips" &&
      key !== "generation" &&
      !Object.hasOwn(traits, key) &&
      key !== "earColors" &&
      key !== "wingColors" &&
      key !== "hornColors" &&
      key !== "tailColors" &&
      key !== "beastColors" &&
      key !== "headwearColors" &&
      key !== "facewearColors" &&
      key !== "wingPose" &&
      key !== "toenails" &&
      key !== "nipples" &&
      !(key === "source" && recipe.base === "import")
    )
      throw Error("Unknown field: " + key);
  if (
    template === undefined &&
    options.base &&
    options.base !== "import" &&
    !options.outfit &&
    !options.wear
  )
    recipe.wear = project(options.base, true).wear;
  if (options.outfit && !options.wear) recipe.wear = {};
  if (template !== undefined) {
    if (options.base && options.base !== recipe.base)
      throw Error("Choose a template or a different base.");
    if (options.style && !options.locks) recipe.locks = {};
    if (options.wear || options.outfit) {
      recipe.tints = {};
      recipe.textures = {};
    }
    if (options.values)
      options.values = { ...recipe.values, ...options.values };
  }
  if (useSculptStarter && options.style && !options.locks) recipe.locks = {};
  Object.assign(recipe, options);
  Object.assign(recipe, normalizeHair(normalizeOutfit(recipe)));
  const load = loader();
  const wardrobe = () => fittedPieces(load);
  if (recipe.fashion !== undefined) {
    validateFashion(recipe, recipe.base === "import" ? null : await wardrobe());
    const worn = Object.values(recipe.wear ?? {});
    for (const id of Object.keys(recipe.fashion.edits))
      if (!worn.includes(id)) throw Error("fashion adjusts " + id + ", which is not in wear.");
  }
  if (options.wear && !options.tints && !options.textures) {
    const rows = await wardrobe();
    recipe.tints = Object.assign(
      {},
      ...Object.values(recipe.wear).map((id) =>
        defaultTints(rows.find((r) => r.id === id)),
      ),
    );
  }
  return writeCharacter(recipe, stem, lib, load);
}
export function loader() {
  const cache = new Map();
  return (file) => {
    if (!cache.has(file))
      cache.set(
        file,
        readFile(path.join(library, file)).then((b) => new Uint8Array(b)),
      );
    return cache.get(file);
  };
}
export const fittedPieces = async (load) =>
  wardrobeCatalog(JSON.parse(new TextDecoder().decode(await load("pieces/index.json"))));

// Build a finished recipe and save the project and VRM to a new folder.
export async function writeCharacter(recipe, stem, lib, load = loader()) {
  if (!/^[A-Za-z0-9_-]{1,60}$/.test(stem))
    throw Error("Output name must contain 1–60 letters, digits, underscores or hyphens.");
  const bytes = await compose(recipe, lib, load);
  const { doc } = readAvatar(bytes);
  const folder = path.join(root, "exports");
  await mkdir(folder, { recursive: true });
  const dest = await mkdtemp(path.join(folder, stem + "-"));
  const projectPath = path.join(dest, stem + ".avatar.json"),
    vrm = path.join(dest, stem + ".vrm");
  try {
    await writeFile(projectPath, JSON.stringify(recipe, null, 2) + "\n", {
      flag: "wx",
    });
    await writeFile(vrm, bytes, { flag: "wx" });
    const saved = JSON.parse(await readFile(projectPath, "utf8"));
    const result = readAvatar(await readFile(vrm));
    if (
      saved.name.trim() !== result.doc.extensions.VRMC_vrm.meta.name ||
      !result.doc.extensions.VRMC_vrm.humanoid?.humanBones?.head
    )
      throw Error("Character verification failed.");
    return {
      project: projectPath,
      vrm,
      bytes: bytes.length,
      mtoon: doc.materials.filter((m) => m.extensions?.VRMC_materials_mtoon)
        .length,
    };
  } catch (err) {
    await rm(dest, { recursive: true, force: true });
    throw err;
  }
}
if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    const [file, stem] = process.argv.slice(2);
    if (!file)
      throw Error(
        "Usage: node tools/create.mjs --list | recipe.json [output-name]",
      );
    const result =
      file === "--list"
        ? await availableOptions()
        : await createCharacter(
            JSON.parse((await readFile(file, "utf8")).replace(/^\uFEFF/, "")),
            stem,
          );
    console.log(JSON.stringify(result, null, 2));
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
