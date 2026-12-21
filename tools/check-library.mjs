import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { checkStructures } from "./kinds/check-structures.mjs";
import { resolve, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { cast, brows, irises } from "../src/catalog.js";
import { templates, fromTemplate } from "../src/templates.js";
import { builds, physiques } from "../src/physiques.js";
import { traitImage, traits } from "../src/traits.js";
import { wardrobeCatalog } from "../src/wardrobe.js";
import { markRegions } from "../src/materials/marks.js";

// Check exact case even on Windows. The target may be a Linux static server.
export function checkLibrary(directory) {
  const root = resolve(directory),
    inventory = new Set(),
    errors = [];
  function walk(dir) {
    for (const d of readdirSync(dir, { withFileTypes: true })) {
      const path = resolve(dir, d.name),
        key = relative(root, path).split(sep).join("/");
      if (
        d.isSymbolicLink() ||
        d.name.startsWith(".") ||
        /\.(avatar|structure|creature-project)\.json$|\.vrm$|\.zip$|^recent(s|[-_ ]characters)?(\.json)?$/i.test(
          d.name,
        )
      )
        throw Error("Unexpected personal or linked file in library: " + key);
      if (d.isDirectory()) walk(path);
      else if (d.isFile()) inventory.add(key);
    }
  }
  if (!existsSync(resolve(root, "index.json")))
    throw Error(
      "Shared editor requires public/library/index.json. Use a complete checkout of the team repository.",
    );
  walk(root);
  checkStructures(root);
  function requireFile(key, bytes) {
    if (!inventory.has(key)) errors.push("Missing " + key);
    else if (bytes != null && statSync(resolve(root, key)).size !== bytes)
      errors.push("Wrong size " + key);
  }
  function json(file) {
    requireFile(file);
    return JSON.parse(readFileSync(resolve(root, file), "utf8"));
  }
  const lib = json("index.json");
  const pieces = wardrobeCatalog(json("pieces/index.json"));
  const ids = new Set(pieces.map((p) => p.id));
  for (const r of pieces) {
    const files = [
      r.zone?.file,
      r.shape?.file,
      r.groom?.file,
      r.groom?.wrap,
      r.cap,
      ...(r.mask ?? []),
      ...(r.layers ?? []),
    ];
    for (const p of r.parts ?? [])
      files.push(p.map, p.Astrid.file, p.Rimor.file);
    for (const file of files.filter(Boolean)) requireFile("pieces/" + file);
    if (!r.hidden) requireFile("pieces/" + r.id + ".webp");
  }
  for (const { face, body } of lib.skins) {
    requireFile(face);
    requireFile(body);
  }
  for (const { file } of lib.hair) requireFile(file);
  for (const path of Object.values(lib.solar)) requireFile(path);
  for (const r of [...lib.items, ...json("stock/index.json")]) {
    requireFile(r.file);
    if (r.thumbnail) requireFile(r.thumbnail);
    for (const f of r.images ?? []) requireFile(f);
  }
  for (const { id } of json("motion/index.json"))
    requireFile("motion/" + id + ".bin");
  const wings = json("wings/index.json");
  for (const s of wings.styles) {
    const frames = Object.values(s.modes)
      .filter((m) => m.frames)
      .reduce((n, m) => n + m.frames, 0);
    requireFile(
      "wings/" + s.mesh.file,
      s.mesh.n * (s.lab ? 21 : 56) + s.mesh.count * 2,
    );
    requireFile("wings/" + s.texture);
    requireFile("wings/" + s.modes.file, frames * wings.animated.length * 16);
  }
  const marks = json("marks/index.json");
  const markSets = new Set(marks.sets.map((s) => s.id));
  const markIds = new Set();
  for (const m of marks.marks) {
    if (markIds.has(m.id)) errors.push("Duplicate mark " + m.id);
    markIds.add(m.id);
    if (!markSets.has(m.set)) errors.push(m.id + " references missing set " + m.set);
    if (!markRegions[m.region]) errors.push(m.id + " has unknown body area " + m.region);
    if (m.file !== "marks/" + m.id + ".png") errors.push(m.id + " has an unexpected file");
    requireFile(m.file);
  }
  for (const id of brows) requireFile("features/brow-" + id + ".png");
  for (const id of irises) requireFile("features/iris-" + id + ".png");
  if (lib.traitPreviews)
    for (const [k, options] of Object.entries(traits))
      for (const v of Object.keys(options))
        requireFile(traitImage(k, v));
  for (const { id } of cast) requireFile("pieces/" + id + ".webp");
  for (const id of [
    ...cast.map((m) => m.id),
    "starter-male",
    "starter-female",
    ...templates.map((t) => t.id),
  ]) {
    const file = lib.rigs?.[id] ?? lib.bases?.[id]?.file;
    if (!file) {
      errors.push("Missing rig " + id);
      continue;
    }
    const d = json(file);
    for (const part of d.parts) requireFile(part.file, part.size);
    if (d.faceMaps) requireFile(d.faceMaps.file, d.faceMaps.ranges.at(-1)[1]);
  }
  for (const { id } of templates) {
    const recipe = fromTemplate(id);
    for (const slot of [
      ...Object.values(recipe.locks),
      ...Object.values(recipe.wear),
    ])
      if (!ids.has(slot)) errors.push(id + " references missing " + slot);
    for (const suffix of [".webp", "-full.webp", "-icon.png"])
      requireFile("templates/" + id + suffix);
  }
  for (const b of builds)
    for (const view of ["portrait", "Rimor-full", "Yvette-Proto-full"])
      requireFile("models/" + b.toLowerCase() + "-" + view + ".webp");
  for (const [body, options] of Object.entries(physiques))
    for (const v of Object.keys(options))
      requireFile("models/sculpt-" + body + "-" + v + ".webp");
  requireFile("pieces/InnerTop-003-male.webp");
  requireFile("pieces/ribbed-tank.png");
  if (errors.length)
    throw Error(
      errors.length + " library errors\n" + errors.slice(0, 25).join("\n"),
    );
  console.log(
    "Verified",
    inventory.size,
    "library files,",
    templates.length,
    "templates and",
    pieces.length,
    "catalog entries",
  );
  return inventory;
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  checkLibrary(process.argv[2] || "public/library");
