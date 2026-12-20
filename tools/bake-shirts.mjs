// Run from the repo root after npm ci. The optional SVG renderer lives in an
// ignored scratch directory, leaving the app's dependencies and lock unchanged.
// npm install --prefix exports/shirt-tools --no-save --package-lock=false @resvg/resvg-js@2.6.2
// node tools/bake-shirts.mjs          # compare against the shipped assets
// node tools/bake-shirts.mjs --stage  # write candidates to a new exports/ folder
// Neither mode edits the library. Review thumbnail renders separately after changes.
import fs from "node:fs";
import { encode } from "fast-png";
import { createRequire } from "node:module";
const args = process.argv.slice(2);
if (args.length > 1 || (args.length && args[0] !== "--stage"))
  throw new Error("Usage: node tools/bake-shirts.mjs [--stage]");
const requireRenderer = createRequire(
  new URL("../exports/shirt-tools/bake.cjs", import.meta.url),
);
if (!fs.existsSync("exports/shirt-tools/node_modules/@resvg/resvg-js"))
  throw new Error(
    "Run npm install --prefix exports/shirt-tools --no-save --package-lock=false @resvg/resvg-js@2.6.2 first.",
  );
const { Resvg } = requireRenderer("@resvg/resvg-js");
const stage = args.includes("--stage")
  ? fs.mkdtempSync("exports/shirts-")
  : null;
if (stage) fs.mkdirSync(stage + "/zones");
function emit(file, bytes) {
  if (stage) fs.writeFileSync(stage + "/" + file, bytes, { flag: "wx" });
  else if (!fs.readFileSync(pieces + file).equals(bytes)) {
    console.error("Changed:", file);
    process.exitCode = 1;
  }
}
const pieces = "public/library/pieces/";
const rows = JSON.parse(fs.readFileSync(pieces + "index.json"));
const find = (id) => rows.find((r) => r.id === "Tops-" + id);
const shirts = [
  ["Combat", "Combat shirt", "120", ["#343c3b", "#758164", "#cc9b4e"], 586],
  ["Polo", "Polo shirt", "018", ["#2e605f", "#f5e8cb", "#e2a553"], 574],
  ["Oxford", "Oxford shirt", "019", ["#92b9dc", "#dce6ed", "#354f73"], 612],
  ["Henley", "Henley shirt", "029", ["#9b4841", "#552e35", "#dcb68b"], 594],
];
function shade(color, n) {
  return (
    "#" +
    color
      .slice(1)
      .match(/../g)
      .map((x) =>
        Math.min(255, Math.round(parseInt(x, 16) * n))
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}
function design([key, , , palette, hem], mask = false) {
  let body = "";
  let zone = 0,
    mirror = false;
  const color = (value = 1) =>
    mask
      ? ["#303030", "#909090", "#f0f0f0"][zone]
      : shade(palette[zone], value);
  function add(el) {
    body += el;
    if (mirror)
      body += '<g transform="translate(1024 0) scale(-1 1)">' + el + "</g>";
  }
  function block(x, y, w, h, shade = 1, r = 0) {
    add(
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color(shade)}" rx="${r}"/>`,
    );
  }
  function poly(d, shade = 1) {
    add(`<path d="${d}" fill="${color(shade)}"/>`);
  }
  function line(d, w = 1, s = 0.64, dash = "") {
    add(
      `<path d="${d}" stroke-width="${w}" stroke="${color(s)}" fill="none" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="${dash || "none"}"/>`,
    );
  }
  function disk(x, y, r, n = 1) {
    add(`<circle cx="${x}" cy="${y}" r="${r}" fill="${color(n)}"/>`);
  }
  function button(x, y, r) {
    let old = zone;
    disk(x + 0.3, y + 1, r + 1, 0.58);
    zone = 2;
    disk(x, y, r, 0.68);
    disk(x, y - 0.4, r - 0.55, 1.34);
    disk(x, y, r - 1.2);
    for (const dx of [-1, 1]) disk(x + dx, y, 0.63, 0.34);
    zone = old;
  }
  const combat = key === "Combat",
    polo = key === "Polo",
    oxford = key === "Oxford",
    henley = key === "Henley";
  const arm = polo ? 270 : 0;
  let hemline = oxford
    ? "M0 604 H201 Q293 608 355 576 Q422 611 512 611 Q602 611 669 576 Q731 608 823 604 H1024"
    : `M0 ${hem} H1024`;
  block(0, 210, 1024, hem + 2 - 210);
  mirror = true;
  // Tapered side panels, anime-style folds under the arms and at the hip.
  poly(
    "M321 342L360 329 393 363 438 405 389 385 377 406 387 464 381 500 392 539 405 552 394 600 354 602 308 576 334 554 344 427 343 393 279 372 320 381Z",
    0.9,
  );
  line("M354 379Q352 470 356 605", 1.1, 0.68);
  line("M358 383Q356 470 360 605", 0.68, 1.14);
  poly(
    "M350 375L366 375 398 399 385 392 402 421 374 395 379 417 369 405 365 433 361 397 305 409Z",
    0.72,
  );
  poly("M354 518Q391 506 403 501 Q378 505 351 496 Q344 519 319 536Z", 0.82);
  poly("M378 559Q411 534 455 531L419 540 400 550 417 550Z", 0.85);
  poly("M456 462Q436 471 413 476L426 476Z", 1.09);
  poly("M216 528Q275 548 307 571L275 556 288 558Z", 0.84);
  poly("M229 401Q252 421 278 422L292 422 277 427Z", 1.1);
  poly("M412 320L436 316 464 327 442 322Z", 1.13);
  zone = combat ? 1 : 0;
  block(arm, 0, 510 - arm, 211);
  block(508, 0, 5, 211);
  line("M0 184L372 184", 1, 0.71);
  poly("M82 105L133 88 119 98 197 97 130 107Z", 1.08);
  poly("M105 12L165 35 130 29 184 62 151 49Z", 0.82);
  poly("M318 180L326 158 363 123 340 157 353 149 334 167Z", 0.84);
  poly("M284 136Q319 138 364 128L330 137Z", 1.12);
  poly("M221 189L204 144 217 162 216 134 242 187Z", 0.78);
  poly("M147 194L181 178 197 167 179 185Z", 0.87);
  mirror = false;
  zone = 0;
  if (combat) {
    mirror = true;
    zone = 1;
    // Raglan seam ends on the front and back halves of the same shoulder seam.
    poly(
      "M195 210H459Q432 273 402 312Q389 333 369 378L357 400 347 387Q285 297 224 242Z",
    );
    line(
      "M459 210Q432 273 402 312Q389 333 369 378L357 400 347 387Q285 297 224 242",
      3,
      0.43,
    );
    line("M453 210Q428 273 398 310L365 373", 1, 1.28);
    line("M450 210Q425 273 395 310L362 370", 0.95, 0.67, "3 3");
    poly("M381 334L392 314 386 337 391 356 382 347 371 361Z", 0.72);
    // Slanted zip pockets with inset velcro fields and a three-bar insignia.
    poly("M244 39L310 45L300 137L288 144L229 138Z", 0.6);
    poly("M245 39L310 42L299 134L285 140L231 135Z", 1.14);
    line("M247 42L306 45L296 131L284 137L234 132Z", 1, 0.79, "2 2");
    block(249, 53, 43, 52, 0.7, 3);
    block(251, 55, 39, 48, 0.82, 2);
    line("M291 133L296 83", 3, 0.39);
    line("M292 131L297 83", 0.83, 1.24);
    zone = 0;
    block(267, 61, 6, 34);
    block(258, 66, 6, 29);
    zone = 2;
    block(276, 70, 6, 25);
    block(291, 88, 7, 4);
    zone = 1;
    poly("M162 26L200 19 237 28 249 57 218 77 163 72 144 58Z", 0.75);
    line("M162 27L197 21 235 30 246 56 217 74 165 69 147 58Z", 1, 1.1);
    line("M164 36L219 40M164 49L229 53M170 61L215 64", 2, 0.58);
    block(0, 0, 77, 210, 0.73);
    block(42, 0, 29, 210, 1.1);
    block(71, 0, 3, 210, 0.46);
    block(40, 114, 28, 60, 0.69, 4);
    block(44, 118, 20, 52, 1.03, 3);
    disk(55, 128, 6, 0.44);
    zone = 2;
    disk(55, 128, 4);
    mirror = false;
    zone = 1;
    block(380, 130, 264, 81, 0.82);
    block(380, 176, 264, 35, 1);
    block(380, 176, 264, 2, 1.33);
    block(380, 202, 264, 3, 0.7);
    zone = 0;
    line("M449 239Q468 277 512 277T575 239", 2, 0.68);
    block(499, 249, 26, 145, 0.51, 3);
    block(500, 249, 24, 139, 1.13, 2);
    for (const [y, h] of [
      [169, 42],
      [240, 145],
    ]) {
      block(505, y, 14, h, 0.5);
      block(510, y, 4, h, 1.68);
      for (let a = y; a < y + h - 2; a += 3) block(509, a, 6, 1, 2.24);
      block(517, y, 1, h, 1.68);
    }
    zone = 1;
    block(503, 378, 18, 9, 0.47, 1);
    zone = 2;
    block(501, 260, 22, 14, 0.59, 3);
    block(503, 260, 18, 11, 1.19, 2);
    block(507, 265, 10, 30, 0.45, 2);
    block(508, 267, 8, 27, 1.17, 1);
    block(510, 270, 4, 13, 0.5, 1);
    block(511, 268, 2, 8, 1.5);
    mirror = true;
    zone = 0;
    poly("M332 401L371 399L395 430L407 544L426 587H319Z", 0.76);
    line("M374 406L398 437L409 539 428 580", 1.2, 1.36);
    zone = 2;
    block(392, 525, 10, 30, 1, 1);
    block(392, 530, 10, 3, 0.36);
    mirror = false;
  }

  if (oxford || polo) {
    zone = 1;
    poly("M370 210L373 162 L405 143 V111 H619 V143 L651 162 L654 210Z", 0.79);
    block(374, 171, 276, 39);
    line("M380 175H644", 1.4, 1.15);
    line("M380 200H644", 1, 0.66);
    line("M380 204H644", 1, 0.82, "2 2");
    zone = 0;
    mirror = true;
    poly("M454 213L513 258L514 301L491 282L465 294L442 214Z", 0.68);
    line("M465 294L491 282L512 301", 1.5, 1.12);
    mirror = false;
    block(500, 260, 24, polo ? 128 : 360, 0.62, 1);
    zone = polo ? 1 : 0;
    block(502, 260, 20, polo ? 125 : 360, polo ? 1 : 1.11, 1);
    line("M506 265V" + (polo ? 380 : 615), 0.86, 0.78);
    line("M518 265V" + (polo ? 380 : 615), 0.86, 0.78);
    if (polo) line("M503 371L521 382H503L521 371Z", 1, 0.66);
    for (let i = 0; i < (polo ? 3 : 7); i++)
      button(512, 289 + i * (polo ? 34 : 48), polo ? 5.7 : 4.8);
    mirror = true;
    if (polo) {
      zone = 1;
      block(270, 0, 24, 210);
      block(292, 0, 2, 210, 0.56);
      zone = 2;
      block(278, 0, 5, 210);
      block(373, 193, 278, 5);
      // Double tape.
      line("M415 216L395 304L384 352", 6);
      line("M280 216L309 304L328 366", 6);
      zone = 1;
      line("M425 216L405 304L392 352", 2);
      line("M270 216L299 304L320 366", 2);
      mirror = false;
      disk(578, 346, 19, 0.74);
      disk(578, 345, 18, 1);
      zone = 0;
      disk(578, 345, 15);
      zone = 2;
      poly("M566 344L578 335L590 344L578 355Z");
      zone = 0;
      poly("M570 344L578 341L586 344L578 348Z");
      zone = 2;
      block(390, 546, 20, 18);
      zone = 1;
      block(392, 548, 16, 4);
    } else {
      zone = 1;
      block(0, 0, 72, 209);
      block(69, 0, 2, 209, 0.62);
      block(73, 0, 1, 209, 0.93);
      button(55, 157, 5.5);
      line("M72 65L122 64L139 68L124 74H72Z", 1, 0.67);
      button(117, 69, 3.7);
      zone = 0;
      poly("M202 218H320L352 318L201 312Z", 1.07);
      line("M201 312L355 318", 1.64, 0.7);
      line("M201 315L355 321", 0.86, 1.18);
      line("M396 227L392 348", 1.5, 0.67);
      mirror = false;
      poly("M542 338L609 338L609 406L578 421L542 411Z", 0.67);
      poly("M542 336L607 336L607 404L578 418L542 407Z", 1.07);
      line("M545 340V405L578 414L604 402V340", 0.83, 0.74);
      line("M542 345H607M542 347H607", 1.1, 0.8);
      button(575, 355, 4.4);
      zone = 2;
      block(603, 350, 7, 12, 1, 1);
    }
  }
  if (henley) {
    zone = 1;
    mirror = true;
    block(0, 0, 75, 210, 0.73);
    block(43, 0, 29, 210);
    for (let y = 0; y < 206; y += 4) line("M44 " + y + "h26", 0.94, 1.27);
    block(72, 0, 2, 210, 0.61);
    zone = 0;
    poly("M149 51L184 24L233 27L249 50L219 78L176 86Z", 0.77);
    line("M151 51L186 26L231 29L246 49L218 75L176 83Z", 1, 1.18, "1 2");
    mirror = false;
    zone = 1;
    line("M421 201Q453 306 512 295Q571 306 603 201", 18, 0.73);
    poly("M421 201Q453 306 512 295Q571 306 603 201Z", 1.13);
    line("M421 201Q453 302 512 293Q571 302 603 201", 10);
    line("M422 201Q453 302 512 293Q571 302 602 201", 9, 1.24, "1.2 3");
    block(499, 279, 26, 120, 0.65, 3);
    block(501, 279, 22, 117, 1.11, 2);
    line("M504 289V393H520V289", 1, 1.42, "2 2");
    for (let k = 0; k < 4; k++) button(512, 309 + 23 * k, 5);
    zone = 1;
    block(0, hem - 13, 1024, 16);
    line("M0 " + (hem - 11) + "H1024", 1, 1.5);
    zone = 2;
    block(590, hem - 29, 24, 14);
    block(592, hem - 27, 20, 2, 0.52);
    block(592, hem - 23, 12, 2, 0.52);
  }
  zone = 0;
  line(hemline, 6, 0.66);
  line(
    hemline
      .replace("M0 " + hem, "M0 " + (hem - 7))
      .replace("H1024", "L1024 " + (hem - 7)),
    0.85,
    1.18,
  );
  const ends = polo ? "M0 0H270V210H0Z M754 0H1024V210H754Z" : "";
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${mask ? 1024 : 2048}" height="${mask ? 1024 : 2048}" viewBox="0 0 1024 1024"><clipPath id="cut"><path clip-rule="evenodd" d="${hemline}V0H0Z ${ends}"/></clipPath><g clip-path="url(#cut)">${body}</g></svg>`;
  let result = new Resvg(svg).render();
  if (!mask) return result.asPng();
  let pixels = result.pixels;
  let data = new Uint8Array(1024 * 1024);
  for (let i = 0; i < data.length; i++)
    data[i] = pixels[i * 4 + 3] === 0 ? 0 : 1 + Math.floor(pixels[i * 4] / 96);
  return encode({ width: 1024, height: 1024, channels: 1, data });
}

function shape([key, , source, , hem], rig, id) {
  const { file, n, count } = find(source).parts[0][rig];
  const input = fs.readFileSync(pieces + file);
  const pos = new Float32Array(input.buffer, input.byteOffset, n * 3);
  const uv = new Float32Array(input.buffer, input.byteOffset + n * 24, n * 2);
  const tri = new Uint16Array(input.buffer, input.byteOffset + n * 56, count);
  const index = [],
    oldIds = [],
    ids = new Map();
  for (let i = 0; i < count; i += 3) {
    const face = tri.slice(i, i + 3);
    const all = (f) =>
      face.every((i) =>
        f(1024 * Math.min(uv[2 * i], 1 - uv[2 * i]), 1024 * uv[2 * i + 1]),
      );
    if (all((u, v) => v > hem + 1)) continue;
    if (key === "Polo" && all((u, v) => u < 269 && v < 210)) continue;
    if (key === "Henley" && all((u, v) => u > 409 && v < 211)) continue;
    if (key === "Combat" && all((u, v) => u > 385 && v < 168 && v > 137))
      continue;
    for (const j of face) {
      if (!ids.has(j)) {
        ids.set(j, ids.size);
        oldIds.push(j);
      }
      index.push(ids.get(j));
    }
  }
  const unit = rig === "Rimor" ? 1 : 1 / 1.17;
  const clamp = (v) => Math.max(0, Math.min(v, 1));
  for (let i of oldIds) {
    let [x, y, z] = Array.from(pos.subarray(i * 3, i * 3 + 3), (a) => a / unit);
    const arm = clamp((Math.abs(x) - 0.245) / 0.118) * clamp((y - 1.19) / 0.1);
    const waist = Math.exp(-(((y - 1.11) / 0.134) ** 2));
    const line = key === "Combat";
    const knit = key === "Henley";
    // Tailor the long coat block into a straighter lightweight top.
    const factor = key === "Polo" ? 0.88 : line ? 0.91 : knit ? 0.93 : 1;
    y += (factor - 1) * (y - 1.424) * arm;
    z += (factor - 1) * (z + 0.027) * arm;
    if (knit) {
      // Relax the shoulder cap of the pullover, and bring the neck ribbing in.
      const cap = Math.exp(-(((Math.abs(x) - 0.179) / 0.042) ** 2));
      y -= 0.026 * cap * clamp((y - 1.375) / 0.12);
      const collar =
        clamp((y - 1.375) / 0.093) * clamp((0.165 - Math.abs(x)) / 0.058);
      x *= 1 - 0.417 * collar;
      y += 0.025 * collar;
      const front =
        clamp((y - 1.405) / 0.075) * clamp((z + 0.006) / 0.048) * collar;
      z -= 0.049 * front * clamp((0.058 - Math.abs(x)) / 0.033);
      y += 0.013 * front;
      x *= 1 - 0.086 * clamp((Math.abs(x) - 0.432) / 0.255);
    }
    const ease = key === "Polo" ? 0.052 : knit ? -0.027 : line ? -0.066 : 0.026;
    x *= 1 + ease * waist;
    z += ease * waist * (z + 0.01);
    pos.set([x * unit, y * unit, z * unit], i * 3);
  }
  const bytes = [];
  let offset = 0;
  for (const stride of [12, 12, 8, 8, 16]) {
    for (const i of oldIds)
      bytes.push(
        input.subarray(offset + i * stride, offset + (i + 1) * stride),
      );
    offset += n * stride;
  }
  const name = id + "-0" + rig + ".bin";
  emit(
    name,
    Buffer.concat([...bytes, Buffer.from(Uint16Array.from(index).buffer)]),
  );
  return { file: name, n: oldIds.length, count: index.length };
}
let additions = [];
for (let spec of shirts) {
  const [key, label, source, palette] = spec;
  const id = "Tops-" + key;
  const part = { map: id + ".png" };
  const zone = { key: id + ".0", file: "zones/" + part.map };
  emit(part.map, design(spec));
  emit(zone.file, design(spec, true));
  for (const rig of ["Rimor", "Astrid"]) part[rig] = shape(spec, rig, id);
  const dyes = palette.map((color, i) => ({
    color,
    key: zone.key + "." + ["primary", "secondary", "tertiary"][i],
  }));
  additions.push({
    id,
    slot: "Tops",
    label,
    parts: [part],
    mask: find(source).mask,
    layers: [],
    dyes,
    zone,
  });
}
if (stage) {
  fs.writeFileSync(
    stage + "/added-shirts.json",
    JSON.stringify(additions, null, 2),
    { flag: "wx" },
  );
  console.log("Review shirt assets in", stage);
} else {
  for (const row of additions)
    if (
      JSON.stringify(rows.find((r) => r.id === row.id)) !== JSON.stringify(row)
    ) {
      console.error("Catalog differs:", row.id);
      process.exitCode = 1;
    }
  if (!process.exitCode)
    console.log(
      "All four shirt meshes, textures, color masks and catalog entries match.",
    );
}
