// Runs the coding agents already installed and signed in on this machine, so
// the workshop chat uses the person's own Claude Code or Codex login. Each
// message is one headless run that resumes the previous session, and its output
// becomes simple chat events: text, tool, done and error.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, join } from "node:path";

const win = process.platform === "win32";

function onPath(names) {
  for (const dir of (process.env.PATH ?? "").split(delimiter))
    for (const name of names) {
      const file = join(dir, name);
      if (existsSync(file)) return file;
    }
}
// The newest versioned folder that holds the binary, such as an editor extension.
function newest(dir, prefix, rel) {
  try {
    return readdirSync(dir)
      .filter((name) => name.startsWith(prefix))
      .sort()
      .reverse()
      .map((name) => join(dir, name, rel))
      .find(existsSync);
  } catch {
    return undefined;
  }
}
// Microsoft Store apps live in a folder Node may not list, so ask Windows.
function storeApp(name, rel) {
  try {
    const where = execFileSync(
      "powershell.exe",
      ["-NoProfile", "-Command", `(Get-AppxPackage -Name ${name} | Sort-Object Version -Descending | Select-Object -First 1).InstallLocation`],
      { encoding: "utf8", windowsHide: true, timeout: 15_000 },
    ).trim();
    return where ? firstFile([join(where, rel)]) : undefined;
  } catch {
    return undefined;
  }
}
function firstFile(files) {
  return files.find((f) => f && existsSync(f));
}

// MAZAT_CLAUDE and MAZAT_CODEX point at a binary when it is somewhere else.
export function findAgents() {
  const exe = win ? ".exe" : "";
  const claude =
    process.env.MAZAT_CLAUDE ??
    onPath(win ? ["claude.exe", "claude.cmd"] : ["claude"]) ??
    firstFile([join(homedir(), ".local/bin/claude" + exe), join(homedir(), ".claude/local/claude" + exe)]) ??
    newest(join(homedir(), ".vscode/extensions"), "anthropic.claude-code-", "resources/native-binary/claude" + exe) ??
    newest(join(homedir(), ".cursor/extensions"), "anthropic.claude-code-", "resources/native-binary/claude" + exe);
  const codex =
    process.env.MAZAT_CODEX ??
    onPath(win ? ["codex.exe", "codex.cmd"] : ["codex"]) ??
    (win ? storeApp("OpenAI.Codex", "app/resources/codex.exe") : firstFile(["/Applications/Codex.app/Contents/Resources/codex"]));
  const found = {};
  if (claude) found.claude = { label: "Claude", bin: claude };
  if (codex) found.codex = { label: "Codex", bin: codex };
  return found;
}

export const brief = `You are working inside the Mazat workshop. The person is chatting with you from a panel in the Mazat editor, which runs live from this repository on a Vite dev server.
- Saved changes under src/ hot-reload in their open editor, and their open character survives the reload. They see your work within seconds, so make a change, then check it.
- Garments live in art/fashion/garments/<id>.mjs and use art/fashion/kit.mjs (see art/README.md). Saving one rebuilds it and dresses the character again automatically. Only run art/fashion/make.mjs when asked to finish a garment (thumbnail, lock, tests).
- New app features, such as a new category of items, follow the patterns already in src/. Follow AGENTS.md.
- The workshop MCP tools act on the open editor: get_character and set_character read and change the open character, screenshot shows you the viewport, reload_library reloads the catalog.
- Keep replies short: the chat panel is narrow. Do not commit or push unless asked.`;

const clip = (s, n = 160) => {
  s = String(s ?? "").replace(/\s+/g, " ").trim();
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
};
function describe(name, input = {}) {
  const pick = input.file_path ?? input.path ?? input.command ?? input.pattern ?? input.url ?? input.description;
  return clip(pick ?? JSON.stringify(input));
}

function launch(bin, args, cwd) {
  const cmd = /\.(cmd|bat)$/i.test(bin);
  return spawn(cmd ? "cmd.exe" : bin, cmd ? ["/c", bin, ...args] : args, {
    cwd,
    stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true,
  });
}
function lines(stream, fn) {
  let rest = "";
  stream.setEncoding("utf8");
  stream.on("data", (chunk) => {
    rest += chunk;
    const all = rest.split(/\r?\n/);
    rest = all.pop();
    for (const line of all) if (line.trim()) fn(line);
  });
  stream.on("end", () => rest.trim() && fn(rest));
}
const parse = (line) => {
  try {
    return JSON.parse(line);
  } catch {
    return null;
  }
};

// Stops a run and everything it started.
export function stop(child) {
  if (!child || child.exitCode !== null) return;
  if (win) spawn("taskkill", ["/pid", String(child.pid), "/t", "/f"], { windowsHide: true });
  else child.kill("SIGTERM");
}

// Resolves with the session to resume next time.
export function run(agent, { bin, text, session, mcpUrl, cwd, emit, started }) {
  return agent === "codex" ? runCodex(bin, text, session, mcpUrl, cwd, emit, started) : runClaude(bin, text, session, mcpUrl, cwd, emit, started);
}

function runClaude(bin, text, session, mcpUrl, cwd, emit, started) {
  const args = [
    "-p",
    "--output-format", "stream-json",
    "--verbose",
    "--permission-mode", "acceptEdits",
    "--permission-prompt-tool", "mcp__workshop__approve",
    // The workshop's own tools act on the open editor, where the person can undo.
    "--allowedTools", "mcp__workshop__get_character,mcp__workshop__set_character,mcp__workshop__screenshot,mcp__workshop__reload_library",
    "--mcp-config", JSON.stringify({ mcpServers: { workshop: { type: "http", url: mcpUrl } } }),
    "--append-system-prompt", brief,
  ];
  if (session) args.push("--resume", session);
  const child = launch(bin, args, cwd);
  started(child);
  let next = session,
    finished = false,
    errors = "";
  return new Promise((done) => {
    lines(child.stdout, (line) => {
      const m = parse(line);
      if (!m) return;
      if (m.session_id) next = m.session_id;
      if (m.type === "assistant")
        for (const block of m.message?.content ?? []) {
          if (block.type === "text" && block.text.trim()) emit({ kind: "text", text: block.text });
          else if (block.type === "tool_use" && block.name !== "mcp__workshop__approve")
            emit({ kind: "tool", name: block.name.replace(/^mcp__workshop__/, ""), detail: describe(block.name, block.input) });
        }
      else if (m.type === "result") {
        finished = true;
        emit(m.is_error ? { kind: "error", text: clip(m.result ?? m.errors?.join(" ") ?? "The run failed.", 600) } : { kind: "done", seconds: Math.round((m.duration_ms ?? 0) / 1000) });
      }
    });
    lines(child.stderr, (line) => (errors += line + "\n"));
    child.on("error", (e) => {
      finished = true;
      emit({ kind: "error", text: "Could not start Claude Code: " + e.message });
      done(next);
    });
    child.on("close", (code) => {
      if (!finished) emit(code ? { kind: "error", text: clip(errors || `Claude Code stopped (${code}).`, 600) } : { kind: "done" });
      done(next);
    });
    child.stdin.end(text);
  });
}

function runCodex(bin, text, session, mcpUrl, cwd, emit, started) {
  const args = [
    "exec",
    "--json",
    "--skip-git-repo-check",
    "-C", cwd,
    "-s", "workspace-write",
    // Headless runs cannot ask anyone, so Codex never waits for approval and
    // stays inside its sandbox: writes only to this checkout, no network.
    "-c", `approval_policy="never"`,
    "-c", `mcp_servers.workshop.url="${mcpUrl}"`,
    // Headless Codex cannot ask, so the workshop's own tools (which act on the
    // open editor, where the person can undo) are approved. approve is Claude's.
    "-c", `mcp_servers.workshop.default_tools_approval_mode="approve"`,
    "-c", `mcp_servers.workshop.disabled_tools=["approve"]`,
    "-c", "mcp_servers.workshop.tool_timeout_sec=180",
  ];
  // Codex has no system-prompt flag, so the first message carries the brief.
  if (session) args.push("resume", session, "-");
  else {
    args.push("-");
    text = brief + "\n\n" + text;
  }
  const child = launch(bin, args, cwd);
  started(child);
  let next = session,
    finished = false,
    errors = "";
  return new Promise((done) => {
    lines(child.stdout, (line) => {
      const m = parse(line);
      if (!m) return;
      if (m.type === "thread.started") next = m.thread_id ?? next;
      else if (m.type === "item.completed") {
        const item = m.item ?? {};
        if (item.type === "agent_message" && item.text?.trim()) emit({ kind: "text", text: item.text });
        else if (item.type === "command_execution") emit({ kind: "tool", name: "Shell", detail: clip(item.command) + (item.exit_code ? ` (exit ${item.exit_code})` : "") });
        else if (item.type === "file_change") emit({ kind: "tool", name: "Edit", detail: clip((item.changes ?? []).map((c) => c.path).join(", ")) });
        else if (item.type === "mcp_tool_call") emit({ kind: "tool", name: item.tool ?? "tool", detail: "" });
        else if (item.type === "web_search") emit({ kind: "tool", name: "Web search", detail: clip(item.query) });
        else if (item.type === "error") emit({ kind: "error", text: clip(item.message, 600) });
      } else if (m.type === "turn.completed") {
        finished = true;
        emit({ kind: "done" });
      } else if (m.type === "turn.failed" || m.type === "error") {
        finished = true;
        emit({ kind: "error", text: clip(m.error?.message ?? m.message ?? "The run failed.", 600) });
      }
    });
    lines(child.stderr, (line) => (errors += line + "\n"));
    child.on("error", (e) => {
      finished = true;
      emit({ kind: "error", text: "Could not start Codex: " + e.message });
      done(next);
    });
    child.on("close", (code) => {
      if (!finished) emit(code ? { kind: "error", text: clip(errors || `Codex stopped (${code}).`, 600) } : { kind: "done" });
      done(next);
    });
    child.stdin.end(text);
  });
}
