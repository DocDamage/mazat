// Keep old IDs even after removing the associated files. A retired ID must
// still open through the normal project migration code.
import { readFileSync, writeFileSync } from "node:fs";
import { wardrobeCatalog } from "../src/wardrobe.js";
import { bald } from "../src/hair.js";
import { traits } from "../src/traits.js";
import { presets } from "../src/shading.js";

const file = new URL("./compatibility.json", import.meta.url);
const recorded = JSON.parse(readFileSync(file, "utf8"));
const rows = wardrobeCatalog(JSON.parse(readFileSync("public/library/pieces/index.json")));
rows.push({ slot: "AllHair", id: bald });
for (const { slot, id, parts } of rows) {
  const slots = parts ? recorded.wear : recorded.locks;
  const ids = slots[slot] ??= [];
  if (!ids.includes(id)) ids.push(id);
}
recorded.hats = [...new Set([...(recorded.hats ?? []), ...Object.keys(traits.hat)])].sort();
for (const id of Object.keys(presets))
  if (!recorded.shaders.includes(id)) recorded.shaders.push(id);
for (const ids of [...Object.values(recorded.wear), ...Object.values(recorded.locks), recorded.shaders])
  ids.sort();
writeFileSync(file, JSON.stringify(recorded, null, 2) + "\n");
