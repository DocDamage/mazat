import { sculptSource } from "./sculpt.js";
import { compose, forget } from "./compose.js";
const cache = new Map();
// Set by the local workshop after it rebuilds library files in place.
let stamp = "";
function load(file) {
  if (!cache.has(file) && cache.size >= 56)
    cache.delete(cache.keys().next().value);
  if (!cache.has(file))
    cache.set(
      file,
      fetch("../library/" + file + stamp)
        .then(async (r) => {
          if (!r.ok) throw Error("Missing local asset: " + file);
          return new Uint8Array(await r.arrayBuffer());
        })
        .catch((e) => {
          cache.delete(file);
          throw e;
        }),
    );
  return cache.get(file);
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
