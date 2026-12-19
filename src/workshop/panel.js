// The workshop chat: a conversation docked beside the editor, which stays live
// as the canvas where the agent's work appears. A Changes tab lists the files
// changed in this checkout, with their diffs.
const OPEN = "mazat-workshop-open";
const WIDTH = "mazat-workshop-width";

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
function button(className, text, title) {
  const b = el("button", className, text);
  b.type = "button";
  if (title) b.title = b.ariaLabel = title;
  return b;
}

// Just enough Markdown for agent replies: code blocks, inline code, bold,
// headings and lists. Everything is text nodes, never HTML.
function markdown(source) {
  const box = el("div", "wsc-md");
  const parts = source.split(/```[^\n]*\n?/);
  parts.forEach((part, k) => {
    if (k % 2) return box.append(el("pre", "", part.replace(/\n$/, "")));
    let list = null;
    for (const raw of part.split("\n")) {
      const line = raw.trimEnd();
      const item = line.match(/^\s*(?:[-*]|\d+\.)\s+(.*)$/);
      if (item) {
        list ??= box.appendChild(el(/^\s*\d/.test(line) ? "ol" : "ul"));
        list.append(inline(el("li"), item[1]));
        continue;
      }
      list = null;
      if (!line.trim()) continue;
      const head = line.match(/^#{1,4}\s+(.*)$/);
      box.append(inline(el(head ? "h4" : "p"), head ? head[1] : line));
    }
  });
  return box;
}
function inline(node, text) {
  for (const bit of text.split(/(`[^`]+`|\*\*[^*]+\*\*)/)) {
    if (!bit) continue;
    if (bit.startsWith("`") && bit.endsWith("`") && bit.length > 1) node.append(el("code", "", bit.slice(1, -1)));
    else if (bit.startsWith("**") && bit.endsWith("**") && bit.length > 3) node.append(el("strong", "", bit.slice(2, -2)));
    else node.append(document.createTextNode(bit));
  }
  return node;
}

export function panel(hot) {
  const docked = () => innerWidth >= 900;
  const launcher = button("wsc-launch", "Chat", "Open the workshop chat");
  const root = el("section", "wsc");
  root.setAttribute("aria-label", "Workshop");

  // Header: title, tabs, new chat, hide.
  const head = el("header", "wsc-head");
  const tabs = el("div", "wsc-tabs");
  const chatTab = button("wsc-tab", "Chat");
  const workTab = button("wsc-tab", "Changes");
  tabs.append(chatTab, workTab);
  const fresh = button("wsc-icon", "+", "New conversation");
  const hide = button("wsc-icon", "‹", "Hide the chat");
  head.append(el("span", "wsc-title", "Workshop"), tabs, fresh, hide);

  // Conversation and composer.
  const chatView = el("div", "wsc-view");
  const log = el("div", "wsc-log");
  log.setAttribute("aria-live", "polite");
  const empty = el("div", "wsc-empty");
  empty.append(
    el("strong", "", "What should we make?"),
    el("p", "", "Ask for a garment, a new category, a fix or a whole feature. The editor beside this chat updates as each change is saved."),
  );
  const thinking = el("div", "wsc-thinking");
  thinking.append(el("i"), el("i"), el("i"));
  const composer = el("form", "wsc-composer");
  const input = el("textarea", "wsc-input");
  input.rows = 1;
  input.placeholder = "Reply to the workshop…";
  const row = el("div", "wsc-row");
  const pick = el("select", "wsc-agent");
  pick.title = pick.ariaLabel = "Agent";
  const go = button("wsc-send", "↑", "Send");
  go.type = "submit";
  row.append(pick, go);
  composer.append(input, row);
  chatView.append(log, composer);

  // Changes: file list and diff.
  const workView = el("div", "wsc-view wsc-work");
  const files = el("div", "wsc-files");
  const diffBox = el("div", "wsc-diff");
  workView.append(files, diffBox);

  const grip = el("div", "wsc-grip");
  root.append(head, chatView, workView, grip);
  document.body.append(launcher, root);

  // ---------------------------------------------------------- layout -----
  const width = () => Math.min(Math.max(Number(localStorage.getItem(WIDTH)) || 420, 320), 720);
  function layout() {
    const open = root.classList.contains("open");
    document.documentElement.style.setProperty("--wsc-width", width() + "px");
    document.documentElement.classList.toggle("wsc-docked", open && docked());
    // The 3D viewport follows the window size.
    dispatchEvent(new Event("resize"));
  }
  function show(open) {
    root.classList.toggle("open", open);
    launcher.hidden = open;
    localStorage.setItem(OPEN, open ? "1" : "");
    layout();
    if (open) input.focus();
  }
  let resizing = false;
  window.addEventListener("resize", () => {
    if (!resizing) document.documentElement.classList.toggle("wsc-docked", root.classList.contains("open") && docked());
  });
  grip.onpointerdown = (e) => {
    grip.setPointerCapture(e.pointerId);
    grip.onpointermove = (m) => {
      localStorage.setItem(WIDTH, String(Math.round(m.clientX)));
      resizing = true;
      layout();
      resizing = false;
    };
    grip.onpointerup = () => (grip.onpointermove = null);
  };
  launcher.onclick = () => show(true);
  hide.onclick = () => show(false);

  function tab(name) {
    chatTab.ariaPressed = String(name === "chat");
    workTab.ariaPressed = String(name === "work");
    chatView.hidden = name !== "chat";
    workView.hidden = name !== "work";
    if (name === "work") hot.send("workshop:changes", {});
  }
  chatTab.onclick = () => tab("chat");
  workTab.onclick = () => tab("work");
  tab("chat");
  show(Boolean(localStorage.getItem(OPEN)));

  // ---------------------------------------------------- conversation -----
  let busy = false,
    tools = null;
  const cards = new Map();
  function setStatus({ agents, agent, busy: running }) {
    if (agents) {
      pick.replaceChildren(...Object.entries(agents).map(([id, label]) => new Option(label, id)));
      pick.hidden = !Object.keys(agents).length;
    }
    if (agent) pick.value = agent;
    busy = Boolean(running);
    pick.disabled = fresh.disabled = busy;
    go.textContent = busy ? "■" : "↑";
    go.title = go.ariaLabel = busy ? "Stop" : "Send";
    root.classList.toggle("busy", busy);
    if (busy) log.append(thinking);
    else thinking.remove();
  }
  // Tool calls in a row share one collapsible group.
  function toolGroup() {
    if (tools && tools.isConnected && log.lastElementChild === tools) return tools;
    tools = el("details", "wsc-tools");
    tools.append(el("summary"), el("div", "wsc-tool-list"));
    tools.count = 0;
    log.append(tools);
    return tools;
  }
  function add(event) {
    const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
    empty.remove();
    if (event.kind === "user") {
      const bubble = el("div", "wsc-user");
      bubble.append(el("p", "", event.text));
      log.append(bubble);
    } else if (event.kind === "text") log.append(markdown(event.text));
    else if (event.kind === "tool") {
      const group = toolGroup();
      const line = el("div", "wsc-tool");
      line.append(el("b", "", event.name), el("span", "", event.detail));
      group.lastChild.append(line);
      group.count++;
      group.firstChild.textContent = `${event.name}${group.count > 1 ? ` and ${group.count - 1} more` : ""}`;
    } else if (event.kind === "image") {
      if (event.data) {
        const img = el("img", "wsc-shot");
        img.alt = "Viewport screenshot";
        img.src = "data:image/png;base64," + event.data;
        log.append(img);
      }
    } else if (event.kind === "approval") {
      const card = el("div", "wsc-approval");
      card.append(el("strong", "", `Allow ${event.tool}?`), el("pre", "", event.detail));
      const answers = el("div", "wsc-answers");
      const yes = button("wsc-yes", "Allow");
      const no = button("wsc-no", "Deny");
      yes.onclick = () => hot.send("workshop:approve", { id: event.id, allow: true });
      no.onclick = () => hot.send("workshop:approve", { id: event.id, allow: false });
      answers.append(yes, no);
      card.append(answers);
      cards.set(event.id, card);
      log.append(card);
      show(true);
      tab("chat");
    } else if (event.kind === "answered") {
      cards.get(event.id)?.querySelector(".wsc-answers")?.replaceChildren(el("span", "wsc-muted", event.allowed ? "Allowed" : "Denied"));
    } else if (event.kind === "done") {
      log.append(el("div", "wsc-done", event.seconds ? `Finished in ${event.seconds} s` : "Finished"));
      if (!workView.hidden) hot.send("workshop:changes", {});
    } else if (event.kind === "error") log.append(el("div", "wsc-error", event.text));
    if (busy) log.append(thinking);
    if (atEnd) log.scrollTop = log.scrollHeight;
  }
  hot.on("workshop:history", (data) => {
    log.replaceChildren();
    cards.clear();
    tools = null;
    if (!data.log.length) log.append(empty);
    for (const event of data.log) add(event);
    setStatus(data);
    log.scrollTop = log.scrollHeight;
  });
  hot.on("workshop:event", add);
  hot.on("workshop:status", setStatus);
  fresh.onclick = () => !busy && hot.send("workshop:new", {});
  pick.onchange = () => hot.send("workshop:agent", { agent: pick.value });

  const grow = () => {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 220) + "px";
  };
  input.oninput = grow;
  composer.onsubmit = (e) => {
    e.preventDefault();
    if (busy) return hot.send("workshop:stop", {});
    const text = input.value.trim();
    if (!text) return;
    hot.send("workshop:send", { text, agent: pick.value });
    input.value = "";
    grow();
  };
  input.onkeydown = (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      if (!busy) composer.requestSubmit();
    }
  };

  // --------------------------------------------------------- changes -----
  let selected = null;
  hot.on("workshop:changes", ({ files: list, library }) => {
    files.replaceChildren();
    if (!list.length && !library) files.append(el("p", "wsc-muted", "No changes yet."));
    for (const f of list) {
      const item = button("wsc-file");
      item.append(el("span", "wsc-path", f.path), el("span", "wsc-count " + f.state, f.state === "new" ? "new" : `+${f.add ?? 0} −${f.del ?? 0}`));
      item.ariaPressed = String(f.path === selected);
      item.onclick = () => {
        selected = f.path;
        for (const other of files.children) other.ariaPressed = String(other === item);
        hot.send("workshop:diff", { path: f.path });
      };
      files.append(item);
    }
    if (library) files.append(el("p", "wsc-muted", `${library} library files rebuilt`));
    if (selected && list.some((f) => f.path === selected)) hot.send("workshop:diff", { path: selected });
    else diffBox.replaceChildren();
  });
  hot.on("workshop:diff", ({ path, diff }) => {
    if (path !== selected) return;
    const pre = el("pre");
    for (const line of diff.split("\n")) {
      if (/^(diff --git|index |--- |\+\+\+ )/.test(line)) continue;
      const kind = line.startsWith("@@") ? "hunk" : line.startsWith("+") ? "add" : line.startsWith("-") ? "del" : "";
      pre.append(el("span", kind, line + "\n"));
    }
    diffBox.replaceChildren(el("div", "wsc-diff-head", path), pre);
  });

  hot.send("workshop:hello", {});
}
