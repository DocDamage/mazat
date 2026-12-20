import { ATTACKS } from "../mounted-combat/catalog.js";
import { fetchCreatureCatalog, fetchCatalogAsset } from "./catalog.js";
import { fetchStructureLibrary } from "../../kinds/structure/mixed-scene.js";
import { blank, STATES } from "../../kinds/structure/schema.js";
import { t } from "../../i18n.js";

// The Pets, Mounts and Structures sections of the editor's sidebar. All three
// share one scene, so a creature loaded as a pet is the one Mounts can ride.
export const companionSections = ["Pets", "Mounts", "Structures"];

// Which library creature each scene holds. The panel is rebuilt on every visit.
const chosen = new WeakMap();

function controls(el, runtime) {
  const status = document.createElement("output");
  status.className = "companion-status";
  status.setAttribute("aria-live", "polite");
  const say = (text) => (status.textContent = t(text));
  const heading = (text) => {
    const h = document.createElement("h3");
    h.textContent = t(text);
    el.append(h);
  };
  const note = (text) => {
    const p = document.createElement("p");
    p.textContent = t(text);
    el.append(p);
  };
  function act(text, handler) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "outline";
    b.textContent = t(text);
    b.onclick = async () => {
      b.disabled = true;
      try {
        say((await handler()) === false ? "Not available right now." : "");
      } catch (e) {
        say(e.message);
      } finally {
        b.disabled = false;
      }
    };
    return b;
  }
  function actions(list) {
    const row = document.createElement("div");
    row.className = "companion-actions";
    row.append(...list.map(([text, handler]) => act(text, handler)));
    el.append(row);
  }
  function select(text, options, value, choose) {
    heading(text);
    const s = document.createElement("select");
    s.className = "material";
    s.setAttribute("aria-label", t(text));
    for (const [id, label] of options) s.append(new Option(t(label), id));
    s.value = value;
    if (choose) s.onchange = () => choose(s.value);
    el.append(s);
    return s;
  }
  function field(text, input) {
    const label = document.createElement("label");
    label.className = "range";
    label.append(t(text), input);
    el.append(label);
    return input;
  }
  function toggle(text, checked, choose) {
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = checked;
    input.onchange = () => choose(input.checked);
    return field(text, input);
  }
  function file(text, accept) {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    return field(text, input);
  }
  function slider(text, key, min) {
    const input = document.createElement("input");
    input.type = "range";
    input.min = min;
    input.max = 1;
    input.step = 0.05;
    input.value = runtime.input[key] ?? 0;
    const fill = () =>
      input.style.setProperty("--pct", (100 * (input.value - min)) / (1 - min) + "%");
    fill();
    input.oninput = () => {
      fill();
      runtime.setInput({ [key]: Number(input.value) });
    };
    field(text, input);
  }
  return { status, say, heading, note, act, actions, select, field, toggle, file, slider };
}

function creaturePicker(el, ui, runtime, frame, refresh, follow) {
  const current = runtime.asset ? (chosen.get(runtime) ?? "file") : "";
  const loaded = (id) => {
    chosen.set(runtime, id);
    runtime.setFollow(follow);
    frame();
    refresh();
  };
  const library = ui.select("Creature", [["", "None"]], "", async (id) => {
    if (!id) {
      runtime.clear();
      refresh();
      return;
    }
    const record = catalog.find((r) => r.id === id);
    if (!record) return;
    library.disabled = true;
    ui.say("Loading…");
    try {
      const { bytes, manifest } = await fetchCatalogAsset(record);
      if (await runtime.load(bytes, manifest)) loaded(id);
    } catch (e) {
      library.value = current;
      ui.say(e.message);
    } finally {
      library.disabled = false;
    }
  });
  if (current === "file") library.add(new Option(t("Opened file"), "file"));
  library.value = current;
  let catalog = [];
  fetchCreatureCatalog()
    .then((records) => {
      if (!library.isConnected) return;
      catalog = records;
      for (const r of records) library.add(new Option(r.name, r.id));
      library.value = current;
    })
    .catch(() => {
      if (library.isConnected)
        ui.say("The creature library is not installed. Open your own creature files.");
    });

  const own = document.createElement("details");
  own.className = "companion-files";
  const summary = document.createElement("summary");
  summary.textContent = t("Open your own creature");
  own.append(summary);
  el.append(own);
  const inner = controls(own, runtime);
  const glb = inner.file("Creature GLB", ".glb"),
    manifest = inner.file("Creature manifest", ".json");
  const open = ui.act("Load creature", async () => {
    const [model, info] = [glb.files[0], manifest.files[0]];
    if (!model || !info) throw Error(t("Choose both files."));
    if (info.size > 1024 * 1024 || model.size > 150 * 1024 * 1024)
      throw Error(t("File too large"));
    if (await runtime.load(await model.arrayBuffer(), JSON.parse(await info.text())))
      loaded("file");
  });
  open.classList.add("wide");
  own.append(open);
}

function movement(ui, runtime) {
  ui.heading("Movement");
  ui.slider("Speed", "throttle", 0);
  ui.slider("Turn", "turn", -1);
  ui.slider("Pitch", "pitch", -1);
  ui.toggle("Run", runtime.input.run, (run) => runtime.setInput({ run }));
  ui.actions([
    ["Jump", () => runtime.command("jump")],
    ["Take off", () => runtime.command("takeoff")],
    ["Land", () => runtime.command("land")],
  ]);
}

function pets(el, ui, runtime, frame, refresh) {
  creaturePicker(el, ui, runtime, frame, refresh, true);
  if (!runtime.asset) return ui.note("Choose a creature to add it beside your character.");
  ui.toggle("Follow character", runtime.follow, (on) => runtime.setFollow(on));
  const clips = Object.keys(runtime.asset.clips).map((name) => [name, name]);
  const clip = ui.select(
    "Animation",
    [["", "Live movement"], ...clips],
    runtime.clipOverride ?? "",
    (name) => {
      if (runtime.previewClip(name || null)) return ui.say("");
      clip.value = runtime.clipOverride ?? "";
      ui.say("Get off the mount before playing an animation.");
    },
  );
  movement(ui, runtime);
  ui.heading("Water");
  const water = ui.toggle("Water", runtime.world.waterHeight([0, 0, 0]) !== null, (on) =>
    runtime.setWater(on),
  );
  ui.actions([
    [
      "Deep water",
      () => {
        runtime.setWater(true, 12);
        water.checked = true;
      },
    ],
    ["Show creature", frame],
  ]);
}

function mounts(el, ui, runtime, frame, refresh) {
  creaturePicker(el, ui, runtime, frame, refresh, false);
  if (!runtime.asset) return ui.note("Choose a creature to ride.");
  ui.heading("Riding");
  ui.actions([
    ["Get on", () => runtime.mount()],
    ["Get off", () => runtime.dismount()],
    ["Get on from left", () => runtime.mount("L")],
    ["Get on from right", () => runtime.mount("R")],
    ["Fit to character", () => runtime.fitMount()],
    ["Jump rider", () => runtime.jumpRider()],
    ["Reset rider", () => runtime.resetRider()],
    ["Show creature", frame],
  ]);
  movement(ui, runtime);
  ui.actions([
    ["Roll left", () => runtime.command("maneuver", "rollLeft")],
    ["Roll right", () => runtime.command("maneuver", "rollRight")],
    ["Loop", () => runtime.command("maneuver", "loop")],
  ]);
  const attack = ui.select(
    "Mounted combat",
    Object.entries(ATTACKS).map(([id, spec]) => {
      const name = id.replace(/([A-Z])/g, " $1").toLowerCase();
      return [id, (spec.combo ? "Combo: " : "") + name.replace(/^./, (c) => c.toUpperCase())];
    }),
    Object.keys(ATTACKS)[0],
  );
  ui.actions([
    ["Attack", () => runtime.attack(attack.value)],
    [
      "Guard",
      () => runtime.attack(runtime.controller?.state.mode === "swim" ? "waterGuard" : "guard"),
    ],
    ["Parry", () => runtime.attack("parry")],
  ]);
  ui.heading("Targets");
  ui.actions([
    ["Add creature target", () => runtime.addTarget()],
    ["Add rider target", () => runtime.addTarget("rider")],
    ["Add moving target", () => runtime.addTarget("moving")],
    ["Clear targets", () => runtime.clearTargets()],
  ]);
  ui.heading("Physics test");
  ui.toggle("Equipment collision", runtime.collision.enabled, (on) =>
    runtime.collision.setEnabled(on),
  );
  ui.actions([
    ["Rider fall", () => runtime.triggerFall("rider")],
    ["Creature fall", () => runtime.triggerFall("creature")],
    ["Recover rider", () => runtime.recoverFall("rider")],
    ["Recover creature", () => runtime.recoverFall("creature")],
    ["Heal rider", () => runtime.healPhysics("rider")],
    ["Heal creature", () => runtime.healPhysics("creature")],
  ]);
}

function structures(el, ui, runtime, frame, refresh, openStudio) {
  const studio = ui.act("Open Structure Studio", openStudio);
  studio.classList.add("wide");
  el.append(studio);
  ui.heading("Add to scene");
  const project = ui.file("Structure project", ".structure.json,application/json");
  const offset = document.createElement("input");
  offset.type = "number";
  Object.assign(offset, { value: 6, min: -100, max: 100, step: 0.5 });
  ui.field("Distance (m)", offset);
  ui.note("Leave the file empty to add the starter wall.");
  const add = ui.act("Add structure", async () => {
    const { index, load } = await fetchStructureLibrary();
    const own = project.files[0];
    if (own?.size > 1000000) throw Error(t("File too large"));
    const data = own ? JSON.parse((await own.text()).replace(/^\uFEFF/, "")) : blank(index);
    const at = { offset: [Number(offset.value), 0, 0] };
    if (await runtime.loadStructure(data, index, load, at)) {
      frame();
      refresh();
    }
  });
  add.classList.add("wide");
  el.append(add);
  const pieces = runtime.structures.status()?.pieces ?? [];
  if (!pieces.length) return;
  const states = new Map(pieces.map((p) => [p.id, p.state]));
  const piece = ui.select(
    "Piece",
    pieces.map((p) => [p.id, p.id]),
    pieces[0].id,
    (id) => (state.value = states.get(id)),
  );
  const state = ui.select(
    "State",
    STATES.map((s) => [s, s.replace(/^./, (c) => c.toUpperCase())]),
    pieces[0].state,
  );
  ui.actions([
    [
      "Apply state",
      async () => {
        const done = await runtime.setStructureState(piece.value, state.value);
        if (done !== false) states.set(piece.value, state.value);
        return done;
      },
    ],
    ["Show structure", frame],
    [
      "Remove structure",
      () => {
        runtime.clearStructure();
        refresh();
      },
    ],
  ]);
}

export function companionPanel(el, section, runtime, { frame, refresh, openStudio }) {
  el.replaceChildren();
  const ui = controls(el, runtime);
  if (section === "Structures") structures(el, ui, runtime, frame, refresh, openStudio);
  else (section === "Pets" ? pets : mounts)(el, ui, runtime, frame, refresh);
  const arena = document.createElement("a");
  arena.href = "./arena.html";
  arena.className = "companion-link";
  arena.textContent = t("Open crowd arena");
  ui.note("Preview only");
  el.append(ui.status, arena);
}

export function resetCompanions(section, runtime) {
  if (section === "Structures") runtime.clearStructure();
  else runtime.clear();
}
