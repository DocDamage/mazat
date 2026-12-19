import { assetIds, assetStore, attach } from "./state/assets.js";

// Version 1 had only characters. Upgrading adds stores and leaves those alone.
const database = new Promise((resolve, reject) => {
  const request = indexedDB.open("AnimeAvatarStudio", 2);
  request.onupgradeneeded = ({ oldVersion }) => {
    const db = request.result;
    if (oldVersion < 1) db.createObjectStore("characters", { keyPath: "id" });
    if (oldVersion < 2) {
      db.createObjectStore("drafts", { keyPath: "id" });
      db.createObjectStore("assets");
    }
  };
  request.onsuccess = () => {
    // Let a newer Mazat in another tab upgrade.
    request.result.onversionchange = () => request.result.close();
    resolve(request.result);
  };
  request.onerror = () => reject(request.error);
  request.onblocked = () =>
    reject(Error("Close other Mazat tabs and reload to use browser storage."));
});
database.catch(() => {});
async function transact(mode, stores, action) {
  const db = await database;
  return new Promise((resolve, reject) => {
    const t = db.transaction(stores, mode);
    const req = action(...[stores].flat().map((s) => t.objectStore(s)));
    t.oncomplete = () => resolve(req?.result);
    t.onabort = () => reject(t.error);
  });
}
export async function recent() {
  const rows = await transact("readonly", "characters", (s) => s.getAll());
  return rows.sort((a, b) => b.time - a.time);
}
export function forget(id) {
  return transact("readwrite", "characters", (s) => s.delete(id));
}
export function remember(id, recipe, portrait) {
  return transact("readwrite", "characters", (s) =>
    s.put({ id, recipe, portrait, time: Date.now() }),
  );
}

const store = assetStore();
// Drop assets no remaining draft refers to, in the transaction that changed them.
function sweep(drafts, assets) {
  const rows = drafts.getAll();
  rows.onsuccess = () => {
    const used = assetIds(rows.result.map((r) => r.recipe));
    const keys = assets.getAllKeys();
    keys.onsuccess = () => {
      for (const key of keys.result) if (!used.has(key)) assets.delete(key);
    };
  };
}
// current() is checked again after hashing, so a draft that was saved or
// discarded in the meantime does not come back.
export async function saveDraft(id, recipe, current = () => true) {
  const { draft, assets: parts } = await store.detach(recipe);
  await database;
  if (!current()) return;
  return transact("readwrite", ["drafts", "assets"], (drafts, assets) => {
    for (const [key, value] of parts) {
      const found = assets.count(key);
      found.onsuccess = () => {
        if (!found.result) assets.put(value, key);
      };
    }
    const req = drafts.put({ id, recipe: draft, time: Date.now() });
    req.onsuccess = () => sweep(drafts, assets);
  });
}
export function dropDraft(id) {
  return transact("readwrite", ["drafts", "assets"], (drafts, assets) => {
    drafts.delete(id).onsuccess = () => sweep(drafts, assets);
  });
}
const lockName = (id) => "mazat-draft-" + id;
// Marks a character as open in this tab until the returned function is called.
export function holdDraft(id) {
  let release = () => {};
  const held = new Promise((resolve) => (release = resolve));
  globalThis.navigator?.locks?.request(lockName(id), () => held);
  return release;
}
// Unsaved work from closed tabs, newest first. Recipes load on request.
export async function drafts() {
  const rows = await transact("readonly", "drafts", (s) => s.getAll());
  const open = new Set(
    (await navigator.locks?.query())?.held?.map((l) => l.name) ?? [],
  );
  return rows
    .filter((r) => !open.has(lockName(r.id)))
    .sort((a, b) => b.time - a.time)
    .map(({ id, recipe, time }) => ({
      id,
      time,
      name: recipe.name,
      async load() {
        const parts = new Map();
        await transact("readonly", "assets", (s) => {
          for (const key of assetIds(recipe)) {
            const req = s.get(key);
            req.onsuccess = () => parts.set(key, req.result);
          }
        });
        return attach(recipe, parts);
      },
    }));
}

export function download(data, name) {
  const url = URL.createObjectURL(
    new Blob([data], { type: "application/octet-stream" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name.replace(/[<>:"/\\|?*]/g, "-");
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export function encoded(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
