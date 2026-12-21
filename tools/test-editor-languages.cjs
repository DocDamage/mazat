// Run after npm run build with Playwright and Chrome available, like test-site.cjs.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");

async function check(browser, root) {
  const page = await browser.newPage({
    locale: "pt-BR",
    reducedMotion: "reduce",
    viewport: { width: 1366, height: 768 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const language = async (expected) => {
    const html = page.locator("html");
    assert.equal(await html.getAttribute("lang"), expected);
    assert.equal(await html.getAttribute("dir"), expected === "ar" ? "rtl" : "ltr");
    const { Settings } = require("../src/locales/" + expected + ".json");
    assert.equal(await page.locator("#settings").getAttribute("aria-label"), Settings);
  };
  const choose = async (tag) => {
    await page.click("#settings");
    await page.selectOption("#language", tag);
    await page.click("#dismiss");
  };
  const browserLanguages = (tags) => page.evaluate((values) => {
    Object.defineProperty(navigator, "languages", { configurable: true, value: values });
    window.dispatchEvent(new Event("languagechange"));
  }, tags);
  await page.goto(root);
  await page.waitForSelector("#gallery button");
  await language("pt-BR");
  await browserLanguages(["fr", "zh-HK", "en"]);
  await language("zh-Hant");
  await choose("ar");
  await browserLanguages(["hi-IN"]);
  await language("ar");
  await page.reload();
  await page.waitForSelector("#gallery button");
  await language("ar");
  await page.click("#create");
  await page.click("#sculpt");
  await page.click("#starters button:last-child");
  await page.waitForSelector("#export:enabled", { timeout: 60000 });
  await page.fill("#name", "رائد 01");
  await page.locator("#name").blur();
  await page.waitForSelector("#save:enabled");
  await page.click("[data-tab=Shading]");
  assert(await page.evaluate(() => {
    const x = (s) => document.querySelector(s).getBoundingClientRect().x;
    const slider = getComputedStyle(document.querySelector("input[type=range]"));
    return x("aside") < x("#stage") && x("#stage") < x("#categories") &&
      x(".tools") < x(".backgrounds") && slider.direction === "rtl" &&
      slider.getPropertyValue("--range-angle").trim() === "270deg";
  }));
  await choose("system");
  await language("pt-BR");
  for (const [locale, expected] of [
    ["id-ID", "id"], ["zh-TW", "zh-Hant"], ["hi-IN", "hi"], ["ar-EG", "ar"], ["pt-BR", "pt-BR"],
  ]) {
    await browserLanguages([locale]);
    await language(expected);
    assert.equal(await page.inputValue("#name"), "رائد 01");
    for (const [width, height] of [[1366, 768], [320, 568], [390, 844], [568, 320]]) {
      await page.setViewportSize({ width, height });
      const fits = await page.evaluate(() => {
        const rect = (s) => document.querySelector(s).getBoundingClientRect();
        const bg = rect(".backgrounds"), tools = rect(".tools");
        return document.documentElement.scrollWidth <= innerWidth &&
          (bg.right < tools.left || tools.right < bg.left) &&
          rect("aside").bottom <= innerHeight + 1 &&
          [...document.querySelectorAll("#categories button, .shade-card")].every(
            (el) => el.scrollWidth <= el.clientWidth + 2,
          );
      });
      assert(fits, expected + " " + width);
    }
  }
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.click("[data-tab=Hair]");
  assert((await page.locator(".hair-caption").allTextContents()).includes("Chanel ondulado"));
  await page.click('.hair-colors [aria-label="Preto"]');
  await page.waitForSelector("#save:enabled");
  await choose("ar");
  const [file] = await Promise.all([page.waitForEvent("download"), page.click("#save")]);
  const recipe = JSON.parse(await fs.readFile(await file.path(), "utf8"));
  assert.equal(recipe.name, "رائد 01");
  assert.equal(recipe.hair, "Black");
  assert.deepEqual(errors, []);
  console.log("Editor language detection, persistence, RTL, responsive layouts and save passed.");
}

(async () => {
  const server = await (await import("vite")).preview({
    configFile: false, root: "site", build: { outDir: "dist" },
    preview: { host: "127.0.0.1", port: 46730, strictPort: true },
  });
  let browser;
  try {
    browser = await chromium.launch({ channel: "chrome", args: ["--enable-unsafe-swiftshader", "--enable-gpu"] });
    await check(browser, "http://127.0.0.1:46730/studio/");
  } finally {
    await browser?.close();
    await server.httpServer.close();
  }
})();
