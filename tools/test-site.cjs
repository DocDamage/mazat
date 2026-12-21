// Run after npm run build with Playwright and Chrome available.
const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const fs=require("node:fs");
(async()=>{
  const server = process.env.MAZAT_URL ? null : await (await import("vite")).preview({
    configFile:false,base:"/mazat/",root:"site",build:{outDir:"dist"},preview:{host:"127.0.0.1",port:46729,strictPort:true}
  });
  const root = process.env.MAZAT_URL || "http://127.0.0.1:46729/mazat/";
  const browser=await chromium.launch({...(process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH} : {channel:"chrome"}),args:["--disable-dev-shm-usage","--enable-unsafe-swiftshader","--enable-gpu"]});
  fs.mkdirSync("exports",{recursive:true});
  try {
    const page=await browser.newPage({viewport:{width:1380,height:840},deviceScaleFactor:process.env.MAZAT_WEB_SCALE==="0.5"?.5:1,reducedMotion:"reduce",locale:"en-US"});
    page.setDefaultTimeout(30000);
    const errors=[];
    page.on("pageerror",e=>{errors.push(e.message);console.log("error",e.message)});
    page.on("response",r=>{if(r.status()>=400&&r.url().startsWith(root)){errors.push(r.url());console.log(r.status(),r.url())}});
    await page.goto(root);
    await page.waitForSelector("#repo svg");
    await page.evaluate(()=>document.fonts.ready);
    assert.equal(await page.locator("#repo").getAttribute("href"),"https://github.com/maravillalabs/mazat");
    assert.equal(await page.locator("#logos a").count(), 5);
    assert.equal(await page.locator("#showcase video").count(), 0);
    await page.screenshot({path:"exports/home.png"});
    await page.click("#allShots");
    assert.equal(await page.locator(".film").count(), 19);
    await page.locator(".film").first().click();
    await page.waitForSelector("#popup img");
    assert.equal(await page.locator("#popup video").count(), 0);
    await page.keyboard.press("Escape");
    await page.click("#allShots");
    await page.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
    await page.click("header [data-get]");
    assert.equal(await page.locator("#content .text").evaluate(a=>a.href),root+"docs/start/");
    const url = await page.locator("#content a[download]").getAttribute("href");
    assert.equal(url, "https://github.com/maravillalabs/mazat/releases/latest/download/Mazat.zip");
    if (process.env.MAZAT_URL) {
      const response = await page.request.head(url);
      assert.equal(response.status(), 200);
      assert(Number(response.headers()["content-length"]) > 1000000000);
    }
    console.log("Home and desktop link passed");
    await page.keyboard.press("Escape");
    await page.click("#links a[href*='docs/intro']");
    await page.waitForSelector("#doc h1");
    await page.click("aside a[href*='unity']");
    await page.waitForURL(root+"docs/unity/");
    await page.waitForSelector("#doc h1");
    assert.equal(await page.locator("#doc h1").innerText(),"Unity");
    await page.locator(".skip").focus();
    await page.keyboard.press("Enter");
    await page.waitForURL(root+"docs/unity/#main");
    assert(await page.isVisible("#doc h1"));
    assert.equal(await page.evaluate(()=>document.activeElement.id),"main");
    await page.screenshot({path:"exports/guide.png"});
    console.log("Guide navigation passed");
    await page.click("header .brand");
    await page.waitForSelector("#repo svg");
    await page.click("a[href='./studio/']");
    await page.waitForURL(root+"studio/");
    await require("./test-library.cjs")(page);
    await require("./test-editor.cjs")(page,root);
    await page.goto(root+"#play");
    await page.waitForSelector(".stage canvas");
    await page.waitForSelector('.lineup button[aria-pressed="true"]');
    assert.equal(await page.locator('.lineup button[aria-pressed="true"]').innerText(),"Chibi");
    for(const name of ["Anime","PS2","Chibi"]) {
      await page.locator(".lineup").getByText(name,{exact:true}).click();
      await page.waitForFunction(n=>document.querySelector('.lineup button[aria-pressed="true"]')?.textContent===n,name);
    }
    await page.keyboard.press("Escape");
    await page.waitForSelector("#popup",{state:"hidden"});
    console.log("Canopy Walk passed");
    await page.goto(root+"docs/agents/");
    await page.setViewportSize({width:390,height:844});
    await page.waitForSelector("#doc h1");
    await page.screenshot({path:"exports/mobile-guide.png"});
    await page.goto(root);
    await page.waitForSelector(".scene-picker button");
    await page.screenshot({path:"exports/mobile.png"});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.deepEqual(errors,[]);
    console.log("Mobile passed");
  } finally { await browser.close(); await server?.httpServer.close(); }
})()
