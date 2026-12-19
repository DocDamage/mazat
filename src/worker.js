import { sculptSource } from "./sculpt.js";
import { compose, forget } from "./compose.js";
import { ByteCache } from "./state/byte-cache.js";
// Phones and small laptops report up to 4 GB.
const budget = (navigator.deviceMemory ?? 8) > 4 ? 256 : 96;
// Set by the local workshop after it rebuilds library files in place.
let stamp = "";
const cache = new ByteCache(budget * 2 ** 20, async (file) => {
  const r = await fetch("../library/" + file + stamp);
  if (!r.ok) throw Error("Missing local asset: " + file);
  return new Uint8Array(await r.arrayBuffer());
});
// The editor ignores results for anything but its latest change, so stop an
// outdated build at its next file.
async function load(file) {
  if (next) throw Error("Outdated build");
  const data = await cache.get(file);
  if (next) throw Error("Outdated build");
  return data;
}
async function build({ ticket, recipe }) {
  try {
    const lib =
      recipe.base === "import" && !recipe.tone && !recipe.hair
        ? { skins: [], hair: [] }
        : JSON.parse(new TextDecoder().decode(await load("index.json")));
    let source;
    const bytes = await compose(recipe, lib, load, (model) => {
      source = sculptSource(model);
    });
    self.postMessage({ ticket, bytes, source }, [bytes.buffer]);
  } catch (e) {
    self.postMessage({ ticket, error: e.message });
  }
}
// Keep at most one outstanding rebuild while a slider is dragged.
let active = false,
  next;
self.onmessage = async ({ data }) => {
  if (data.flush) {
    cache.clear();
    forget();
    stamp = "?v=" + data.flush;
    return;
  }
  next = data;
  if (active) return;
  active = true;
  try {
    while (next) {
      const pending = next;
      next = null;
      await build(pending);
    }
  } finally {
    active = false;
  }
};
