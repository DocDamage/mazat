// The editor's side of the local workshop (tools/workshop/server.mjs). Only a
// Vite dev server loads it. It keeps the open character across hot reloads,
// redresses the character when garments are rebuilt, answers the agents'
// workshop tools and shows the chat panel.
import "./chat.css";
import { panel } from "./panel.js";

const KEPT = "mazat-workshop-character";

export function connect(hot, editor) {
  // An edited source file reloads the page. Reopen the same character after.
  hot.on("vite:beforeFullReload", () => {
    const recipe = editor.recipe();
    if (!recipe) return;
    sessionStorage.setItem(KEPT, JSON.stringify({ recipe, session: editor.session(), unsaved: editor.unsaved() }));
    // Nothing is lost, so do not ask about unsaved changes.
    window.onbeforeunload = null;
  });
  editor.ready.then(() => {
    const kept = sessionStorage.getItem(KEPT);
    sessionStorage.removeItem(KEPT);
    if (!kept) return;
    try {
      const { recipe, session, unsaved } = JSON.parse(kept);
      editor.open(recipe, session, unsaved);
    } catch (e) {
      editor.notify("Could not reopen the character: " + e.message);
    }
  });

  hot.on("garments:built", async ({ ids, seconds }) => {
    await editor.reload();
    editor.notify(`Rebuilt ${ids.join(", ")} in ${seconds} s`);
  });
  hot.on("garments:failed", ({ ids }) =>
    editor.notify(`Could not build ${ids.join(", ")}. The workshop terminal has the error.`),
  );

  const handlers = {
    recipe: () => editor.recipe(),
    async set({ recipe }) {
      editor.set(recipe);
      await settled(editor);
      return "The character was rebuilt.";
    },
    async snapshot() {
      await settled(editor);
      return shrink(editor.snapshot());
    },
    async reload() {
      await editor.reload();
      await settled(editor);
      return "The library was reloaded.";
    },
  };
  hot.on("workshop:call", async ({ id, name, data }) => {
    try {
      if (!handlers[name]) throw Error("Unknown workshop call " + name);
      hot.send("workshop:reply", { id, result: await handlers[name](data) });
    } catch (e) {
      hot.send("workshop:reply", { id, error: e.message });
    }
  });

  panel(hot);
}

// Waits for the character to finish building.
async function settled(editor, limit = 90_000) {
  const end = Date.now() + limit;
  await new Promise((r) => setTimeout(r, 50));
  while (!editor.idle() && Date.now() < end) await new Promise((r) => setTimeout(r, 150));
}
// Viewport PNGs at most 1024 px wide, as base64.
async function shrink(url) {
  if (!url) throw Error("Open a character first.");
  const image = new Image();
  image.src = url;
  await image.decode();
  const scale = Math.min(1, 1024 / image.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/png").split(",")[1];
}
