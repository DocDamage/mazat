const assert = require("node:assert/strict");
const fs = require("node:fs");

module.exports = async function testLibrary(page) {
  const { templates, fromTemplate } = await import("../src/templates.js");
  const { readAvatar } = await import("../src/avatar.js");
  // PS2 has its own light, so it has no Lighting tab.
  const ready = async (build) => {
    await page.waitForSelector("#export:enabled", {timeout: 90000});
    const tabs = ["Face", "Hair", "Body", "Clothes", "Shading", ...(build === "PS2" ? [] : ["Lighting"]), "Motion", "Pets", "Mounts", "Structures"];
    assert.deepEqual(await page.locator("#categories button:visible").evaluateAll(items => items.map(b => b.dataset.tab)), tabs);
  };
  const exportModel = async (style) => {
    const [file] = await Promise.all([page.waitForEvent("download"), page.click("#export")]);
    const {doc} = readAvatar(fs.readFileSync(await file.path()));
    assert(doc.extensions.VRMC_vrm.humanoid.humanBones.head);
    assert(doc.materials.some(m => m.extensions?.VRMC_materials_mtoon));
    if (style === "PS2" || style === "Chibi") assert.equal(doc.asset.extras.mazatBuild, style);
    return file.suggestedFilename();
  };

  await page.waitForSelector("#gallery .card");
  assert.equal(await page.locator("#gallery .card").count(), templates.length);
  assert.equal(await page.innerText("#app-version"), "v " + require("../package.json").version);
  await page.locator("#gallery img").evaluateAll(images => Promise.all(images.map(img => img.decode())));
  await page.screenshot({path:"exports/character-home.png",fullPage:true,animations:"disabled"});

  for (const [index, t] of templates.entries()) {
    await page.locator("#gallery .card").nth(index).click();
    const recipe = fromTemplate(t.id);
    await ready(recipe.build);
    assert.equal(await page.inputValue("#name"), recipe.name);
    assert.equal(await exportModel(recipe.build), recipe.name + ".vrm");
    console.log("Exported", t.name, recipe.build);
    await page.click("#home");
  }
  for (const style of ["chibi","sculpt","ps2"]) {
    for (let body = 0; body < 2; body++) {
      await page.click("#create");
      await page.click("#" + style);
      await page.locator("#starters .card").nth(body).click();
      await ready(style === "ps2" ? "PS2" : style);
      if (style !== "chibi")
        assert.equal(await page.locator(".physique[aria-pressed=true]").innerText(),"Athletic");
      await page.click("#home");
    }
  }
  console.log("All six starters loaded");

  await page.locator("#gallery .card").first().click();
  await ready();
  for (const [tab,index] of [["Hair",2],["Clothes",1]]) {
    await page.click('[data-tab="'+tab+'"]');
    const btn = page.locator('.rack button[aria-pressed=false]:has(img)').nth(index);
    await btn.click();
    await ready();
  }
  await page.locator(".slot-tabs").getByRole("button", {name:"Hats"}).click();
  await page.locator(".hat-grid").getByRole("button", {name:"Feather beret"}).click();
  await ready();
  await page.locator(".dye-tabs").getByRole("button", {name:"Secondary"}).click();
  const trim = page.getByLabel("Custom hat hex color");
  await trim.fill("#342a65");
  await trim.press("Enter");
  await ready();
  await page.click('[data-tab="Face"]');
  const brows = page.locator(".brow-colors");
  const hex = brows.locator("input");
  await brows.getByRole("button", {name:"Match hair"}).click();
  await ready();
  assert.equal(await brows.locator("[aria-pressed=true]").innerText(), "Match hair");
  await brows.getByRole("button", {name:"Dark Brown", exact:true}).click();
  await ready();
  assert.equal(await hex.inputValue(), "#4d2f1c");
  await hex.fill("A26439");
  await hex.press("Enter");
  await ready();
  await page.click("#reset");
  await ready();
  assert.equal(await hex.inputValue(), "");
  await page.click("#undo");
  await ready();
  assert.equal(await hex.inputValue(), "#a26439");
  const [save] = await Promise.all([page.waitForEvent("download"),page.click("#save")]);
  const buffer = fs.readFileSync(await save.path());
  const project = JSON.parse(buffer);
  assert.equal(project.hat, "beret");
  assert.equal(project.hatColors.secondary, "#342a65");
  assert.equal(project.browColor, "#a26439");
  assert.notDeepEqual(project.locks,fromTemplate("mika").locks);
  assert.notDeepEqual(project.wear,fromTemplate("mika").wear);
  await page.click("#home");
  await page.setInputFiles("#file", { name:save.suggestedFilename(),buffer,mimeType:"application/json" });
  await ready();
  await page.click('[data-tab="Face"]');
  assert.equal(await hex.inputValue(), "#a26439");
  await page.click('[data-tab="Clothes"]');
  await page.locator(".slot-tabs").getByRole("button", {name:"Hats"}).click();
  await page.locator(".dye-tabs").getByRole("button", {name:"Secondary"}).click();
  assert.equal(await trim.inputValue(), "#342a65");
  await exportModel("Sculpt");
  await page.click("#home");
  await page.click("#saved .remove-recent");
  await page.click("#confirm-remove");
  await page.waitForSelector("#recent", {state:"hidden"});
  await page.locator("#gallery .card").first().click();
  await ready();
  await page.click('[data-tab="Body"]');
  await page.locator('[aria-label="Leg length"]').fill("40");
  await page.waitForTimeout(300);
  await ready();
  await page.click("#formats");
  const [glb] = await Promise.all([page.waitForEvent("download"), page.click("#export-glb")]);
  const { readGlb } = await import("../src/avatar.js");
  const { doc } = readGlb(fs.readFileSync(await glb.path()));
  assert(!doc.extensions && doc.asset.extras.vrmLicense && doc.skins.length);
  const [views] = await Promise.all([page.waitForEvent("download"), page.click("#export-views")]);
  const { unzipSync } = await import("fflate");
  assert.equal(Object.keys(unzipSync(fs.readFileSync(await views.path()))).length, 8);
  await page.keyboard.press("Escape");
  // Leave without saving, as a closed tab would.
  await page.waitForTimeout(1800);
  const leave = (d) => d.accept();
  page.on("dialog", leave);
  await page.reload();
  page.off("dialog", leave);
  await page.locator("#drafts .draft button").first().click();
  await ready();
  assert.equal(await page.locator('[aria-label="Leg length"]').inputValue(), "40");
  await page.click("#home");
  await page.click("#discard");
  await page.waitForSelector("#recovery", {state:"hidden"});
  console.log("GLB, turnaround and draft recovery passed");
  console.log("Hair, hats, wardrobe and brow edits, project reopen and export passed");
};
