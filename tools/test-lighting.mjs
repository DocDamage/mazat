import { test } from "node:test";
import assert from "node:assert/strict";
import { clothFinish } from "../src/cloth.js";
import { deepTones, fantasyTones, skinFor } from "../src/catalog.js";
import {
  backdrops,
  chooseLight,
  energies,
  lightings,
  shadingFor,
} from "../src/shading.js";
import { studioLights } from "../src/integration/loader.mjs";

test("every light loads, switches and leaves no settings behind", () => {
  const p = { shading: { preset: "Hoyo", skin: 20 } };
  for (const name of [...Object.keys(lightings), "Studio"]) {
    chooseLight(p, name);
    assert.equal(shadingFor(p).lighting, name);
    assert.equal(shadingFor(p).skin, 20);
    assert.ok(studioLights(shadingFor(p))[1].isDirectionalLight);
  }
  assert.deepEqual(p.shading, { preset: "Hoyo", skin: 20 });
  assert.equal(shadingFor({ build: "PS2" }).lighting, "Classic");
});
test("energy settings are checked and reset with their light", () => {
  for (const [primary, secondary] of Object.values(energies))
    for (const backdrop of Object.keys(backdrops)) {
      const p = {
        shading: {
          lighting: "Energy",
          primary,
          secondary,
          backdrop,
          glow: 150,
        },
      };
      assert.equal(shadingFor(p).glow, 150);
      chooseLight(p, "Energy");
      assert.deepEqual(p.shading, { lighting: "Energy" });
    }
  for (const bad of [
    { primary: "red" },
    { backdrop: "toString" },
    { glow: 500 },
    { eyeGlow: "1" },
    { lighting: "Neon" },
  ])
    assert.throws(() => shadingFor({ shading: bad }));
});
test("garment names choose fabric, leather, satin or metal", () => {
  for (const [name, finish] of [
    ["Tops · Light grey tee _CLOTH", "fabric"],
    ["Tops · Studded biker jacket _CLOTH", "leather"],
    ["Shoes · Triple buckle boots · Buckles _CLOTH", "metal"],
    ["Shoes · Triple buckle boots · Boots _CLOTH", "leather"],
    ["Necklaces · Black satin bow _CLOTH", "satin"],
    ["Tops · Cropped bow blouse · Shirt _CLOTH", "fabric"],
  ])
    assert.equal(clothFinish(name), finish, name);
});
test("deep skin tones resolve as human and keep their own ids", () => {
  const lib = { skins: Array.from({ length: 30 }, () => ({})) };
  for (const { value, color } of deepTones) {
    assert.ok(value > 30 && !fantasyTones.some((x) => x.value === value));
    const skin = skinFor(lib, value);
    assert.ok(skin.human && skin.color === color);
  }
});
