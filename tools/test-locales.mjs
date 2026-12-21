import hairstyles from "../src/hairstyles.json" with { type: "json" };
import { fabrics } from "../src/wardrobe.js";
import { languages, resolveLanguage } from "../src/languages.js";
import { readFile, readdir } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";

test("every supported translation has matching keys and placeholders", async () => {
  const names = Object.keys(languages).filter((tag) => tag !== "en");
  const files = await readdir(new URL("../src/locales/", import.meta.url));
  assert.deepEqual(files.filter((s) => s.endsWith(".json")).sort(), names.map((id) => id + ".json").sort());
  const tokens = (s) => (s.match(/\{\w+\}/g) || []).sort();
  let keys;
  for (const locale of names) {
    const file = new URL("../src/locales/" + locale + ".json", import.meta.url);
    const table = JSON.parse(await readFile(file, "utf8"));
    keys ??= Object.keys(table).sort();
    assert.deepEqual(Object.keys(table).sort(), keys, locale);
    for (const key of keys) {
      assert.ok(table[key].trim(), locale + " missing " + key);
      assert.deepEqual(tokens(table[key]), tokens(key), locale + " " + key);
    }
    for (const key of [
      ...Object.keys(fabrics),
      ...Object.values(hairstyles.AllHair).flatMap(Object.keys),
      "Settings",
      "Primary",
      "Secondary",
      "Tertiary",
      "All",
      "Surface",
      "Skin palette",
      "Human",
      "Fantasy",
      "Coming soon",
      "Home carousel",
      "New character",
      "Export VRM",
      "Integrate with agent",
      "Get integration kit",
    ])
      assert.ok(Object.hasOwn(table, key), key);
  }
});

test("browser language order, legacy codes, fallback and regional variants", () => {
  for (const tag of Object.keys(languages)) assert.equal(resolveLanguage([tag]), tag);
  for (const [tag, expected] of Object.entries({
    "pt": "pt-BR", "PT_br": "pt-BR", "pt-PT": "pt-BR", "id-ID": "id",
    "in-ID": "id", "hi-IN": "hi", "ar-EG": "ar", "ar-SA": "ar",
    "zh-TW": "zh-Hant", "zh-HK": "zh-Hant", "zh-MO": "zh-Hant",
    "zh-Hant-CN": "zh-Hant", "zh-Hans-TW": "zh-Hans", "zh": "zh-Hans",
    "zh-CN": "zh-Hans", "zh-SG": "zh-Hans", "zh-hant-hk-u-nu-latn": "zh-Hant"
  })) assert.equal(resolveLanguage([tag]), expected, tag);
  assert.equal(resolveLanguage(["", null, "?", "fr-FR", "pt-BR", "en-US"]), "pt-BR");
  assert.equal(resolveLanguage(["en-GB", "id"]), "en");
  assert.equal(resolveLanguage([], "pt-BR"), "pt-BR");
  assert.equal(resolveLanguage(undefined, "ar-MA"), "ar");
  assert.equal(resolveLanguage(["fr", "de"]), "en");
});
