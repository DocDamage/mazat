import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { unzipSync } from "fflate";
import { readAvatar } from "../src/avatar.js";
import { siteURL } from "./release.js";
import { demoCast } from "./demo-cast.js";
import { presets } from "./samples.mjs";
const dir = "site/dist/";
const files = readdirSync(dir, { recursive: true })
  .map((n) => n.replaceAll("\\", "/"))
  .filter((n) => statSync(dir + n).isFile());
const pack = unzipSync(readFileSync("site/generated/studio-base.zip"));
const { validateDesktopRuntime } = await import("../tools/kinds/production/desktop-runtime.mjs");
console.log("Desktop Godot runtime verified", validateDesktopRuntime(pack));
for(const name of ["town_demo","town_world","town_walker","town_folk","verify_town","verify_lots"]){
  assert.ok(pack["src/integration/godot-structures/"+name+".gd"]?.length, "Missing town runtime "+name);
}
const library = "studio/library/";
const stock = process.env.MAZAT_PAGES_SHA;
const resources = files.filter(file => file.startsWith(library));
const expected = readdirSync("public/library", { recursive: true })
  .map(path => path.replaceAll("\\", "/"))
  .filter(path => !(stock && path.startsWith("stock/data/")) &&
    statSync("public/library/" + path).isFile());
assert.equal(resources.length, expected.length);
const libraryBatchSize = 12;
for (let offset = 0; offset < expected.length; offset += libraryBatchSize) {
  await Promise.all(expected.slice(offset, offset + libraryBatchSize).map(async path => {
    const [published, reviewed] = await Promise.all([
      readFile(dir + library + path),
      readFile("public/library/" + path),
    ]);
    assert.ok(published.equals(reviewed), path);
  }));
}
if (stock) {
  assert(readFileSync(dir+"studio/index.html", "utf8").includes("/mazat/"+stock+"/public/library/"));
  assert.ok(!files.some(name => name.startsWith("studio/library/stock/data/")));
}
const recipe = JSON.parse(new TextDecoder().decode(pack["examples/sol.json"]));
assert.ok(pack[recipe.inputVrm], "Offline example needs its source VRM");
assert.doesNotMatch(new TextDecoder().decode(pack["dist/index.html"]), /data-import-only|data-stock|data-samples/);
const movies = files.filter((name) => name.startsWith("assets/") && name.endsWith(".mp4"));
for (const image of readdirSync("site/guide-art").filter(name => name.endsWith(".webp"))) {
  const key = "assets/" + image.slice(0, -5) + "-";
  const output = files.find(name => name.startsWith(key) && name.endsWith(".webp"));
  assert.ok(output, "Missing guide render " + image);
  assert.ok(readFileSync(dir + output).equals(readFileSync("site/guide-art/" + image)), image);
}
assert.equal(movies.length, 6, "Only hero videos and their mobile versions belong on the landing page");
for (const key of "Harvest Monsoon First-Snow".split(" ")) {
  const pair = movies.filter((file) => file.startsWith("assets/" + key + "-"));
  for (const small of [false, true]) {
    const file = pair.find((name) => name.includes("-small-") === small);
    assert.ok(file, "Missing " + key + (small ? " preview" : " video"));
    const bytes = readFileSync(dir + file);
    assert.ok(bytes.length < (small ? 1100000 : 4000000), file + " exceeds web budget");
    const moov = bytes.indexOf("moov");
    assert.ok(moov > 0 && moov < bytes.indexOf("mdat"), file + " needs fast start");
  }
}
assert.ok(files.length < 20000 && files.includes("index.html"));
for (const file of files) {
  assert.ok(statSync(dir + file).size < 25 * 1024 * 1024, file);
  if (file.startsWith(library)) continue;
  assert.match(
    file,
    /^(?:index\.html|demo\/[a-z]+\.vrm|docs\/[a-z]+\/index\.html|robots\.txt|sitemap\.xml|mazat\.jpg|icon-(?:32|180|512)\.png|(?:studio\/)?assets\/[\w.-]+|studio\/(?:(?:index|arena)\.html|(?:Sol|Rio|Luna)\.vrm))$/,
  );
  assert.doesNotMatch(file, /^assets\/scene-(13|15|18|25|41)-/);
  assert.doesNotMatch(file, /mazat.*\.png|pinimg|shotboard/i);
  if (/\.mp4$/i.test(file) && !file.startsWith("studio/"))
    assert.match(file, /^assets\/(Harvest|First-Snow|Monsoon)-/);
  if (/\.(js|css|html)$/.test(file))
    assert.doesNotMatch(
      readFileSync(dir + file, "utf8"),
      /Chibi-Samples|Marigold-Scenes|\/Users\/|\.avatar\.json\?url/,
    );
}
for (const id of "01 02 03 04 05 06 08 09 10 11 12 20 30 31 32 40".split(" ")) {
  const shots = files.filter((file) => file.startsWith("assets/scene-" + id + "-"));
  assert.equal(shots.length, 1, "Expected one full-resolution still " + id);
  assert.ok(shots[0].endsWith(".webp"));
}
for (const { id, style } of demoCast) {
  const { doc } = readAvatar(readFileSync(dir + "demo/" + id + ".vrm"));
  assert.equal(doc.asset.extras.mazatBuild, style === "Anime" ? "Sculpt" : style);
  assert.equal(doc.extensions.VRMC_vrm.meta.name.toLowerCase(), id);
  assert.ok(doc.extensions.VRMC_vrm.humanoid.humanBones.head);
  assert.ok(doc.materials.some(m => m.extensions?.VRMC_materials_mtoon));
}
for (const name of Object.keys(pack)) {
  assert.doesNotMatch(
    name,
    /(^|\/)(\.\.|exports|library|public|node_modules)\/|\.((avatar|structure|creature-project)\.json|vroid)$/i,
  );
  if (/\.(m?js|css|html)$/.test(name)) {
    const src = new TextDecoder().decode(pack[name]);
    assert.doesNotMatch(
      src,
      /Marigold-Scenes|\/Users\/|Chibi-Samples/,
      name,
    );
    if (!name.startsWith("dist/"))
      for (const [, dep] of src.matchAll(/from\s*["'](\.{1,2}\/[^"']+)["']/g)) {
        const path = new URL(
          dep,
          "https://package.local/" + name,
        ).pathname.slice(1);
        assert.ok(path in pack, `Missing ${path} for ${name}`);
      }
  }
}
assert.match(
  readFileSync(dir + "studio/index.html", "utf8"),
  /data-samples="Sol Rio Luna"/,
);
assert.ok(readFileSync(dir + "studio/arena.html").equals(pack["dist/arena.html"]));
for (const name of files.filter((n) => n.startsWith("studio/assets/")))
  assert.ok(
    readFileSync(dir + name).equals(pack[name.replace("studio/", "dist/")]),
    name,
  );
const samples = files.filter((name) => name.startsWith("studio/") && name.endsWith(".vrm"));
assert.equal(samples.length, 3);
assert.equal(
  Object.keys(pack).filter((name) => name.endsWith(".vrm")).length,
  3,
);
for (const [name] of presets) {
  const file = samples.find((n) => n === "studio/" + name + ".vrm");
  const bytes = pack["Samples/" + name + ".vrm"];
  assert.ok(file && readFileSync(dir + file).equals(bytes));
  const { doc } = readAvatar(bytes);
  const ext = doc.extensions.VRMC_vrm;
  assert.equal(ext.meta.name, name);
  assert.deepEqual(ext.meta.authors, [" "]);
  assert.equal(ext.meta.copyrightInformation, undefined);
  assert.equal(doc.asset.copyright, undefined);
  assert.ok(ext.humanoid.humanBones.head);
}
for (const required of [
  "dist/index.html",
  "dist/arena.html",
  "LICENSE",
  "launch.py",
  "NOTICES.txt",
  "tools/create.mjs",
  "tools/mcp.js",
])
  assert.ok(pack[required], required);
console.log(
  "Verified",
  files.length,
  "site files, editor ZIP, dependency paths, 3 demo characters, 3 CLI samples and static hosting limits.",
);

const map = readFileSync(dir + "sitemap.xml", "utf8");
const pages = files.filter(n => n.endsWith("index.html"));
assert.equal(pages.length, 16);
for (const path of pages) {
  const page = readFileSync(dir + path, "utf8");
  const url = siteURL + path.replace("index.html","");
  assert.ok(map.includes("<loc>" + url + "</loc>"), path);
  assert.ok(page.includes('rel="canonical" href="' + url + '"'), path);
  assert.ok(page.includes('property="og:url" content="' + url + '"'), path);
  assert.ok(page.includes('name="twitter:card" content="summary_large_image"'));
  assert.equal(JSON.parse(page.match(/<script type="application\/ld\+json">(.+?)<\/script>/)[1]).url, url);
  if (path.startsWith("docs/")) assert.ok(page.includes('<article id="doc"><h1>'),path);
}
