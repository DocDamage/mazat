// Compose Mika with each wing style for the trait thumbnails.
//   node art/wings/compose_previews.mjs <output folder>
// Then render them with art/wings/render_thumbnails.py.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { compose } from "../../src/compose.js";
import { fromTemplate } from "../../src/templates.js";
import { traits } from "../../src/traits.js";

const out = resolve(process.argv[2] ?? "exports/wing-previews");
mkdirSync(out, { recursive: true });
const lib = JSON.parse(readFileSync("public/library/index.json", "utf8"));
const load = async (file) => new Uint8Array(readFileSync("public/library/" + file));
for (const wings of Object.keys(traits.wings)) {
  const bytes = await compose({ ...fromTemplate("mika"), wings }, lib, load);
  writeFileSync(resolve(out, "wings-" + wings + ".vrm"), bytes);
  console.log("COMPOSED", wings);
}
