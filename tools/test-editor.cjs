// Exercise the same import, edit, save and integration paths on preview and Pages.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { createHash } = require("node:crypto");
const { unzipSync } = require("fflate");

module.exports = async function testEditor(page, root) {
  const { readAvatar } = await import("../src/avatar.js");
  const ready = () => page.waitForSelector("#export:enabled");
  const download = async (selector) => {
    const [file] = await Promise.all([page.waitForEvent("download"), page.click(selector)]);
    return {
      name: file.suggestedFilename(),
      buffer: fs.readFileSync(await file.path()),
      mimeType: "application/octet-stream",
    };
  };
  const open = async (file) => {
    await page.setInputFiles("#file", file);
    await ready();
  };
  const color = page.locator(".fabric-hex");
  const tab = (name) => page.click('[data-tab="' + name + '"]');
  const input = page.locator("#name");
  const sample = async (name) => {
    await page.click("#try-sample");
    await page.locator("#sample-row").getByText(name, {exact:true}).click();
    await ready();
    assert.equal(await input.inputValue(), name);
    assert.equal(await page.locator("#heading").innerText(), "Clothes");
    assert.deepEqual(await page.locator("#categories button:visible").evaluateAll(items => items.map(b => b.dataset.tab)),
      ["Clothes", "Shading", "Motion", "Pets", "Mounts", "Structures"]);
  };
  await page.waitForSelector("#try-sample");
  for (const name of ["bad.vrm", "bad.avatar.json"]) {
    await page.setInputFiles("#file", {name, buffer: Buffer.from("invalid"), mimeType:"application/octet-stream"});
    await page.waitForSelector("#notice:not([hidden])");
    assert(await page.isVisible("#landing"));
    await page.reload();
    await page.waitForSelector("#try-sample");
  }
  for (const name of ["Rio", "Luna"]) {
    await sample(name);
    await page.click("#home");
  }
  await sample("Sol");
  await page.screenshot({path:"exports/studio.png", animations:"disabled"});
  for (const [width,height] of [[320,568],[390,844],[568,320],[844,390],[768,1024]]) {
    await page.setViewportSize({width,height});
    const layout = await page.evaluate(() => {
      const rect = selector => document.querySelector(selector).getBoundingClientRect();
      return document.documentElement.scrollWidth <= innerWidth &&
        rect("#workspace aside").bottom <= innerHeight &&
        rect(".backgrounds").right < rect(".tools").left &&
        rect("canvas").height > 100;
    });
    assert(layout, "Editor overflow at " + width + "x" + height);
  }
  await page.setViewportSize({width:1366,height:768});
  // Verify that a dark input background cannot swallow the light theme's text.
  for (const colorScheme of ["dark", "light"]) {
    await page.emulateMedia({colorScheme, reducedMotion:"reduce"});
    await page.waitForSelector('html[data-theme="' + colorScheme + '"]');
    const contrast = await color.evaluate(el => {
      const style = getComputedStyle(el);
      const luminance = rgb => rgb.match(/\d+/g).slice(0,3).reduce((sum, value, i) => {
        const x = Number(value) / 255;
        return sum + [0.2126,0.7152,0.0722][i] *
          (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
      }, 0);
      const a = luminance(style.color), b = luminance(style.backgroundColor);
      return (Math.max(a,b) + 0.05) / (Math.min(a,b) + 0.05);
    });
    assert(contrast >= 4.5, colorScheme + " hex input contrast " + contrast);
  }
  await page.click("#pose");
  await page.click("#pose");
  await page.click('#camera [data-camera="face"]');
  await page.click("#reset-view");
  await color.fill("xyz");
  await color.press("Enter");
  assert(await color.evaluate(el => !el.validity.valid));
  await color.fill("159591");
  await color.press("Enter");
  await ready();
  assert.equal(await color.inputValue(), "#159591");
  await page.click("#undo");
  await ready();
  assert.equal(await color.inputValue(), "");
  await page.click("#redo");
  await ready();
  assert.equal(await color.inputValue(), "#159591");
  await tab("Shading");
  const { presets } = await import("../src/shading.js");
  for (const preset of [...Object.keys(presets).filter(key => key !== "Hoyo"), "Hoyo"]) {
    await page.click('[data-preset="' + preset + '"]');
    await ready();
    assert.equal(await page.locator(".shade-card[aria-pressed=true]").getAttribute("data-preset"), preset);
  }
  await page.click('.backgrounds [data-bg="night"]');
  await input.fill("Lagoon");
  const saved = await download("#save");
  assert.equal(saved.name, "Lagoon.avatar.json");
  const project = JSON.parse(saved.buffer);
  assert.equal(project.tints[0], "#159591");
  assert.equal(project.shading.preset, "Hoyo");
  const exported = await download("#export");
  assert.equal(exported.name, "Lagoon.vrm");
  const {doc} = readAvatar(exported.buffer);
  assert.equal(doc.extensions.VRMC_vrm.meta.name, "Lagoon");
  assert(doc.extensions.VRMC_vrm.humanoid.humanBones.head);
  assert.equal(doc.asset.extras.mazatStyle, "Hoyo");
  assert(doc.materials[0].extensions.VRMC_materials_mtoon);
  await page.click("#home");
  await page.locator("#saved .recent-card").first().click();
  await ready();
  assert.equal(await color.inputValue(), "#159591");
  await page.click("#home");
  await page.click("#saved .remove-recent");
  await page.click("#confirm-remove");
  await page.waitForSelector("#recent", {state:"hidden"});
  await open(saved);
  assert.equal(await color.inputValue(), "#159591");
  await page.click("#home");
  await open(exported);
  assert.equal(await input.inputValue(), "Lagoon");
  await page.click("#home");
  console.log("Sample edits, undo/redo, saved projects, recents and VRM round trip passed");

  await page.click("#integrate");
  await page.setInputFiles("#engine-files", exported);
  for (const [engine, script] of Object.entries({
    godot:"godot.gd", unity:"MazatVerify.cs", unreal:"unreal.py", three:"loader.mjs",
  })) {
    await page.click('[data-engine="' + engine + '"]');
    const kit = await download("#integration [type=submit]");
    const files = unzipSync(kit.buffer);
    const manifest = JSON.parse(new TextDecoder().decode(files["manifest.json"]));
    assert.equal(manifest.engine, engine);
    assert.equal(manifest.models.length, 1);
    const {id, sha256} = manifest.models[0];
    assert(files[script] && files["README.md"] && files["integrate.py"]);
    assert(files["references/" + id + ".png"].length > 1000);
    assert(exported.buffer.equals(files["models/" + id + ".vrm"]));
    assert.equal(sha256, createHash("sha256").update(exported.buffer).digest("hex"));
    assert((await page.locator(".handoff textarea").inputValue()).includes(kit.name));
    console.log(engine, "kit passed");
  }
  await page.keyboard.press("Escape");
};
