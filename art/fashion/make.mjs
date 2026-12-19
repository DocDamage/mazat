// Builds scripted garments and does every step after: fit-slider ranges,
// the release registry, sample characters, preview sheets, thumbnails, the
// library lock and the fashion tests.
//
//   node art/fashion/make.mjs [<id> ...] [--no-render] [--no-test] [--quick] [--out <folder>]
//
// --quick only builds and measures, for the live workshop in dev.mjs.
//
// With no ids it rebuilds every garment in art/fashion/garments/. Preview
// sheets go to exports/garment-previews/<id>/ (female and male at rest, and
// the female walking). Blender runs in parallel and needs the VRM add-on.
import { spawn } from "node:child_process";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { availableParallelism } from "node:os";
import { existsSync } from "node:fs";
import { delimiter, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { load, root } from "./body.mjs";

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const outAt = args.indexOf("--out");
const out = resolve(fileURLToPath(root), outAt >= 0 ? args[outAt + 1] : "exports/garment-previews");
const here = fileURLToPath(new URL(".", import.meta.url));
const all = (await readdir(new URL("garments/", import.meta.url)))
  .filter((f) => f.endsWith(".mjs"))
  .map((f) => f.slice(0, -4));
const ids = args.filter((a, k) => !a.startsWith("--") && args[k - 1] !== "--out");
for (const id of ids) if (!all.includes(id)) throw Error(`No garment ${id}. Known: ${all.join(", ")}`);
const chosen = ids.length ? ids : all;
const cwd = fileURLToPath(root);

const started = Date.now();
const times = [];
async function step(name, run) {
  const t0 = Date.now();
  console.log(`\n== ${name}`);
  await run();
  times.push(`${name}: ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
function run(cmd, argv, { quiet = false } = {}) {
  return new Promise((done, fail) => {
    const child = spawn(cmd, argv, { cwd, stdio: quiet ? ["ignore", "pipe", "pipe"] : "inherit", shell: false });
    let log = "";
    if (quiet) {
      child.stdout.on("data", (d) => (log += d));
      child.stderr.on("data", (d) => (log += d));
    }
    child.on("error", fail);
    child.on("exit", (code) =>
      code === 0 ? done(log) : fail(Error(`${cmd} ${argv.join(" ")} failed (${code})\n${log.slice(-3000)}`)),
    );
  });
}
async function pool(tasks, size) {
  const queue = [...tasks];
  await Promise.all(Array.from({ length: Math.min(size, queue.length) }, async () => {
    while (queue.length) await queue.shift()();
  }));
}
// Blender from BLENDER, or the first blender on PATH. On Windows that can be a
// .cmd shim, which only cmd.exe can start.
function findBlender() {
  if (process.env.BLENDER) return [process.env.BLENDER];
  const exts = process.platform === "win32" ? [".exe", ".cmd", ".bat"] : [""];
  for (const dir of (process.env.PATH ?? "").split(delimiter))
    for (const ext of exts) {
      const file = join(dir, "blender" + ext);
      if (existsSync(file)) return /\.(cmd|bat)$/.test(ext) ? ["cmd.exe", "/c", file] : [file];
    }
  throw Error("Blender not found. Put it on PATH or set BLENDER, or pass --no-render.");
}
const blender = (script, ...rest) => {
  const [cmd, ...pre] = findBlender();
  return run(cmd, [...pre, "-b", "--factory-startup", "--python-exit-code", "1", "--python", resolve(here, script), "--", ...rest], { quiet: true });
};

await step("Build " + chosen.join(", "), () =>
  run("node", [resolve(here, "build_garments.mjs"), ...(ids.length ? ["--only", chosen.join(",")] : [])]),
);

// Loaded after the build, which adds names and default tints to src/wardrobe.*.
const { sculptStarter } = await import("../../src/catalog.js");
const { compose } = await import("../../src/compose.js");
const { selectPiece, clothes } = await import("../../src/pieces.js");
const { wardrobeCatalog } = await import("../../src/wardrobe.js");
const json = async (n) => JSON.parse(new TextDecoder().decode(await load(n)));
const catalog = wardrobeCatalog(await json("pieces/index.json"));
const rows = chosen.map((id) => catalog.find((r) => r.id === id));

await step("Measure fit-slider ranges", async () => {
  const { measureCuts } = await import("../../tools/fashion/measure.mjs");
  const measured = await measureCuts(chosen);
  const file = new URL("src/fashion/cuts.json", root);
  const cuts = JSON.parse(await readFile(file, "utf8"));
  for (const id of chosen) delete cuts[id];
  Object.assign(cuts, measured);
  const text =
    "{\n" +
    Object.keys(cuts).sort().map((k) => "  " + JSON.stringify(k) + ": " + JSON.stringify(cuts[k])).join(",\n") +
    "\n}\n";
  // An unchanged file is left alone, so a live editor does not reload.
  if (text !== (await readFile(file, "utf8")).replaceAll("\r\n", "\n")) await writeFile(file, text);
  for (const id of chosen) console.log(id, measured[id] ? Object.keys(measured[id]).join(", ") : "no sliders");
});

// --quick is for art/fashion/dev.mjs: the garment and its sliders only.
if (flag("--quick")) {
  console.log(times.join("\n"));
  process.exit(0);
}

await step("Record new items for releases", () => run("node", ["tools/record-compatibility.mjs"]));

if (!flag("--no-render")) {
  const jobs = [],
    sheets = [];
  await step("Compose sample characters", async () => {
    const lib = await json("index.json");
    // Plain companions so each garment is seen in an outfit.
    const others = { Tops: { Bottoms: "Bottoms-001" }, Bottoms: { Tops: "Tops-001" }, Outerwear: { Tops: "Tops-001", Bottoms: "Bottoms-001" } };
    for (const row of rows) {
      const names = JSON.parse(await readFile(new URL("src/wardrobe.json", root), "utf8"))[row.id];
      const folder = resolve(out, row.id);
      await mkdir(folder, { recursive: true });
      for (const [starter, body] of [["Yvette-Proto", "female"], ["Rimor", "male"]]) {
        const p = sculptStarter(starter);
        for (const slot of Object.keys(p.wear)) selectPiece(p, slot, null, catalog);
        for (const [slot, id] of Object.entries({ ...(others[row.slot] ?? {}), [row.slot]: row.id }))
          selectPiece(p, slot, id, catalog);
        const vrm = resolve(folder, body + ".vrm");
        await writeFile(vrm, await compose(p, lib, load));
        if (body === "female") jobs.push({ id: row.id, vrm, prefix: (clothes[row.slot] ?? row.slot) + " · " + names[0] });
        sheets.push([vrm, resolve(folder, body + ".png"), "rest"]);
        if (body === "female") sheets.push([vrm, resolve(folder, body + "-stride.png"), "stride"]);
      }
    }
  });
  await step("Render thumbnails and preview sheets", async () => {
    const jobsFile = resolve(out, "thumbnails.json");
    await writeFile(jobsFile, JSON.stringify(jobs));
    const size = Math.max(1, Math.min(6, availableParallelism() - 2));
    await pool(
      [
        () => blender("render_thumbnails.py", jobsFile),
        ...sheets.map(([vrm, png, pose]) => () => blender("preview_garments.py", vrm, png, pose)),
      ],
      size,
    );
    for (const [, png] of sheets) console.log(png);
  });
}

await step("Update the library lock", () => run("node", ["tools/library-lock.mjs", "--update"]));
if (!flag("--no-test")) await step("Fashion tests", () => run("node", ["--test", "tools/test-fashion.mjs"]));

console.log("\n" + times.join("\n") + `\nTotal: ${((Date.now() - started) / 1000).toFixed(0)} s`);
