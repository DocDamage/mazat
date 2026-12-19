// Autosaved drafts keep embedded models and textures apart from the recipe,
// stored once by content, so each save writes only the small part.
const large = 65536;
const marker = "$asset";

async function digest(text) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}

// Remembers the strings of the last project, so dragging a slider does not
// hash the same model again.
export function assetStore(hash = digest) {
  let known = new Map();
  return {
    async detach(recipe) {
      const used = new Map(),
        assets = new Map();
      async function visit(value) {
        if (typeof value === "string") {
          if (value.length < large) return value;
          const id = used.get(value) ?? known.get(value) ?? (await hash(value));
          used.set(value, id);
          assets.set(id, value);
          return { [marker]: id };
        }
        if (!value || typeof value !== "object") return value;
        if (Array.isArray(value)) return Promise.all(value.map(visit));
        const copy = {};
        for (const key of Object.keys(value)) copy[key] = await visit(value[key]);
        return copy;
      }
      const draft = await visit(recipe);
      known = used;
      return { draft, assets };
    },
  };
}
export function assetIds(draft, ids = new Set()) {
  if (draft && typeof draft === "object") {
    if (typeof draft[marker] === "string") ids.add(draft[marker]);
    else for (const key of Object.keys(draft)) assetIds(draft[key], ids);
  }
  return ids;
}
export function attach(draft, assets) {
  if (!draft || typeof draft !== "object") return draft;
  if (Array.isArray(draft)) return draft.map((v) => attach(v, assets));
  if (typeof draft[marker] === "string") {
    const value = assets.get(draft[marker]);
    if (typeof value !== "string") throw Error("This draft is missing part of its model.");
    return value;
  }
  return Object.fromEntries(Object.keys(draft).map((k) => [k, attach(draft[k], assets)]));
}
