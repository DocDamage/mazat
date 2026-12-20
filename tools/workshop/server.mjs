// Mazat workshop, for local work only. It serves the editor live from src/ and
// public/ (no site:prepare), rebuilds a garment whenever its file is saved, and
// connects the editor's chat panel to the Claude Code or Codex app signed in on
// this machine. Agents edit this repository; Vite hot-reloads what they change.
//
//   npm run workshop          (node tools/workshop/server.mjs [--port 46151])
//
// None of this is in the site build: the editor loads the panel only from a
// Vite dev server.
import { spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { createReadStream, existsSync, readdirSync, statSync, watch } from "node:fs";
import { extname, isAbsolute, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import { findAgents, run, stop } from "./agents.mjs";

const args = process.argv.slice(2);
const portAt = args.indexOf("--port");
const port = portAt >= 0 ? Number(args[portAt + 1]) : 46151;
const cwd = fileURLToPath(new URL("../../", import.meta.url));
const fashion = resolve(cwd, "art/fashion");
const garments = resolve(fashion, "garments");
// Agents reach the workshop tools through this unguessable path.
const token = randomBytes(16).toString("hex");
const mcpUrl = `http://127.0.0.1:${port}/__workshop/mcp/${token}`;
const agents = findAgents();

let vite;
const send = (event, data) => vite.ws.send({ type: "custom", event, data });

// ---------------------------------------------------------------- chat -----
const chat = { agent: Object.keys(agents)[0] ?? null, sessions: {}, log: [], child: null };
const approvals = new Map();
function emit(event) {
  chat.log.push(event);
  if (chat.log.length > 400) chat.log.shift();
  // Keep the last few screenshots in the history a reload replays.
  const images = chat.log.filter((e) => e.kind === "image" && e.data);
  for (const old of images.slice(0, -6)) old.data = null;
  send("workshop:event", event);
}

// ------------------------------------------------------------- changes -----
function git(...argv) {
  return new Promise((done) => {
    const child = spawn("git", argv, { cwd, windowsHide: true });
    let out = "";
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (d) => (out += d));
    child.on("error", () => done(""));
    child.on("close", () => done(out));
  });
}
// Every uncommitted change in this checkout, with line counts.
async function changes() {
  const counts = new Map();
  for (const line of (await git("diff", "--numstat", "HEAD")).split("\n")) {
    const [add, del, path] = line.split("\t");
    if (path) counts.set(path, { add: Number(add) || 0, del: Number(del) || 0 });
  }
  const files = [];
  for (const line of (await git("status", "--porcelain", "-uall")).split("\n")) {
    if (!line.trim()) continue;
    const state = line.slice(0, 2).trim();
    const path = line.slice(3).replace(/^.* -> /, "").replace(/^"|"$/g, "");
    if (path.startsWith("public/library/")) continue;
    files.push({ path, state: state === "??" ? "new" : state === "D" ? "deleted" : "changed", ...(counts.get(path) ?? {}) });
  }
  const library = (await git("status", "--porcelain", "-uall", "--", "public/library")).split("\n").filter((l) => l.trim()).length;
  return { files, library };
}
async function diff(path) {
  // Only files inside this checkout.
  if (isAbsolute(path) || /(^|[\\/])\.\.([\\/]|$)/.test(path)) return "";
  const tracked = await git("ls-files", "--", path);
  if (tracked.trim()) return git("diff", "HEAD", "--", path);
  const { readFile } = await import("node:fs/promises");
  try {
    const body = await readFile(resolve(cwd, path), "utf8");
    return body.split("\n").map((l) => "+" + l).join("\n");
  } catch {
    return "";
  }
}
const status = () => ({
  agents: Object.fromEntries(Object.entries(agents).map(([k, v]) => [k, v.label])),
  agent: chat.agent,
  busy: Boolean(chat.child),
});
async function say({ text, agent }) {
  text = String(text ?? "").trim();
  if (!text || chat.child) return;
  if (agent && agents[agent]) chat.agent = agent;
  const chosen = agents[chat.agent];
  if (!chosen) return emit({ kind: "error", text: "No Claude Code or Codex app was found. Set MAZAT_CLAUDE or MAZAT_CODEX to its binary." });
  emit({ kind: "user", text, agent: chosen.label });
  send("workshop:status", { ...status(), busy: true });
  chat.sessions[chat.agent] = await run(chat.agent, {
    bin: chosen.bin,
    text,
    session: chat.sessions[chat.agent],
    mcpUrl,
    cwd,
    emit,
    started: (child) => (chat.child = child),
  });
  chat.child = null;
  for (const [, answer] of approvals) answer(false);
  approvals.clear();
  send("workshop:status", status());
}

// ----------------------------------------------------- the open editor -----
const calls = new Map();
// Asks the open editor to do something, such as report or change the character.
function callPage(name, data = {}, timeout = 60_000) {
  return new Promise((done, fail) => {
    const id = randomUUID();
    const timer = setTimeout(() => {
      calls.delete(id);
      fail(Error("The Mazat editor did not answer. Is it open in a browser?"));
    }, timeout);
    calls.set(id, (reply) => {
      clearTimeout(timer);
      calls.delete(id);
      reply.error ? fail(Error(reply.error)) : done(reply.result);
    });
    send("workshop:call", { id, name, data });
  });
}
const text = (value) => ({ content: [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value, null, 1) }] });

function tools() {
  const mcp = new McpServer({ name: "workshop", version: "0.1.0" });
  mcp.registerTool(
    "approve",
    {
      description: "Asks the person in the workshop chat to allow or deny a tool call.",
      inputSchema: { tool_name: z.string(), input: z.any(), tool_use_id: z.string().optional() },
    },
    async ({ tool_name, input }) => {
      const id = randomUUID();
      const allowed = await new Promise((answer) => {
        approvals.set(id, answer);
        emit({ kind: "approval", id, tool: tool_name, detail: JSON.stringify(input ?? {}).slice(0, 600) });
      });
      approvals.delete(id);
      emit({ kind: "answered", id, allowed });
      return text(allowed ? { behavior: "allow", updatedInput: input } : { behavior: "deny", message: "The person declined this in the workshop chat." });
    },
  );
  mcp.registerTool(
    "get_character",
    { description: "Returns the recipe of the character open in the editor: build, body, face, hair, worn garments (wear), tints and sliders. Garment and option ids come from public/library/pieces/index.json and src/." },
    async () => text((await callPage("recipe")) ?? "No character is open."),
  );
  mcp.registerTool(
    "set_character",
    {
      description: "Replaces the open character's recipe and rebuilds it. Start from get_character and change only what you need. The editor validates it and the person can undo.",
      inputSchema: { recipe: z.record(z.string(), z.any()) },
    },
    async ({ recipe }) => text(await callPage("set", { recipe }, 120_000)),
  );
  mcp.registerTool(
    "screenshot",
    { description: "Returns a PNG of the editor's 3D viewport as the person sees it." },
    async () => {
      const data = await callPage("snapshot");
      emit({ kind: "image", data });
      return { content: [{ type: "image", data, mimeType: "image/png" }] };
    },
  );
  mcp.registerTool(
    "reload_library",
    { description: "Reloads public/library in the open editor and dresses the character again, after library files change outside the garment watcher." },
    async () => text(await callPage("reload")),
  );
  return mcp;
}
async function body(req) {
  let raw = "";
  for await (const chunk of req) raw += chunk;
  return raw ? JSON.parse(raw) : undefined;
}

// ------------------------------------------------------------ garments -----
let queued = new Set(),
  timer,
  building = false;
function rebuild() {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    if (building || !queued.size) return;
    building = true;
    const ids = [...queued].filter((id) => existsSync(resolve(garments, id + ".mjs")));
    queued = new Set();
    const t0 = Date.now();
    console.log("Building " + ids.join(", ") + " …");
    const code = await new Promise((done) =>
      spawn("node", [resolve(fashion, "make.mjs"), ...ids, "--quick"], { cwd, stdio: "inherit" }).on("exit", done),
    );
    const seconds = ((Date.now() - t0) / 1000).toFixed(1);
    console.log(code === 0 ? `Rebuilt in ${seconds} s.\n` : `Build failed after ${seconds} s.\n`);
    send(code === 0 ? "garments:built" : "garments:failed", { ids, seconds });
    building = false;
    if (queued.size) rebuild();
  }, 250);
}
// Windows also reports a file as changed when the build only reads it, so act
// on a new modification time alone.
const seen = new Map();
function modified(file) {
  try {
    const time = statSync(file).mtimeMs;
    if (seen.get(file) === time) return false;
    seen.set(file, time);
    return true;
  } catch {
    return false;
  }
}
for (const dir of [fashion, garments])
  for (const f of readdirSync(dir)) if (f.endsWith(".mjs")) modified(resolve(dir, f));
watch(fashion, { recursive: true }, (_, name) => {
  const rel = name?.replaceAll("\\", "/");
  if (!rel?.endsWith(".mjs") || rel === "make.mjs" || !modified(resolve(fashion, rel))) return;
  if (rel.startsWith("garments/")) queued.add(rel.slice(9, -4));
  else if (!rel.includes("/")) for (const f of readdirSync(garments)) if (f.endsWith(".mjs")) queued.add(f.slice(0, -4));
  else return;
  console.log(`${rel} changed`);
  rebuild();
});

// ---------------------------------------------------------------- vite -----
const library = resolve(cwd, "public/library");
const types = {
  ".json": "application/json",
  ".png": "image/png",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".bin": "application/octet-stream",
  ".vrm": "model/gltf-binary",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
};
vite = await createServer({
  configFile: false,
  root: cwd,
  publicDir: "public",
  assetsInclude: ["**/*.vrm"],
  server: {
    host: "127.0.0.1",
    port,
    strictPort: true,
    fs: { deny: [".env*", ".git/**", "exports/**"] },
    // The garment build writes thousands of library files and tells the editor itself.
    watch: { ignored: ["**/public/library/**", "**/exports/**", "**/art/**", "**/site/**"] },
  },
  plugins: [
    {
      name: "mazat-workshop",
      configureServer(server) {
        // Vite lists public files once and is not watching the library, so a
        // garment built after start-up would fall through to index.html.
        // Serve the library straight from disk, never cached.
        server.middlewares.use("/library/", (req, res, next) => {
          const name = decodeURIComponent(req.url.split("?")[0]);
          const file = resolve(library, "." + name);
          if (!file.startsWith(library + sep) || !existsSync(file) || !statSync(file).isFile()) return next();
          res.setHeader("Content-Type", types[extname(file).toLowerCase()] ?? "application/octet-stream");
          res.setHeader("Cache-Control", "no-store");
          createReadStream(file).pipe(res);
        });
        server.middlewares.use("/__workshop/mcp/" + token, async (req, res) => {
          const mcp = tools();
          const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
          res.on("close", () => {
            transport.close();
            mcp.close();
          });
          try {
            await mcp.connect(transport);
            await transport.handleRequest(req, res, req.method === "POST" ? await body(req) : undefined);
          } catch (e) {
            if (!res.headersSent) res.writeHead(500).end(String(e.message));
          }
        });
        server.ws.on("workshop:hello", () => send("workshop:history", { ...status(), log: chat.log }));
        server.ws.on("workshop:send", (data) => say(data));
        server.ws.on("workshop:stop", () => stop(chat.child));
        server.ws.on("workshop:new", () => {
          if (chat.child) return;
          chat.sessions = {};
          chat.log = [];
          send("workshop:history", { ...status(), log: [] });
        });
        server.ws.on("workshop:agent", ({ agent }) => {
          if (agents[agent] && !chat.child) chat.agent = agent;
          send("workshop:status", status());
        });
        server.ws.on("workshop:changes", async () => send("workshop:changes", await changes()));
        server.ws.on("workshop:diff", async ({ path }) => send("workshop:diff", { path, diff: await diff(String(path)) }));
        server.ws.on("workshop:approve", ({ id, allow }) => approvals.get(id)?.(Boolean(allow)));
        server.ws.on("workshop:reply", (reply) => calls.get(reply.id)?.(reply));
      },
    },
  ],
});
await vite.listen();
vite.printUrls();
const found = Object.entries(agents).map(([, v]) => `${v.label} (${v.bin})`);
console.log(found.length ? "Chat agents: " + found.join(", ") : "No Claude Code or Codex found: the chat panel will be empty.");
console.log("Watching " + fashion + "\n");
