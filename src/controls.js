import {
  traits,
  enabled,
  earDefaults,
  hatDefaults,
  wingDefaults,
  wingPoses,
  wingGroups,
  traitImage,
} from "./traits.js";
import {
  builds,
  buildLabel,
  usesSculpt,
  bodyKeys,
  sculptGroups,
  sculptLabels,
  patterns,
  fromZero,
  physiques,
  sculptSettings,
} from "./physiques.js";
import {
  customPreset,
  defaultQuality,
  regionsFor,
  tissueKeys,
  tissueLabels,
  tissueModes,
  tissuePresets,
  tissueQualities,
  tissueRegions,
  tissueSettings,
} from "./soft-tissue.js";
import { bald, defaultScalp, hairRack, hairColors } from "./hair.js";
import { t } from "./i18n.js";
import { markRegions, marksFor, maxMarks } from "./materials/marks.js";
import { accents } from "./render/palettes.js";
import {
  tintAll,
  channelNames,
  rackEntries,
  finishes,
  cutName,
  dyeOptions,
  garmentName,
  materialTitle,
  activeMaterials,
  fabrics,
} from "./wardrobe.js";
import {
  backdrops,
  chooseLight,
  energyRanges,
  energies,
  lightings,
  monochrome,
  presets,
  ranges,
  shadingFor,
  shadowColors,
} from "./shading.js";
import { selectPiece, clothes, styles } from "./pieces.js";
import { fashionControls, fashionLabels, pruneFashion, setFashion } from "./fashion/fit.js";
import { adjustable, fashionStyles, garmentText, matches } from "./fashion/search.js";
import {
  cast,
  features,
  findModel,
  brows,
  irises,
  naturalLip,
  fantasyTones,
  deepTones,
  skinFor,
} from "./catalog.js";
const eyeTones = [
  "#3f2922",
  "#7c4731",
  "#c67e24",
  "#e1b445",
  "#76b783",
  "#2ea8ab",
  "#629eee",
  "#535ad0",
  "#9858cf",
  "#f06596",
  "#ce3f48",
  "#a0acbe",
];
export const groups = {
  Face: [
    "eyeSize",
    "spacing",
    "tilt",
    "browHeight",
    "browAngle",
    "jaw",
    "chin",
    "nose",
    "mouth",
    "cheeks",
    "noseWidth",
    "noseHeight",
    "lips",
  ],
  Hair: ["hairLength", "hairVolume"],
  Body: bodyKeys,
  Clothes: [],
};
export function resetSection(p, initial, tab) {
  if (tab === "Lighting") {
    chooseLight(p, shadingFor(p).lighting);
    return;
  }
  if (tab === "Shading") {
    if (initial.shading) p.shading = structuredClone(initial.shading);
    else delete p.shading;
    return;
  }
  const keys = {
    Face: [
      "ears",
      "earColors",
      "facePaint",
      "facialHair",
      "iris",
      "eyeColor",
      "lip",
      "brow",
      "browColor",
    ],
    Hair: ["style", "hair", "locks", "hairTips"],
    Body: ["tone", "build", "wings", "wingColors", "wingPose", "weapon", "offhand", "softTissue"],
    Clothes: ["hat", "hatColors", "earrings", "toenails", "outfit", "wear", "textures", "tints", "fashion"],
  };
  for (const k of keys[tab])
    if (initial[k] === undefined) delete p[k];
    else p[k] = structuredClone(initial[k]);
  if (tab === "Clothes") {
    if (initial.nipples) p.nipples = true;
    else delete p.nipples;
  }
  for (const k of groups[tab]) delete p.values[k];
  // Decals on skin belong to Face and Body. The rest are on clothes.
  const mine = (k) => (k === "face" ? "Face" : k === "body" ? "Body" : "Clothes") === tab;
  for (const k of new Set([...Object.keys(p.decals ?? {}), ...Object.keys(initial.decals ?? {})]))
    if (!mine(k)) continue;
    else if (initial.decals?.[k]) (p.decals ??= {})[k] = structuredClone(initial.decals[k]);
    else delete p.decals[k];
  if (p.decals && !Object.keys(p.decals).length) delete p.decals;
  if (tab === "Body" || tab === "Face") {
    const target = tab === "Body" ? "body" : "face";
    const others = (p.marks ?? []).filter((m) => markRegions[m.region]?.target !== target);
    const marks = [...others, ...structuredClone(marksFor(initial.marks, target))];
    if (marks.length) p.marks = marks;
    else delete p.marks;
  }
  if (tab === "Body") {
    if (initial.sculpt) p.sculpt = structuredClone(initial.sculpt);
    else delete p.sculpt;
    if (usesSculpt(initial.build))
      for (const key of bodyKeys)
        if (Object.hasOwn(initial.values, key))
          p.values[key] = initial.values[key];
  }
}
const regionLabels = {
  face: "Face",
  eye: "Eye",
  cheek: "Cheek",
  temple: "Temple",
  neck: "Neck & collar",
  chest: "Chest",
  abdomen: "Abdomen",
  torso: "Whole torso",
  ribs: "Ribs & flank",
  back: "Back",
  spine: "Spine",
  shoulderBlade: "Shoulder blade",
  shoulder: "Shoulder",
  upperArm: "Upper arm",
  forearm: "Forearm",
  wrist: "Wrist",
  hand: "Back of hand",
  thigh: "Thigh",
  knee: "Knee",
  calf: "Calf",
  ankle: "Ankle",
};
function node(tag, cls, text) {
  const el = document.createElement(tag);
  el.className = cls;
  if (text) el.textContent = t(text);
  return el;
}
export function panel(root, tab, p, lib, parts, change, upload, tissue) {
  const scroll = root.scrollTop;
  const lastRack = root.querySelector(".rack");
  const oldScroll = lastRack?.scrollTop;
  root.replaceChildren();
  function heading(label, detail) {
    const el = node("h3", "", label);
    if (detail) el.append(node("small", "", detail));
    root.append(el);
  }
  function options(list, active, choose, cls = "swatches", parent = root) {
    const grid = node("div", cls);
    for (const { label, value, color, img, background } of list) {
      const btn = node("button", "option");
      btn.setAttribute("aria-label", t(label));
      btn.title = t(label);
      btn.setAttribute("aria-pressed", active === value);
      if (color) btn.style.setProperty("--color", color);
      if (img) {
        const image = node("img", "");
        image.alt = "";
        image.loading = "lazy";
        image.src = "./library/" + img;
        btn.append(image);
        if (background) image.style.backgroundColor = background;
      }
      if (cls === "looks" || cls === "trait-grid" || (!img && !color))
        btn.append(node("span", "", label));
      btn.onclick = () => choose(value);
      grid.append(btn);
    }
    parent.append(grid);
  }
  function slider(text, value, low, choose, high = 100) {
    const label = node("label", "range", text),
      output = node("output", "");
    const input = node("input", "");
    input.type = "range";
    input.min = low;
    input.max = high;
    input.value = value;
    input.setAttribute("aria-label", t(text));
    const update = () => {
      output.textContent = input.value;
      input.style.setProperty("--pct", (100 * (Number(input.value) - low)) / (high - low) + "%");
    };
    update();
    input.oninput = () => {
      update();
      choose(Number(input.value));
    };
    label.append(output, input);
    root.append(label);
    return input;
  }
  function sliders(keys, sculpt) {
    const labels = sculpt ? sculptLabels : features;
    for (const k of keys) {
      const input = slider(
        labels[k],
        (sculpt?.values ?? p.values)[k] || 0,
        sculpt && fromZero.includes(k) ? 0 : -100,
        (value) =>
          change(
            (q) => {
              if (sculpt) {
                q.sculpt ??= { preset: sculpt.preset };
                q.sculpt.values ??= {};
                q.sculpt.values[k] = value;
              } else q.values[k] = value;
            },
            sculpt ? "sculpt." + k : k,
          ),
      );
      input.ondblclick = () =>
        change(
          (q) => (sculpt ? delete q.sculpt?.values?.[k] : delete q.values[k]),
          sculpt ? "sculpt.preset" : null,
        );
    }
  }
  function tissueControls() {
    const settings = tissueSettings(stock.body, p.softTissue);
    const regions = regionsFor(stock.body);
    const edit = (region, apply) => (q) => {
      q.softTissue ??= {};
      apply((q.softTissue[region] ??= {}));
    };
    const buttons = (labels) =>
      Object.entries(labels).map(([value, label]) => ({ value, label }));
    const names = (list) => list.map((value) => ({ value, label: value }));
    heading("Soft-tissue dynamics");
    for (const region of regions) {
      const { mode, preset, left, right } = settings[region];
      heading(tissueRegions[region] + " motion");
      options(
        buttons(tissueModes[region]),
        mode,
        (value) => change(edit(region, (r) => (r.mode = value))),
        "build-options",
      );
      if (mode !== "simulated") continue;
      options(
        names([...Object.keys(tissuePresets), customPreset]),
        preset,
        (value) =>
          change(
            edit(region, (r) => {
              if (value === r.preset) return;
              // Custom starts from the numbers already on screen.
              if (value === customPreset)
                r.values = { ...settings[region].values };
              else for (const k of ["values", "left", "right"]) delete r[k];
              r.preset = value;
            }),
          ),
        "build-options tissue-presets",
      );
      root.lastElementChild.dataset.tissue = region;
      const sideKey = region + "Side";
      const side = root.dataset[sideKey] || "both";
      options(
        buttons({ both: "Both sides", left: "Left", right: "Right" }),
        side,
        (value) => {
          root.dataset[sideKey] = value;
          // Sliders save without a redraw, so read the project again.
          tissue.refresh();
        },
        "build-options",
      );
      const shown = side === "right" ? right : side === "left" ? left : settings[region].values;
      for (const k of tissueKeys)
        slider(
          tissueLabels[k],
          shown[k],
          0,
          (value) =>
            change(
              edit(region, (r) => {
                // Moving any slider turns a named preset into Custom.
                if (r.preset !== customPreset) {
                  r.values = { ...settings[region].values };
                  r.preset = customPreset;
                  for (const b of root.querySelectorAll(
                    '[data-tissue="' + region + '"] .option',
                  ))
                    b.setAttribute(
                      "aria-pressed",
                      String(b === b.parentNode.lastElementChild),
                    );
                }
                if (side === "both") {
                  (r.values ??= {})[k] = value;
                  delete r.left?.[k];
                  delete r.right?.[k];
                } else (r[side] ??= {})[k] = value;
              }),
              "tissue." + region + "." + side + "." + k,
            ),
        );
      const actions = node("div", "row tissue-actions");
      const test = node("button", "outline", "Test motion");
      test.onclick = () => tissue.test(region);
      const reset = node("button", "quiet", "Reset controls");
      reset.onclick = () =>
        change(
          edit(region, (r) => {
            for (const k of ["preset", "values", "left", "right"]) delete r[k];
          }),
        );
      actions.append(test, reset);
      root.append(actions);
    }
    if (regions.some((r) => settings[r].mode === "simulated")) {
      heading("Simulation quality");
      options(
        names(Object.keys(tissueQualities)),
        settings.quality,
        (value) =>
          change((q) => {
            q.softTissue ??= {};
            if (value === defaultQuality) delete q.softTissue.quality;
            else q.softTissue.quality = value;
          }),
        "build-options",
      );
      root.append(
        node(
          "p",
          "outfit-note",
          "Simulated motion plays in Mazat. An exported VRM keeps the body shape and approximate breast springs.",
        ),
      );
    }
  }
  const set = (k) => (value) => change((q) => (q[k] = value));
  const colors = (list) =>
    list.map((color) => ({ value: color, color, label: color }));
  const stock = findModel(p.base);
  function colorPicker(label, hexLabel, tint, applyTint, base) {
    const swatches = Object.entries(fabrics).map(([label, color]) => ({
      label,
      color,
      value: color,
    }));
    // Each column is a hue family, dark to light.
    const rows = swatches.splice(0);
    for (let i = 0; i < rows.length; i++)
      swatches.push(rows[(i % 9) * 7 + Math.floor(i / 9)]);
    heading(
      label,
      swatches.find((x) => x.color === tint)?.label ?? tint ?? "Base",
    );
    options(
      [{ label: "Base", value: undefined }, ...swatches],
      tint,
      applyTint,
      "swatches fabric-colors",
    );
    root.lastElementChild.firstElementChild.after(
      hexInput(hexLabel, tint ?? base, applyTint),
    );
  }
  function hexInput(hexLabel, tint, applyTint) {
    const hex = node("input", "fabric-hex");
    hex.type = "text";
    hex.maxLength = 7;
    hex.placeholder = "#RRGGBB";
    hex.spellcheck = false;
    hex.setAttribute("aria-label", t(hexLabel));
    hex.value = tint ?? "";
    hex.oninput = () => {
      hex.setCustomValidity("");
    };
    hex.onchange = () => {
      const color = hex.value.trim().replace(/^#/, "");
      if (!color) applyTint();
      else if (/^[\da-f]{6}$/i.test(color))
        applyTint("#" + color.toLowerCase());
      else {
        hex.setCustomValidity(t("Enter six hex digits, like #3F6092."));
        hex.reportValidity();
      }
    };
    hex.onkeydown = (e) => {
      if (e.key === "Enter") hex.blur();
    };
    return hex;
  }
  function browPalette() {
    const hair = lib.hair.find((h) => h.label === p.hair);
    const active = p.browColor || "";
    const tint = active === "hair" ? hair?.color : active;
    const choose = (value = "") => set("browColor")(value);
    const swatches = hairColors(lib.hair).map(({ label, color }) => ({
      label, color, value: color,
    }));
    const modes = [{ label: "Base", value: "" }];
    if (hair) modes.push({ label: "Match hair", value: "hair" });
    heading(
      "Eyebrow color",
      swatches.find((x) => x.value === tint)?.label || tint || "Base",
    );
    options(
      [...modes, ...swatches],
      active,
      choose,
      "swatches hair-colors brow-colors",
    );
    root.lastElementChild.children[modes.length - 1].after(
      hexInput("Custom eyebrow hex color", tint, choose),
    );
  }
  // Three color channels over a painted default, as for ears and wings.
  function palette(field, defaults, label, hexLabel) {
    const channels = Object.keys(defaults);
    const datasetKey = field + "Channel";
    const active = root.dataset[datasetKey] || channels[0];
    const strip = node("div", "dye-tabs");
    for (const [index, key] of channels.entries()) {
      const button = node("button", "", channelNames[index]);
      button.style.setProperty("--sample", p[field]?.[key] ?? defaults[key]);
      button.setAttribute("aria-pressed", String(active === key));
      button.onclick = () => {
        root.dataset[datasetKey] = key;
        panel(root, tab, p, lib, parts, change, upload, tissue);
      };
      strip.append(button);
    }
    root.append(strip);
    colorPicker(
      label,
      hexLabel,
      p[field]?.[active],
      (value) =>
        change((q) => {
          if (value && value !== defaults[active])
            (q[field] ??= {})[active] = value;
          else if (q[field]) {
            delete q[field][active];
            if (!Object.keys(q[field]).length) delete q[field];
          }
        }),
      defaults[active],
    );
  }
  // A transparent PNG over one texture. It stays a separate layer in the project.
  function decalControls(key, title) {
    const own = p.decals?.[key];
    heading(title);
    const pickPng = node("button", "outline wide", own ? "Replace decal" : "Apply PNG decal");
    pickPng.onclick = () => upload(key, null, "decals");
    root.append(pickPng);
    if (own) {
      slider("Decal opacity", own.opacity ?? 100, 0, (value) =>
        change((q) => (q.decals[key].opacity = value), "decal." + key),
      );
      const remove = node("button", "quiet wide", "Remove decal");
      remove.onclick = () =>
        change((q) => {
          delete q.decals[key];
          if (!Object.keys(q.decals).length) delete q.decals;
        });
      root.append(remove);
    } else
      root.append(
        node("p", "outfit-note", "Use a transparent PNG with the same UV layout as the texture."),
      );
  }
  // Scars and tattoos from the library. Each one is a separate layer in the
  // project, baked into the skin texture of its body area.
  function marksControls() {
    const catalog = lib.marks;
    if (!catalog?.marks?.length) return;
    const applied = p.marks ?? [];
    heading("Scars & tattoos", applied.length + " / " + maxMarks);
    const sets = node("select", "wide");
    sets.setAttribute("aria-label", t("Scar and tattoo set"));
    for (const [kind, label] of [["tattoo", "Tattoos"], ["scar", "Scars"]]) {
      const group = document.createElement("optgroup");
      group.label = t(label);
      for (const s of catalog.sets.filter((x) => x.kind === kind))
        group.append(new Option(t(s.label), s.id));
      sets.append(group);
    }
    sets.value = root.dataset.markSet || sets.options[0].value;
    const pieces = node("div", "");
    root.append(sets, pieces);
    const showSet = () => {
      root.dataset.markSet = sets.value;
      pieces.replaceChildren();
      options(
        catalog.marks
          .filter((m) => m.set === sets.value)
          .map((m) => ({ label: m.label, value: m, img: m.file, background: "#e8c8b4" })),
        null,
        (m) => {
          if (applied.length >= maxMarks)
            return root.append(node("p", "outfit-note", "Remove a mark to add another."));
          root.dataset.markIndex = applied.length;
          change((q) => {
            const mark = { id: m.id, region: m.region };
            if (markRegions[m.region].sided) mark.side = "left";
            (q.marks ??= []).push(mark);
          });
        },
        "trait-grid",
        pieces,
      );
    };
    sets.onchange = showSet;
    showSet();
    if (!applied.length) {
      root.append(node("p", "outfit-note", "Pick a mark to add it. Marks under clothing stay hidden."));
      return;
    }
    heading("On this character");
    const active = Math.min(Number(root.dataset.markIndex) || 0, applied.length - 1);
    options(
      applied.map((m, i) => {
        const entry = catalog.marks.find((x) => x.id === m.id);
        return { label: entry?.label ?? m.id, value: i, img: entry?.file, background: "#e8c8b4" };
      }),
      active,
      (i) => {
        root.dataset.markIndex = i;
        panel(root, tab, p, lib, parts, change, upload, tissue);
      },
      "trait-grid",
    );
    const mark = applied[active];
    const edit = (apply, key) =>
      change((q) => apply(q.marks[active]), key && "marks." + active + "." + key);
    const area = node("select", "wide");
    area.setAttribute("aria-label", t("Body area"));
    for (const [value, label] of Object.entries(regionLabels))
      area.add(new Option(t(label), value));
    area.value = mark.region;
    area.onchange = () =>
      edit((m) => {
        m.region = area.value;
        if (markRegions[m.region].sided) m.side ??= "left";
        else delete m.side;
      });
    heading("Body area");
    root.append(area);
    if (markRegions[mark.region].sided)
      options(
        [
          { label: "Left", value: "left" },
          { label: "Right", value: "right" },
        ],
        mark.side,
        (side) => edit((m) => (m.side = side)),
        "build-options",
      );
    const range = (label, key, low, high, fallback) => {
      const input = slider(label, mark[key] ?? fallback, low, (value) =>
        edit((m) => {
          if (value === fallback) delete m[key];
          else m[key] = value;
        }, key),
      high);
      input.ondblclick = () => edit((m) => delete m[key]);
    };
    range("Size", "size", 25, 250, 100);
    range("Rotation", "rotate", -180, 180, 0);
    range("Move across", "x", -100, 100, 0);
    range("Move up", "y", -100, 100, 0);
    range("Mark opacity", "opacity", 0, 100, 100);
    const flip = node("button", "outline wide", mark.flip ? "Unmirror" : "Mirror");
    flip.onclick = () =>
      edit((m) => {
        if (m.flip) delete m.flip;
        else m.flip = true;
      });
    const remove = node("button", "quiet wide", "Remove mark");
    remove.onclick = () => {
      root.dataset.markIndex = Math.max(0, active - 1);
      change((q) => {
        q.marks.splice(active, 1);
        if (!q.marks.length) delete q.marks;
      });
    };
    root.append(flip, remove);
  }
  const earPalette = () =>
    palette("earColors", earDefaults, "Ear color", "Custom ear hex color");
  function wingTabs() {
    const names = Object.keys(wingGroups);
    const own = names.find((g) => wingGroups[g].includes(p.wings));
    const active = root.dataset.wingGroup || own || names[0];
    const row = node("div", "slot-tabs");
    for (const name of names) {
      const b = node("button", name === own ? "filled" : "", name);
      b.setAttribute("aria-pressed", String(name === active));
      b.onclick = () => {
        root.dataset.wingGroup = name;
        panel(root, tab, p, lib, parts, change, upload, tissue);
      };
      row.append(b);
    }
    root.append(row);
    return wingGroups[active];
  }
  function traitPicker(key, ids = Object.keys(traits[key])) {
    const labels = {
      none: "None",
      ...Object.fromEntries(ids.map((id) => [id, traits[key][id]])),
    };
    options(
      Object.entries(labels).map(([value, label]) => ({
        label,
        value,
        img:
          lib.traitPreviews && value !== "none"
            ? traitImage(key, value)
            : null,
      })),
      p[key] || "none",
      (value) =>
        change((q) => {
          if (key === "hat" && value !== q.hat) delete q.hatColors;
          if (value === "none") delete q[key];
          else q[key] = value;
        }),
      "trait-grid",
    );
  }
  // Filters the tiles in place, so the field keeps its focus while typing.
  function search(grid, tiles, byId, slot) {
    const rows = tiles.map((tile) => byId.get(tile.value));
    if (rows.filter(Boolean).length < 8) return;
    const found = rows.map((r) => r && garmentText(r, lib.pieces, t));
    const styles = rows.map((r) => (r ? fashionStyles(r) : []));
    const bar = node("div", "clothes-search"),
      input = node("input", ""),
      select = node("select", "");
    const none = node("p", "outfit-note", "No clothes match.");
    none.setAttribute("role", "status");
    input.type = "search";
    input.placeholder = t("Search clothes");
    input.setAttribute("aria-label", t("Search clothes"));
    select.setAttribute("aria-label", t("Clothing style"));
    select.add(new Option(t("All styles"), ""));
    if (rows.some((r) => r && adjustable(r, p.build)))
      select.add(new Option(t("Adjustable fit"), "*"));
    for (const style of new Set(Object.values(styles).flat()))
      select.add(new Option(t(style), style));
    input.value = root.dataset.clothesQuery || "";
    select.value = root.dataset.clothesStyle || "";
    // A style from another rack may not exist here.
    if (select.selectedIndex < 0) select.value = "";
    const apply = () => {
      let count = 0;
      rows.forEach((r, i) => {
        const show = r
          ? matches(found[i], input.value) &&
            (!select.value ||
              (select.value === "*" ? adjustable(r, p.build) : styles[i].includes(select.value)))
          : !input.value.trim() && !select.value;
        grid.children[i].hidden = !show;
        if (show) count++;
      });
      none.hidden = count > 0;
    };
    input.oninput = () => {
      root.dataset.clothesQuery = input.value;
      grid.scrollTop = 0;
      apply();
    };
    select.onchange = () => {
      root.dataset.clothesStyle = select.value;
      grid.scrollTop = 0;
      apply();
    };
    bar.append(input, select);
    grid.before(bar);
    grid.after(none);
    apply();
  }
  function garmentFit(row) {
    const controls = Object.entries(fashionControls(row, p.build));
    if (!controls.length) return;
    heading("Garment fit", cutName(row));
    const saved = p.fashion?.edits?.[row.id] ?? {};
    for (const [key, { min, max }] of controls) {
      const input = slider(
        fashionLabels[key],
        saved[key] ?? 0,
        min,
        (value) => change((q) => setFashion(q, row.id, key, value), "fashion." + row.id + "." + key),
        max,
      );
      input.ondblclick = () => change((q) => setFashion(q, row.id, key, 0));
    }
    const reset = node("button", "quiet wide", "Reset garment fit");
    reset.onclick = () =>
      change((q) => {
        if (q.fashion) delete q.fashion.edits[row.id];
        pruneFashion(q);
      });
    root.append(reset);
  }
  function rack(hair) {
    const tabs = hair ? styles : { ...clothes, Hats: "Hats", Earrings: "Earrings" },
      field = hair ? "locks" : "wear",
      defaultSlot = hair ? "AllHair" : "Tops";
    const shaved = hair && p.locks?.AllHair === bald;
    const slot = shaved && root.dataset[field] === "Base"
      ? defaultSlot : root.dataset[field] || defaultSlot;
    root.dataset[field] = slot;
    const chosen = p[field] || {};
    const row = node("div", "slot-tabs");
    const order = Object.entries(tabs).filter(([key]) => key !== "Onepiece");
    if (!hair) order.push(["Onepiece", tabs.Onepiece]);
    for (const [key, label] of order) {
      if (shaved && key === "Base") continue;
      if (
        key !== "Hats" &&
        key !== "Earrings" &&
        key !== defaultSlot &&
        !lib.pieces?.some((x) => x.slot === key)
      )
        continue;
      const b = node(
        "button",
        chosen[key] || (key === "Hats" && enabled(p.hat)) || (key === "Earrings" && enabled(p.earrings))
          ? "filled"
          : "",
        label,
      );
      b.setAttribute("aria-pressed", slot === key);
      b.onclick = () => {
        delete root.dataset.material;
        if (!hair && (key === "Hats" || slot === "Hats"))
          parts.cameraView?.(key === "Hats" ? "face" : "full");
        root.dataset[field] = key;
        root.scrollTop = 0;
        panel(root, tab, p, lib, parts, change, upload, tissue);
      };
      row.append(b);
    }
    root.append(row);
    if (slot === "Hats") {
      heading("Hats");
      traitPicker("hat");
      root.lastElementChild.classList.add("hat-grid");
      if (enabled(p.hat)) palette("hatColors", hatDefaults[p.hat], "Hat color", "Custom hat hex color");
      return;
    }
    if (slot === "Earrings") {
      heading("Earrings");
      traitPicker("earrings");
      return;
    }
    if (slot === "Onepiece")
      root.append(
        node(
          "p",
          "outfit-note",
          chosen.AccessoryWaist
            ? "Putting on an outfit will replace your top and bottom and remove your belt."
            : "Putting on an outfit will override your top and bottom choices.",
        ),
      );
    if (slot === "InnerTop" && p.build !== "Chibi") {
      const toggle = node("label", "skin-detail", "Nipples");
      const input = node("input", "");
      input.type = "checkbox";
      input.checked = !!p.nipples;
      input.onchange = () =>
        change((q) => {
          if (input.checked) q.nipples = true;
          else delete q.nipples;
        });
      toggle.append(input);
      root.append(toggle);
    }
    const entries = rackEntries(
      lib.pieces || [],
      slot,
      stock.body,
      chosen[slot],
    );
    let tiles = entries.map((x) => ({
      label: hair
        ? x.label
        : x.id === "InnerTop-003" && stock.body === "Male"
          ? "Ribbed tank"
          : cutName(x),
      id: x.id,
      value: x.id,
      img:
        "pieces/" +
        x.id +
        (x.id === "InnerTop-003" && stock.body === "Male" ? "-male" : "") +
        ".webp",
    }));
    // A rig supplies a hairstyle, but its bundled costume is only for
    // reopening legacy projects. The clothing rack uses fitted pieces.
    if (hair && slot === defaultSlot) {
      tiles.unshift(
        ...cast.map((m) => ({
          id: m.id,
          value: m.id,
          label: m.style,
          img: "pieces/" + m.id + ".webp",
        })),
      );
    }
    if (hair) tiles = hairRack(tiles, chosen[slot]);
    if (slot === "AllHair") tiles.unshift({ label: bald, value: bald });
    if (!hair || !["Front", "Back", "AllHair", "Base"].includes(slot)) {
      tiles.unshift({ label: "None", value: "" });
    }
    const selected =
      chosen[slot] ||
      (slot === "Base" ? defaultScalp : "") ||
      (hair && !chosen.Front && !chosen.Back && slot === defaultSlot
        ? p.style
        : "");
    heading(
      tabs[slot],
      tiles.find((x) => x.value === selected)?.label ||
        t("{count} options").replace("{count}", tiles.length),
    );
    if (hair) {
      const groups = [...new Set(tiles.map((x) => x.group).filter(Boolean))];
      if (groups.length > 1) {
        const filter = node("select", "hair-filter");
        filter.setAttribute("aria-label", t("Style group"));
        filter.add(
          new Option(
            t("All") + " · " + tiles.filter((x) => x.value).length,
            "",
          ),
        );
        for (const group of groups)
          filter.add(
            new Option(
              t(group) + " · " + tiles.filter((x) => x.group === group).length,
              group,
            ),
          );
        filter.value =
          root.dataset.groupSlot === slot ? root.dataset.hairGroup || "" : "";
        filter.onchange = () => {
          root.dataset.groupSlot = slot;
          root.dataset.hairGroup = filter.value;
          panel(root, tab, p, lib, parts, change, upload, tissue);
        };
        if (filter.value)
          tiles = tiles.filter((x) => !x.group || x.group === filter.value);
        root.lastElementChild.replaceChild(
          filter,
          root.lastElementChild.lastElementChild,
        );
      }
    }
    options(
      tiles,
      selected,
      (value) => {
        delete root.dataset.material;
        change((q) => {
          if (hair && findModel(value)) {
            q.locks = chosen.Base ? { Base: chosen.Base } : {};
            q.style = value;
          } else if (
            value ||
            chosen[slot] ||
            (!hair && slot === "Onepiece" && !Object.keys(chosen).length)
          )
            selectPiece(q, slot, value, lib.pieces);
        });
      },
      "looks rack",
    );
    const grid = root.lastElementChild;
    if (hair) {
      grid.classList.add("hair-rack");
      grid.dataset.group =
        root.dataset.groupSlot === slot ? root.dataset.hairGroup || "" : "";
      tiles.forEach((tile, i) => {
        if (!tile.group) return;
        const button = grid.children[i];
        button.append(node("strong", "hair-caption", tile.label));
        button.title = t(tile.group) + " · " + t(tile.label);
        button.dataset.group = tile.group;
      });
    } else {
      const byId = new Map(entries.map((item) => [item.id, item]));
      tiles.forEach((tile, i) => {
        const count = finishes(
          lib.pieces || [],
          byId.get(tile.value),
          stock.body,
        ).length;
        if (count > 1) {
          const badge = node("small", "finish-count");
          badge.textContent = count;
          badge.setAttribute("aria-hidden", "true");
          grid.children[i].append(badge);
        }
      });
      search(grid, tiles, byId, slot);
    }
    if (slot === "Shoes") {
      heading("Toenail polish");
      options(
        [
          { label: "None", value: "none" },
          ...colors([
            "#fff5eb",
            "#deaca2",
            "#ea6381",
            "#b91f39",
            "#630e30",
            "#c06541",
            "#dd9c38",
            "#26716a",
            "#384994",
            "#8a5099",
            "#251d27",
          ]),
        ],
        p.toenails || "none",
        (value) =>
          change((q) => {
            if (value === "none") delete q.toenails;
            else q.toenails = value;
          }),
      );
    }
    grid.dataset.slot = slot;
    if (
      lastRack?.dataset.slot === slot &&
      lastRack.dataset.group === grid.dataset.group
    )
      grid.scrollTop = oldScroll;
    else if (hair) {
      const active = grid.querySelector("[aria-pressed=true]");
      if (active && active.offsetTop > grid.clientHeight - active.offsetHeight)
        grid.scrollTop = active.offsetTop - active.offsetHeight;
    }
  }
  if (tab === "Shading" || tab === "Lighting") {
    const retro = p.build === "PS2" || (p.base === "import" && parts.ps2);
    const current =
      shadingFor(p) ?? (retro ? { ...presets.Anime, preset: "Anime" } : null);
    if (retro) heading("PS2 Style");
    else if (tab === "Shading") {
      const buttons = node("div", "shade-presets");
      for (const preset of Object.keys(presets)) {
        const b = node("button", "shade-card");
        b.dataset.preset = preset;
        b.append(node("i", "shade-orb"), node("span", "", preset));
        b.setAttribute("aria-pressed", current?.preset === preset);
        b.onclick = () =>
          change((q) => {
            // Keep the light fixed to make side-by-side style comparisons useful.
            const prev = shadingFor(q);
            q.shading = { preset };
            if (!prev) return;
            if (prev.lighting !== "Studio") q.shading.lighting = prev.lighting;
            for (const key of Object.keys(lightings[prev.lighting]))
              if (prev[key] !== lightings[prev.lighting][key])
                q.shading[key] = prev[key];
          });
        buttons.append(b);
      }
      root.append(buttons);
    }
    if (!retro && tab === "Shading" && p.base === "import") {
      const restore = node(
        "button",
        "quiet wide",
        current ? "Restore imported materials" : "Using imported materials",
      );
      restore.disabled = !current;
      restore.onclick = () => change((q) => delete q.shading);
      root.append(restore);
    }
    if (current || retro) {
      function row(key, scene = false) {
        const [title, min, max, suffix = "%"] = ranges[key] ?? energyRanges[key];
        const label = node("label", "range shade-range", title);
        const n = node("output", "");
        const slider = node("input", "");
        slider.type = "range";
        slider.min = min;
        slider.max = max;
        slider.value = current[key];
        slider.setAttribute("aria-label", t(title));
        const update = () => {
          n.textContent = slider.value + suffix;
          slider.setAttribute("aria-valuetext", n.textContent);
          slider.style.setProperty(
            "--pct",
            (100 * (Number(slider.value) - min)) / (max - min) + "%",
          );
        };
        update();
        slider.oninput = () => {
          update();
          change(
            (q) => {
              (q.shading ??= { preset: "Anime" })[key] = Number(slider.value);
            },
            (scene ? "light." : "shade.") + key,
          );
        };
        slider.ondblclick = () => {
          slider.value = (scene ? lightings[current.lighting] : presets[current.preset])[key];
          slider.oninput();
        };
        label.append(n, slider);
        root.append(label);
      }
      if (!retro && tab === "Shading") {
        heading("Shadow intensity");
        for (const key of ["skin", "hair", "clothing"]) row(key);
        if (!monochrome(current.preset)) {
          heading(
            "Shadow color",
            Object.keys(shadowColors).find(
              (k) => shadowColors[k] === current.color,
            ) ?? current.color,
          );
          options(
            Object.entries(shadowColors).map(([label, color]) => ({
              label,
              color,
              value: color,
            })),
            current.color,
            (color) =>
              change((q) => {
                (q.shading ??= { preset: "Anime" }).color = color;
              }),
            "swatches shade-colors",
          );
          row("warmth");
        }
        if (current.preset === "Noir") {
          heading("Color accent");
          options(
            Object.keys(accents).map((label) => ({ label, value: label })),
            current.accent,
            (accent) => change((q) => ((q.shading ??= { preset: "Noir" }).accent = accent)),
            "build-options",
          );
        }
        row("threshold");
        row("outline");
      }
      if (retro || tab === "Lighting") {
      heading(retro ? "Scene light" : "Style", "Preview only");
      if (!retro) {
        const looks = node("div", "light-looks");
        for (const [name, icon] of Object.entries({
          Studio: "spotlight",
          Warm: "flame",
          Cool: "snowflake",
          Classic: "contrast",
          Energy: "zap",
        })) {
          const b = node("button", "shade-card"),
            image = node("i", "");
          image.dataset.lucide = icon;
          b.append(image, node("span", "", name));
          b.setAttribute("aria-pressed", current.lighting === name);
          b.onclick = () => {
            if (current.lighting !== name)
              change((q) => chooseLight(q, name), "light.set." + name);
          };
          looks.append(b);
        }
        root.append(looks);
        if (current.lighting !== "Energy") heading("Key light");
      }
      if (current.lighting === "Energy") {
        const set = (values) =>
          change((q) => {
            Object.assign((q.shading ??= { preset: "Anime" }), values);
          }, "light.set." + Object.entries(values).join());
        const pair = (a, b) => a + " " + b;
        const active = pair(current.primary, current.secondary);
        heading(
          "Energy colors",
          Object.keys(energies).find((k) => pair(...energies[k]) === active) ??
            "Custom",
        );
        options(
          Object.entries(energies).map(([label, [a, b]]) => ({
            label,
            color: `linear-gradient(135deg, ${a} 35%, ${b} 65%)`,
            value: pair(a, b),
          })),
          active,
          (value) => {
            const [primary, secondary] = value.split(" ");
            set({ primary, secondary });
          },
          "swatches energy-colors",
        );
        const pickers = node("div", "energy-pickers");
        for (const [key, title] of [
          ["primary", "Primary"],
          ["secondary", "Secondary"],
        ]) {
          const label = node("label", "", title),
            input = node("input", "");
          input.type = "color";
          input.value = current[key];
          input.setAttribute("aria-label", t(title));
          input.onchange = () => set({ [key]: input.value });
          label.append(input);
          pickers.append(label);
        }
        root.append(pickers);
        for (const key of ["glow", "hairGlow", "eyeGlow"]) row(key, true);
        heading("Energy backdrop");
        options(
          Object.keys(backdrops).map((label) => ({ label, value: label })),
          current.backdrop,
          (backdrop) => set({ backdrop }),
          "choices light-backdrops",
        );
        heading("Key light");
      }
      for (const key of ["azimuth", "elevation", "intensity"]) row(key, true);
      }
    }
  } else if (tab === "Face" && parts.face) {
    if (stock && !lib.importOnly) {
      const section = root.dataset.detail || "features",
        tabs = node("div", "slot-tabs");
      for (const [key, label] of Object.entries({
        features: "Features",
        ears: "Ears",
        facePaint: "Face paint",
        facialHair: "Facial hair",
      })) {
        const b = node("button", enabled(p[key]) ? "filled" : "", label);
        b.setAttribute("aria-pressed", section === key);
        b.onclick = () => {
          root.dataset.detail = key;
          root.scrollTop = 0;
          panel(root, tab, p, lib, parts, change, upload, tissue);
        };
        tabs.append(b);
      }
      root.append(tabs);
      if (section !== "features") {
        traitPicker(section);
        if (section === "ears" && enabled(p.ears)) earPalette();
        root.scrollTop = scroll;
        return;
      }
    }
    if (!lib.importOnly) {
      heading("Iris style", p.iris || "Original");
      options(
        [
          { label: "Base", value: "" },
          ...irises.map((name) => ({
            value: name,
            label: name,
            img: "features/iris-" + name + ".png",
          })),
        ],
        p.iris,
        set("iris"),
        "patterns irises",
      );
    }
    heading("Eye color");
    options(colors(eyeTones), p.eyeColor, set("eyeColor"));
    sliders(["eyeSize", "spacing", "tilt"]);
    heading("Eyebrows");
    if (!lib.importOnly)
      options(
        brows.map((n) => ({
          value: n,
          label: t("Brow") + " " + n,
          img: "features/brow-" + n + ".png",
        })),
        p.brow,
        set("brow"),
        "patterns",
      );
    if (parts.brows) browPalette();
    sliders(["browHeight", "browAngle"]);
    heading("Face shape");
    sliders(["jaw", "chin", "cheeks", "nose", "noseWidth", "noseHeight", "mouth", "lips"]);
    if (p.tone && stock) {
      heading("Lip color");
      options(
        [
          { label: "Base", value: "" },
          ...colors([
            naturalLip,
            "#381f22",
            "#ad474b",
            "#c57068",
            "#b63151",
            "#dc6377",
            "#ea9777",
            "#d63929",
            "#a74372",
            "#803b66",
            "#6a3054",
          ]),
        ],
        p.lip,
        set("lip"),
      );
    }
    if (stock && !lib.importOnly) decalControls("face", "Face decal");
  } else if (tab === "Hair" && (stock || parts.hair)) {
    if (stock) rack(true);
    const shaved = p.locks?.AllHair === bald;
    if (!lib.importOnly && (!shaved || enabled(p.facialHair))) {
      heading("Hair color", p.hair || "Original");
      options(
        hairColors(lib.hair).map((x) => ({ ...x, value: x.label })),
        p.hair,
        set("hair"),
        "swatches hair-colors",
      );
    }
    if (stock && !shaved) {
      const tips = p.hairTips;
      colorPicker("Tip color", "Custom tip hex color", tips?.color, (color) =>
        change((q) => {
          if (color) q.hairTips = { ...q.hairTips, color };
          else delete q.hairTips;
        }),
      );
      if (tips)
        slider(
          "Tip start",
          tips.start ?? 45,
          0,
          (value) => change((q) => (q.hairTips.start = value), "hairTips.start"),
          90,
        );
    }
    if (parts.face && !shaved) sliders(groups.Hair);
  } else if (tab === "Body" && (parts.skin || (parts.face && parts.body))) {
    if (stock) {
      heading("Style");
      options(
        builds.map((value) => ({ value, label: buildLabel(value) })),
        p.build ?? "Hoyo-like",
        set("build"),
        "build-options",
      );
    }
    const sculptEnabled =
      stock && usesSculpt(p.build) && parts.face && parts.body;
    if (sculptEnabled) {
      const sculpt = sculptSettings(stock.body, p.sculpt);
      heading("Physique");
      const grid = node("div", "physique-grid");
      for (const preset of Object.keys(physiques[stock.body])) {
        const btn = node("button", "physique");
        btn.setAttribute("aria-pressed", preset === sculpt.preset);
        const img = node("img", "");
        img.alt = "";
        img.onerror = () => img.remove();
        img.src =
          "./library/models/sculpt-" + stock.body + "-" + preset + ".webp";
        btn.append(img, node("span", "", preset));
        btn.onclick = () =>
          change((q) => (q.sculpt = { preset }), "sculpt.preset");
        grid.append(btn);
      }
      root.append(grid);
      for (const [group, keys] of Object.entries(sculptGroups(stock.body))) {
        heading(group);
        sliders(
          keys.filter((k) => !patterns[k]),
          sculpt,
        );
        for (const key of keys.filter((k) => patterns[k])) {
          const { lines, base, choices } = patterns[key];
          options(
            Object.entries(choices).map(([label, value]) => ({ label, value })),
            sculpt.values[key] ?? base,
            (value) =>
              change((q) => {
                q.sculpt ??= { preset: sculpt.preset };
                q.sculpt.values = { ...q.sculpt.values, [key]: value };
                // A pattern only shows once its muscles have lines.
                q.sculpt.values[lines] ||= 70;
              }),
            "build-options",
          );
        }
      }
    }
    if (sculptEnabled) tissueControls();
    if (parts.skin && !lib.importOnly) {
      const selected = skinFor(lib, p.tone);
      heading("Skin tone", selected?.label || "Original");
      const palette = node("select", "wide");
      palette.setAttribute("aria-label", t("Skin palette"));
      palette.add(new Option(t("Human"), "human"));
      if (lib.skins[7]) palette.add(new Option(t("Fantasy"), "fantasy"));
      palette.value = selected?.fantasy && !selected.human ? "fantasy" : "human";
      const tones = node("div", "tone-tiles");
      root.append(palette, tones);
      palette.onchange = () => {
        tones.replaceChildren();
        options(
          palette.value === "fantasy"
            ? fantasyTones
            : [
                ...lib.skins.map((x, i) => ({ ...x, value: i + 1 })),
                ...(lib.skins[7] ? deepTones : []),
              ],
          p.tone,
          set("tone"),
          "swatches",
          tones,
        );
      };
      palette.onchange();
    }
    if (stock && !lib.importOnly) decalControls("body", "Body decal");
    if (stock && !lib.importOnly) marksControls();
    if (!sculptEnabled && parts.face && parts.body) {
      heading("Proportions");
      sliders(groups.Body);
    }
    if (stock && !lib.importOnly) {
      heading("Held in right hand");
      traitPicker("weapon");
      heading("Held in left hand");
      traitPicker("offhand");
      heading("Wings");
      traitPicker("wings", wingTabs());
      if (enabled(p.wings)) {
        palette(
          "wingColors",
          wingDefaults[p.wings],
          "Wing color",
          "Custom wing hex color",
        );
        heading("Rest pose");
        options(
          Object.entries(wingPoses).map(([value, label]) => ({
            value,
            label,
          })),
          p.wingPose ?? "open",
          (value) =>
            change((q) => {
              if (value === "open") delete q.wingPose;
              else q.wingPose = value;
            }),
          "build-options",
        );
      }
    }
  } else if (tab === "Clothes") {
    if (stock) rack(false);
    const slot = root.dataset.wear;
    if (slot === "Earrings" || slot === "Hats") return;
    const selected = stock && lib.pieces?.find((r) => r.id === p.wear?.[slot]);
    const variants = finishes(lib.pieces || [], selected, stock?.body);
    if (variants.length > 1) {
      heading("Material", garmentName(selected));
      options(
        variants.map((r) => ({
          value: r.id,
          label: garmentName(r),
          img: "pieces/" + r.id + ".webp",
        })),
        selected.id,
        (id) => {
          delete root.dataset.material;
          if (id !== selected.id)
            change((q) => selectPiece(q, slot, id, lib.pieces));
        },
        "finish-options",
      );
    }
    if (selected) garmentFit(selected);
    if (
      stock &&
      (parts.build !== p.build ||
        parts.outfit !== p.outfit ||
        parts.wear !== JSON.stringify(p.wear))
    ) {
      heading("Loading materials…");
      return;
    }
    const fitted =
      stock && (p.outfit === "none" || Object.keys(p.wear || {}).length);
    const materials = (
      stock || parts.garments.length ? parts.garments : parts.all
    ).map((m) => {
      const i = stock ? (m.originalIndex ?? m.i) : m.i;
      return {
        label: materialTitle({ ...m, i }, p.outfit),
        slot: m.fabric?.slot,
        key: (stock && m.fabric?.key) || String(i),
        index: String(i),
      };
    });
    if (fitted)
      materials.push(
        ...activeMaterials(p, lib.pieces || [])
          .filter((m) => m.layer && !materials.some((v) => v.key === m.key))
          .map((m) =>
            stock.body === "Male" && m.key === "InnerTop-003.layer"
              ? { ...m, label: "Ribbed tank" }
              : m,
          ),
      );
    if (!materials.length) return;
    const order = Object.keys(clothes);
    materials.sort((a, b) => order.indexOf(a.slot) - order.indexOf(b.slot));
    let current;
    const chooseMaterial = (key) => {
      root.dataset.material = key;
      panel(root, tab, p, lib, parts, change, upload, tissue);
    };
    if (fitted && selected?.dyes?.length) {
      const channels = dyeOptions(selected).map((d) => {
        const m = materials.find((x) => x.key === d.key);
        return { ...m, ...d, label: t(d.label) };
      });
      const targets = materials.filter((m) => m.slot === slot);
      if (channels.length > 1 && targets.length)
        channels.unshift({
          ...targets[0],
          key: "all/" + selected.id,
          label: t("All"),
          all: targets,
        });
      current =
        channels.find((m) => m.key === root.dataset.material) ?? channels[0];
      if (channels.length > 1) {
        const strip = node("div", "dye-tabs");
        for (const m of channels.slice(0, 4)) {
          const button = node("button", "", m.label);
          const base =
            selected.zone && m.key.startsWith(selected.zone.key + ".")
              ? p.tints[selected.zone.key]
              : null;
          if (m.all) button.className = "dye-all";
          button.style.setProperty(
            "--sample",
            p.tints[m.key] ?? p.tints[m.index] ?? base ?? m.color ?? "#888888",
          );
          button.setAttribute("aria-pressed", String(m === current));
          button.title =
            materials.find((x) => x.key === m.key)?.label ?? m.label;
          button.onclick = () => chooseMaterial(m.key);
          strip.append(button);
        }
        root.append(strip);
      }
      if (channels.length > 4) {
        const extra = node("select", "material surface-picker");
        extra.setAttribute("aria-label", t("Surface"));
        for (const entry of channels)
          extra.add(new Option(entry.label, entry.key));
        extra.value = current.key;
        extra.onchange = () => chooseMaterial(extra.value);
        root.append(extra);
      }
    } else {
      if (fitted && !selected) return;
      heading("Material");
      const select = node("select", "material");
      select.setAttribute("aria-label", t("Material"));
      const duplicates = new Map();
      for (const { key, label } of materials) {
        const n = (duplicates.get(label) || 0) + 1;
        duplicates.set(label, n);
        select.add(
          new Option(t(label) + (n === 1 ? "" : " · " + t("Variant") + " " + n), key),
        );
      }
      current =
        materials.find((m) => m.key === root.dataset.material) ??
        materials.find((m) => m.slot === slot) ??
        materials[0];
      select.value = current.key;
      select.onchange = () => chooseMaterial(select.value);
      root.append(select);
    }
    const { key: i, index } = current.all?.[0] ?? current;
    const first = p.tints[i] ?? p.tints[index];
    const tint =
      current.all &&
      (current.all.some(
        (m) => (p.tints[m.key] ?? p.tints[m.index]) !== first,
      ) ||
        selected.dyes.some(
          (d) => d.key.split(".").length > 2 && p.tints[d.key],
        ))
        ? undefined
        : first;
    const texture = p.textures[i] ?? p.textures[index];
    const applyTint = (value) =>
      change((q) => {
        if (current.all) return tintAll(q, selected, current.all, value);
        if (index) delete q.tints[index];
        if (value) q.tints[i] = value;
        else delete q.tints[i];
      });
    colorPicker("Fabric color", "Custom fabric hex color", tint, applyTint);
    if (current.all?.length > 1) return;
    const button = node(
      "button",
      "outline wide",
      texture ? "Replace custom PNG" : "Apply PNG texture",
    );
    button.onclick = () => upload(i, index);
    root.append(button);
    if (texture) {
      const remove = node("button", "quiet wide", "Restore original texture");
      remove.onclick = () =>
        change((q) => {
          delete q.textures[i];
          if (index) delete q.textures[index];
        });
      root.append(remove);
    }
    decalControls(i, "Decal");
  } else
    root.append(
      node(
        "p",
        "",
        "This VRM uses a different material layout. Open Clothes to edit its available textures.",
      ),
    );
  root.scrollTop = scroll;
}
