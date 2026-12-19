// Work on finished projects: seeded characters, variations, checked edits and
// exports. Everything it writes goes to a new folder under exports/.
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fittedPieces, index, loader, writeCharacter } from "./create.mjs";
import { readAvatar } from "../src/avatar.js";
import { validate } from "../src/catalog.js";
import { normalizeHair } from "../src/hair.js";
import { normalizeOutfit } from "../src/wardrobe.js";
import { glbLosses, glbProfile } from "../src/exporting/profiles.js";
import { applyRecipePatch, recipeDiff, recipePolicies } from "../src/generation/recipe-patch.js";
import { randomCharacter, varyCharacter } from "../src/generation/variant.js";
import { modelMetrics } from "../src/optimization/metrics.js";

const root = fileURLToPath(new URL("../", import.meta.url));
export const maxBatch = 20;

async function setup() {
  const lib = await index();
  if (lib.importOnly) throw Error("The character library is unavailable.");
  const load = loader();
  lib.pieces = await fittedPieces(load);
  return { lib, load };
}
async function readProject(file, lib) {
  const p = JSON.parse((await readFile(path.resolve(root, file), "utf8")).replace(/^\uFEFF/, ""));
  return validate(normalizeHair(normalizeOutfit(p)), lib);
}

// Seeds run from seed upward. With a project, each one is a variation of it.
export async function generate({ seed, count = 1, project, locked, strength, body, build, stem = "character" }) {
  if (!Number.isInteger(count) || count < 1 || count > maxBatch)
    throw Error("Make 1 to " + maxBatch + " characters at a time.");
  const { lib, load } = await setup();
  const source = project && (await readProject(project, lib));
  // Check every recipe before writing any file.
  const recipes = Array.from({ length: count }, (_, i) =>
    validate(
      source
        ? varyCharacter(source, seed + i, lib, { locked, strength })
        : randomCharacter(seed + i, lib, { body, build }),
      lib,
    ),
  );
  const made = [];
  for (const recipe of recipes) {
    const { seed: own } = recipe.generation;
    made.push({ seed: own, ...(await writeCharacter(recipe, stem + "-" + own, lib, load)) });
  }
  return made;
}

// Preview an edit list without writing, or apply it to a new project and VRM.
export async function patch({ project, operations, preview = false, stem = "edited" }) {
  const { lib, load } = await setup();
  const before = await readProject(project, lib);
  const after = applyRecipePatch(before, operations, recipePolicies(before, lib), (p) =>
    validate(p, lib),
  );
  const changes = recipeDiff(before, after);
  return preview ? { changes } : { changes, ...(await writeCharacter(after, stem, lib, load)) };
}
export async function measure(file) {
  return modelMetrics(readAvatar(await readFile(path.resolve(root, file))));
}
export async function toGlb(file) {
  const source = path.resolve(root, file);
  if (!source.toLowerCase().endsWith(".vrm")) throw Error("Choose a .vrm file.");
  const glb = source.slice(0, -4) + ".glb";
  // Refuse to replace a file that is already there.
  await writeFile(glb, glbProfile(await readFile(source)), { flag: "wx" });
  return { glb, notIncluded: glbLosses };
}

const usage = `Usage:
  node tools/batch.mjs random --seed 7 [--count 5] [--body Female|Male] [--build Sculpt|PS2|Chibi] [--name guard]
  node tools/batch.mjs vary project.avatar.json --seed 7 [--count 5] [--lock Face,Hair] [--strength 0.5] [--name guard]
  node tools/batch.mjs patch project.avatar.json edits.json [--preview] [--name edited]
  node tools/batch.mjs measure model.vrm
  node tools/batch.mjs glb model.vrm`;
async function run([command, ...rest]) {
  const files = [],
    flags = {};
  while (rest.length) {
    const arg = rest.shift();
    if (arg === "--preview") flags.preview = true;
    else if (/^--(seed|count|body|build|name|lock|strength)$/.test(arg) && rest.length)
      flags[arg.slice(2)] = rest.shift();
    else if (arg.startsWith("--")) throw Error("Unknown option: " + arg + "\n" + usage);
    else files.push(arg);
  }
  const common = {
    seed: Number(flags.seed ?? NaN),
    count: Number(flags.count ?? 1),
    ...(flags.name ? { stem: flags.name } : {}),
  };
  if (command === "random" && !files.length)
    return generate({ ...common, body: flags.body, build: flags.build });
  if (command === "vary" && files.length === 1)
    return generate({
      ...common,
      project: files[0],
      locked: flags.lock?.split(","),
      strength: flags.strength === undefined ? undefined : Number(flags.strength),
    });
  if (command === "patch" && files.length === 2)
    return patch({
      project: files[0],
      operations: JSON.parse((await readFile(files[1], "utf8")).replace(/^\uFEFF/, "")),
      preview: flags.preview,
      ...(flags.name ? { stem: flags.name } : {}),
    });
  if (command === "measure" && files.length === 1) return measure(files[0]);
  if (command === "glb" && files.length === 1) return toGlb(files[0]);
  throw Error(usage);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  try {
    console.log(JSON.stringify(await run(process.argv.slice(2)), null, 2));
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
