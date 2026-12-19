import { brows, features, findModel, irises } from "../catalog.js";
import { fromZero, patterns, physiques, sculptGroups } from "../physiques.js";
import { lightings, presets, ranges } from "../shading.js";
import { traits } from "../traits.js";
import { finiteRange } from "../schema/numeric.js";
import { cloneShared } from "../state/history.js";

const blocked = new Set(["__proto__", "prototype", "constructor"]);
// null removes an optional setting.
const optional = (check) => (v) => (v === null ? undefined : check(v));
const oneOf = (list, name) => (v) => {
  if (!list.includes(v)) throw Error(name + ": expected one of " + list.join(", "));
  return v;
};
const range = (min, max, name) => (v) => finiteRange(v, min, max, name);
const color = (name) => (v) => {
  if (typeof v !== "string" || !/^#[\da-f]{6}$/i.test(v)) throw Error(name + ": expected #RRGGBB");
  return v;
};

// Every path an edit may touch, with the check for its value. Source models,
// textures and clothing slots are deliberately not here.
export function recipePolicies(recipe, lib) {
  const stock = findModel(recipe.base);
  const policies = {
    name(v) {
      if (typeof v !== "string" || !v.trim() || v.length > 70)
        throw Error("name: expected 1 to 70 characters");
      return v;
    },
    "shading.preset": oneOf(Object.keys(presets), "shading.preset"),
    "shading.lighting": optional(oneOf(Object.keys(lightings), "shading.lighting")),
  };
  for (const [k, [, min, max]] of Object.entries(ranges))
    policies["shading." + k] = optional(range(min, max, "shading." + k));
  for (const k of Object.keys(features))
    policies["values." + k] = optional(range(-100, 100, "values." + k));
  for (const i of Object.keys(recipe.tints ?? {})) policies["tints." + i] = optional(color("tints." + i));
  if (!stock) return policies;
  Object.assign(policies, {
    tone: (v) => finiteRange(v, 1, 300, "tone"),
    hair: oneOf(lib.hair.map((h) => h.label), "hair"),
    iris: oneOf(["", ...irises], "iris"),
    brow: oneOf([0, ...brows], "brow"),
    eyeColor: color("eyeColor"),
    lip: color("lip"),
    browColor: (v) => (v === "hair" || v === "" ? v : color("browColor")(v)),
    "hairTips.color": color("hairTips.color"),
    "hairTips.start": optional(range(0, 90, "hairTips.start")),
    hairTips: optional(() => {
      throw Error("hairTips: set hairTips.color, or null to remove");
    }),
    "sculpt.preset": oneOf(Object.keys(physiques[stock.body]), "sculpt.preset"),
  });
  for (const k of Object.values(sculptGroups(stock.body)).flat()) {
    const path = "sculpt.values." + k;
    policies[path] = optional(
      patterns[k]
        ? oneOf(Object.values(patterns[k].choices), path)
        : range(fromZero.includes(k) ? 0 : -100, 100, path),
    );
  }
  for (const k of Object.keys(traits))
    policies[k] = optional(oneOf(["none", ...Object.keys(traits[k])], k));
  return policies;
}

// Apply { path, value } edits to a copy. Nothing changes unless all of them
// pass and the finished recipe is valid.
export function applyRecipePatch(recipe, operations, policies, validate) {
  if (!Array.isArray(operations) || !operations.length || operations.length > 128)
    throw Error("Supply 1 to 128 operations.");
  const next = cloneShared(recipe);
  for (const op of operations) {
    const path = op?.path;
    if (typeof path !== "string" || !Object.hasOwn(policies, path))
      throw Error("This setting cannot be edited here: " + path);
    const keys = path.split(".");
    // A tint key holds dots of its own.
    if (keys[0] === "tints") keys.splice(1, keys.length, path.slice(6));
    if (keys.some((k) => blocked.has(k))) throw Error("Unsafe path");
    const value = policies[path](op.value);
    let parent = next;
    for (const key of keys.slice(0, -1)) {
      if (!Object.hasOwn(parent, key)) {
        if (value === undefined) break;
        parent[key] = {};
      }
      parent = parent[key];
      if (!parent || typeof parent !== "object") throw Error("Cannot edit " + path);
    }
    if (value === undefined) delete parent[keys.at(-1)];
    else parent[keys.at(-1)] = value;
  }
  validate(next);
  return next;
}

// What changed, for showing before or after an edit.
export function recipeDiff(before, after, prefix = "") {
  const rows = [];
  for (const key of new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])) {
    const a = before?.[key],
      b = after?.[key],
      path = prefix + key;
    if (a && b && typeof a === "object" && typeof b === "object") rows.push(...recipeDiff(a, b, path + "."));
    else if (a !== b) rows.push({ path, before: short(a), after: short(b) });
  }
  return rows;
}
const short = (v) => (typeof v === "string" && v.length > 80 ? v.length + " characters" : (v ?? null));
