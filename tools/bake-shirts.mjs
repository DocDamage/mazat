// Run from the repo root after npm ci. The optional SVG renderer lives in an
// ignored scratch directory, leaving the app's dependencies and lock unchanged.
// npm install --prefix exports/shirt-tools --no-save --package-lock=false @resvg/resvg-js@2.6.2
// node tools/bake-shirts.mjs          # compare against the shipped assets
// node tools/bake-shirts.mjs --stage  # write candidates to a new exports/ folder
// Neither mode edits the library. Review thumbnail renders separately after changes.
import fs from "node:fs";
import { Vector3, Triangle } from "three";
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
  ["Henley", "Henley shirt", "120", ["#9b4841", "#552e35", "#dcb68b"], 594],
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
  if (oxford || polo) {
    // A few short folds only. Leave sleeve and collar lighting to MToon.
    line("M354 379Q352 470 356 605", 0.92, 0.83);
    poly("M351 383L364 389 383 410 369 401Z", 0.93);
    poly("M367 532Q389 524 416 523L383 528Z", 0.935);
    poly("M271 552L307 566 295 564Z", 0.94);
  } else if (henley) {
    // Delicate crease accents only. Let the sleeve and deltoid respond to the key light.
    line("M354 379Q352 470 356 605", 1, 0.84);
    poly("M351 383L364 389 383 410 369 401Z", 0.93);
    poly("M378 559Q411 534 455 531L419 540 400 550 417 550Z", 0.92);
    poly("M216 528Q275 548 307 571L275 556 288 558Z", 0.92);
  } else {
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
  }
  zone = combat ? 1 : 0;
  block(arm, 0, 510 - arm, 211);
  block(508, 0, 5, 211);
  line("M0 184L372 184", 1, henley ? 0.87 : 0.71);
  if (henley) {
    poly("M211 185L205 151 219 176Z", 0.935);
    poly("M145 185L176 173 159 183Z", 0.94);
    poly("M296 171L319 158 308 168Z", 0.95);
  }
  if (combat) {
    poly("M82 105L133 88 119 98 197 97 130 107Z", 1.08);
    poly("M105 12L165 35 130 29 184 62 151 49Z", 0.82);
    poly("M318 180L326 158 363 123 340 157 353 149 334 167Z", 0.84);
    poly("M284 136Q319 138 364 128L330 137Z", 1.12);
    poly("M221 189L204 144 217 162 216 134 242 187Z", 0.78);
    poly("M147 194L181 178 197 167 179 185Z", 0.87);
  }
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
    // Stagger the inset pocket and the elbow guard on the outer sleeve.
    poly("M249 55L303 55L311 60V141H251L245 134V60Z", 0.64);
    poly("M248 59L252 56H304L309 61V138H253L247 132Z", 1.035);
    line("M251 60H302L305 63V134H255L251 130Z", 0.9, 0.72, "2 2");
    block(256, 65, 36, 57, 0.75, 3);
    line("M259 68H289V119H259Z", 0.7, 0.92);
    line("M298 65V128", 2.2, 0.57);
    line("M297 66V128", 0.7, 1.3);
    zone = 0;
    block(265, 86, 5, 23);
    block(273, 81, 5, 28);
    zone = 2;
    block(281, 93, 4, 16);
    block(296, 116, 5, 10, 1, 1);
    zone = 1;
    poly("M163 21L175 9H207L223 22V66L210 79H175L163 67Z", 0.69);
    poly("M165 22L176 11H206L221 23V65L209 77H176L165 66Z", 0.9);
    line("M168 23L177 14H205L218 24V64L208 74H177L168 64Z", 1, 0.66, "2 3");
    // Only u=51..76 is visible on the outside of the cuff. Keep the
    // fastening and stitch work inside that strip on both sleeves.
    block(0, 0, 77, 210, 0.68);
    block(51, 0, 24, 210, 0.95);
    block(52, 0, 0.9, 210, 1.14);
    block(74, 0, 1.2, 210, 0.64);
    block(77, 0, 0.85, 210, 1.18);
    block(54, 79, 18, 53, 0.76, 2);
    line("M56 82V129H70V82Z", 0.68, 0.92, "1.3 1.5");
    poly("M54 164V113L58 108H68L72 113V164Z", 0.55);
    poly("M55 163V114L59 109H67L71 114V163Z", 1.09);
    line("M57 161V115L60 112H66L69 115V161Z", 0.72, 0.79);
    disk(63, 121, 5.3, 0.5);
    zone = 2;
    disk(63, 121, 4.1, 0.82);
    disk(63, 120.5, 3.45, 1.09);
    line("M61 119h4", 0.84, 1.38);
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
    block(500, 260, 24, polo ? 128 : 360, 0.62, 1);
    zone = polo ? 1 : 0;
    block(502, 260, 20, polo ? 125 : 360, polo ? 1 : 1.11, 1);
    line("M506 265V" + (polo ? 380 : 615), 0.86, 0.78);
    line("M518 265V" + (polo ? 380 : 615), 0.86, 0.78);
    if (polo) line("M503 371L521 382H503L521 371Z", 1, 0.66);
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
    } else {
      zone = 1;
      block(0, 0, 77, 209, 0.87);
      block(51, 0, 25, 209);
      block(52.6, 0, 0.76, 209, 0.83);
      block(73.5, 0, 0.75, 209, 0.8);
      block(76, 0, 1, 209, 0.68);
      line("M51 161H70L76 155", 1, 0.64);
      line("M53 158H69L74 153", 0.78, 0.82);
      zone = 0;
      poly("M76 145H119L126 151L119 157H76Z", 1.065);
      line("M77 145H119L126 151L119 157H77", 0.92, 0.74);
      line("M78 148H117L121 151L117 154H78", 0.63, 0.87, "1 1.5");
      line("M63 136V151", 1.3, 0.64);
      zone = 0;
      poly("M202 218H320L352 318L201 312Z", 1.07);
      line("M201 312L355 318", 1.64, 0.7);
      line("M201 315L355 321", 0.86, 1.18);
      line("M396 227L392 348", 1.5, 0.67);
      mirror = false;
      // Open patch pocket with chamfered corners and folded top edge.
      poly("M545 342L606 343L606 398L599 406L555 405L547 396Z", 0.8);
      poly("M546 341L605 342L605 397L598 405L555 404L548 396Z", 1.035);
      line(
        "M548 351L550 395L556 402L597 403L603 396L603 352",
        0.73,
        0.87,
        "1 1.3",
      );
      line("M545 342L606 343", 1.4, 0.71);
      line("M546 350L605 351", 1, 0.84);
      line("M547 351L604 352", 0.8, 1.13);
      line("M546 344V350M605 345V351", 1.4, 0.74);
    }
  }
  if (henley) {
    zone = 1;
    mirror = true;
    block(0, 0, 78, 210, 0.77);
    block(50, 0, 26, 210, 1.05);
    for (let y = 0; y < 208; y += 3) line("M51 " + y + "h23", 0.85, 1.28);
    block(75, 0, 2, 210, 0.74);
    block(52, 0, 1, 210, 1.32);
    block(78, 0, 1, 210, 1.38);
    mirror = false;
    block(0, hem - 11, 1024, 14);
    line("M0 " + (hem - 12) + "H1024", 1, 1.36);
  }
  if (combat || henley) {
    // Stand collar, zipper tape, teeth and metal pull. The strip below the
    // collar and the strip on the torso meet at v=207/259 on this block.
    zone = 1;
    block(386, 162, 252, 48, 0.85);
    block(386, 175, 252, 35, 1);
    if (henley)
      for (let x = 389; x < 636; x += 3) line("M" + x + " 179v23", 0.78, 1.2);
    block(386, 176, 252, 1.7, 1.26);
    block(386, 204, 252, 1.8, 0.72);
    const end = combat ? 390 : 382;
    zone = henley ? 1 : 0;
    block(504, 248, 16, end - 246, 0.64, 1.5);
    block(505, 248, 14, end - 248, 1.1, 1);
    block(505, 165, 14, 45, 0.86);
    for (const [y, h] of [
      [165, 45],
      [244, end - 248],
    ]) {
      block(507, y, 10, h, 0.52);
      block(508, y, 1, h, 1.32);
      block(515, y, 1, h, 1.32);
      block(510, y, 4, h, 1.17);
      for (let a = y; a < y + h - 1; a += 2.8) block(510, a, 4, 1.13, 2.0);
    }
    zone = 2;
    const pull = combat ? 321 : 185;
    block(507, pull - 2, 10, 9, 0.48, 2);
    block(508, pull - 2, 8, 7, 1.15, 1.5);
    block(508, pull + 2, 8, 16, 0.52, 1.8);
    block(509, pull + 3, 6, 14, 1.05, 1);
    block(510, pull + 11, 4, 4, 0.4, 1);
    block(510, pull + 1, 4, 8, 1.34, 1);
    block(509, end - 5, 6, 3, 0.9);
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
  const cloth = body;
  body = "";
  if (polo || oxford) {
    // Reserved atlas patch used by every physical placket button.
    zone = 2;
    disk(512, 768, 60, 0.65);
    disk(512, 768, 46, 1.2);
    disk(512, 768, 40, 1);
    disk(512, 768, 31, 0.89);
    disk(512, 770, 28, 1.04);
    for (const x of [502, 522]) disk(x, 768, 6, 0.37);
    line("M502 768H522", 3, 1.5);
  }
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${mask ? 1024 : 2048}" height="${mask ? 1024 : 2048}" viewBox="0 0 1024 1024"><clipPath id="cut"><path clip-rule="evenodd" d="${hemline}V0H0Z ${ends}"/></clipPath><g clip-path="url(#cut)">${cloth}</g>${body}</svg>`;
  let result = new Resvg(svg).render();
  if (!mask) return result.asPng();
  let pixels = result.pixels;
  let data = new Uint8Array(1024 * 1024);
  for (let i = 0; i < data.length; i++)
    data[i] = pixels[i * 4 + 3] === 0 ? 0 : 1 + Math.floor(pixels[i * 4] / 96);
  return encode({ width: 1024, height: 1024, channels: 1, data });
}

// Project each button fastening through the front placket UVs. The disk has
// a physical radius and a shared skin binding, independent of atlas stretch.
function fasten(key, scale, data, index) {
  const [position, normal, uv, joints, weights] = data;
  const size = index.length;
  const read = (i) => new Vector3().fromArray(position, 3 * i);
  const polo = key === "Polo";
  const rows = polo
    ? [295, 327, 355]
    : [295, 347, 381, 432, 473, 512, 552, 591];
  const placements = rows.map((y) => [512, y]);
  if (!polo) placements.push([63, 143], [961, 143]);
  for (const [x, y] of placements) {
    let found = false;
    for (let f = 0; f < size; f += 3) {
      const ids = index.slice(f, f + 3);
      const pts = ids.map(
        (i) => new Vector3(1024 * uv[2 * i], 1024 * uv[2 * i + 1], 0),
      );
      const b = Triangle.getBarycoord(
        new Vector3(x, y, 0),
        ...pts,
        new Vector3(),
      );
      if (!b || Math.min(...b.toArray()) < -1e-5) continue;
      const center = new Vector3(),
        axis = new Vector3(),
        influence = new Map();
      for (const [k, i] of ids.entries()) {
        const weight = b.getComponent(k);
        center.addScaledVector(read(i), weight);
        axis.addScaledVector(new Vector3().fromArray(normal, i * 3), weight);
        for (let c = 4 * i; c < 4 * i + 4; c++)
          influence.set(
            joints[c],
            (influence.get(joints[c]) || 0) + weight * weights[c],
          );
      }
      axis.normalize();
      if (axis.z < 0) axis.negate();
      const bones = [...influence].sort((a, b) => b[1] - a[1]).slice(0, 4);
      const total = bones.reduce((s, [, w]) => s + Math.max(0, w), 0);
      while (bones.length < 4) bones.push([0, 0]);
      const right = new Vector3(0, 1, 0).cross(axis).normalize(),
        up = axis.clone().cross(right);
      const n = 16,
        radius = scale * (polo ? 0.0064 : 0.0058);
      function vertex(x, y, h, edge) {
        const point = center
          .clone()
          .addScaledVector(right, radius * x)
          .addScaledVector(up, radius * y)
          .addScaledVector(axis, scale * h);
        const norm = axis
          .clone()
          .addScaledVector(right, edge * x)
          .addScaledVector(up, edge * y)
          .normalize();
        position.push(...point.toArray());
        normal.push(...norm.toArray());
        uv.push((512 + 52 * x) / 1024, (768 - 52 * y) / 1024);
        for (const [j, w] of bones) {
          joints.push(j);
          weights.push(Math.max(0, w) / total);
        }
      }
      const start = position.length / 3;
      vertex(0, 0, 0.0032, 0);
      for (const [r, h, edge] of [
        [0.87, 0.003, 0.12],
        [1, 0.002, 1.25],
        [1, -0.0015, 3],
      ]) {
        for (let k = 0; k < n; k++) {
          const a = (2 * Math.PI * k) / n;
          vertex(r * Math.cos(a), r * Math.sin(a), h, edge);
        }
      }
      for (let k = 0; k < n; k++) {
        const i = start + 1 + k,
          j = start + 1 + ((k + 1) % n);
        index.push(start, i, j);
        for (const d of [0, n])
          index.push(i + d, i + d + n, j + d, j + d, i + d + n, j + d + n);
      }
      found = true;
      break;
    }
    if (!found) throw new Error(key + " missing fastening at " + x + ", " + y);
  }
}

// The original sleeve ends sit over the base of the hand, with some
// vertices mostly bound to fingers. Refit the rings on each arm and let
// the forearm carry the cuff. Keep a small wrist influence at the edge.
function tailorCuffs([positions, normals, uv, joints, weights], key, rig) {
  const male = rig === "Rimor",
    knit = key === "Henley",
    oxford = key === "Oxford";
  const mm = male ? 0.001 : 0.0008;
  const centerY = male ? 1.421 : 1.227,
    centerZ = male ? -0.027 : -0.024;
  const radius = knit ? 42 : oxford ? 44 : 46;
  const wrap = (u) => Math.round(Math.min(u, 1 - u) * 1024);
  for (const side of [-1, 1]) {
    const sample = (u) => {
      const i =
        positions.findIndex(
          (x, j) =>
            j % 3 === 0 &&
            Math.sign(x) === side &&
            wrap(uv[(j / 3) * 2]) === u &&
            Math.round(uv[(j / 3) * 2 + 1] * 1024) === 107,
        ) / 3;
      if (i < 0) throw new Error(key + " missing sleeve ring");
      return joints[4 * i];
    };
    const arm = sample(90),
      wrist = sample(51);
    for (let i = 0; i < uv.length / 2; i++) {
      const k = 3 * i,
        u = wrap(uv[2 * i]);
      if (
        u > 145 ||
        uv[2 * i + 1] * 1024 > 209 ||
        Math.sign(positions[k]) !== side
      )
        continue;
      // 40 is the inner rim, 51 the outer rim. The wider socket at 76
      // allows the stitched band to meet the softer upper sleeve.
      const angle = ((1024 * uv[2 * i + 1] - 107) * Math.PI) / 99;
      const band = u <= 76;
      const ease = band ? 1 : Math.max(0, (145 - u) / 69);
      const blend = ease * ease * (3 - 2 * ease);
      const length = knit ? 36 : oxford ? 44 : 40;
      const edge = knit ? 643 : oxford ? 648 : 647;
      const t = Math.max(0, (u - 51) / 25);
      const r =
        radius +
        (u < 51 ? -4 : 0) +
        Math.min(1, t) * (knit ? 4 : 2.5) +
        Math.max(0, t - 1) * 1.6;
      const x =
        u < 40
          ? edge - length
          : u <= 51
            ? edge
            : band
              ? edge - length * t
              : edge - length - 1.3 * (u - 76);
      const y = u < 40 ? 0 : Math.cos(angle) * r;
      const z = u < 40 ? 0 : Math.sin(angle) * (r + 2);
      const target = [side * x * mm, centerY + y * mm, centerZ + z * mm];
      for (let j = 0; j < 3; j++)
        positions[k + j] += blend * (target[j] - positions[k + j]);
      // Remove finger influences. A shared binding across the opening
      // also keeps the cuff button circular when the wrist flexes.
      if (!band && u > 116) continue;
      const turn = Math.max(0, 1 - t) * 0.14;
      joints.splice(i * 4, 4, arm, wrist, 0, 0);
      weights.splice(i * 4, 4, 1 - turn, turn, 0, 0);
    }
  }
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
    if (
      (key === "Combat" || key === "Henley") &&
      all((u, v) => u > 385 && v < 168 && v > 137)
    )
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
    const factor = key === "Polo" ? 0.88 : line ? 0.91 : knit ? 0.82 : 1;
    y += (factor - 1) * (y - 1.424) * arm;
    z += (factor - 1) * (z + 0.027) * arm;
    if (line || knit) {
      const side = Math.sign(x),
        d = Math.abs(x);
      const u = Math.round(1024 * uv[2 * i]),
        v = Math.round(1024 * uv[2 * i + 1]);
      if (knit) y -= 0.003 * arm;
      const standing = Math.abs(u - 512) < 126 && v >= 166 && v <= 208;
      if (line) {
        // The stand turns out above the open V, with the folded edge and
        // its lining following the same displacement as the collar points.
        const t = standing ? clamp((207 - Math.max(v, 176)) / 31) : 0;
        const opening = standing ? 1 : clamp((321 - v) / 62);
        if (v >= 216 || standing) {
          const spread =
            opening * clamp(1 - d / 0.111) * clamp((z + 0.022) / 0.052);
          x +=
            side * spread * 0.04 +
            side *
              t *
              clamp((z + 0.05) / 0.042) *
              (0.012 + 0.018 * clamp(d / 0.018));
          z +=
            spread * (0.002 + 0.018 * t) +
            0.007 * t * clamp((z + 0.029) / 0.059);
          y -= spread * (0.005 + 0.01 * t);
        }
      } else if (standing) {
        const taper = clamp((207 - Math.max(v, 176)) / 31);
        y -= 0.011 * taper;
        z += 0.006 * taper;
        x *= 1 + 0.077 * taper;
      }
    }
    const ease = key === "Polo" ? 0.052 : knit ? -0.078 : line ? -0.066 : 0.026;
    x *= 1 + ease * waist;
    z += ease * waist * (z + 0.01);
    pos.set([x * unit, y * unit, z * unit], i * 3);
  }
  // Split the center seam up from the slider, keeping both halves weighted
  // exactly as the original edge. The V therefore stays open when animated.
  const splits = new Map();
  if (key === "Combat") {
    for (let f = 0; f < index.length; f += 3) {
      const right = index
        .slice(f, f + 3)
        .some((j) => uv[2 * oldIds[j]] > 0.501);
      for (let k = f; k < f + 3; k++) {
        const i = oldIds[index[k]],
          v = Math.round(uv[2 * i + 1] * 1024);
        if (Math.round(uv[2 * i] * 1024) !== 512 || v < 166 || v >= 321)
          continue;
        if (!splits.has(i)) {
          splits.set(i, oldIds.length);
          oldIds.push(i);
        }
        if (right) index[k] = splits.get(i);
      }
    }
  }
  const formats = [
    [Float32Array, 3],
    [Float32Array, 3],
    [Float32Array, 2],
    [Uint16Array, 4],
    [Float32Array, 4],
  ];
  let offset = 0;
  const data = formats.map(([Type, stride]) => {
    const src = new Type(input.buffer, input.byteOffset + offset, n * stride);
    offset += n * stride * Type.BYTES_PER_ELEMENT;
    const out = [];
    for (const i of oldIds)
      out.push(...src.subarray(i * stride, (i + 1) * stride));
    return out;
  });
  for (const [i, j] of splits) {
    const v = Math.round(1024 * uv[2 * i + 1]);
    const t = clamp((207 - Math.max(v, 176)) / 31);
    const half = (0.04 + 0.012 * t) * clamp((321 - v) / 62) * unit;
    data[0][3 * ids.get(i)] = -half;
    data[0][3 * j] = half;
  }
  if (key !== "Polo") tailorCuffs(data, key, rig);
  if (key === "Polo" || key === "Oxford") fasten(key, unit, data, index);
  const name = id + "-0" + rig + ".bin";
  const streams = data.map((values, i) =>
    Buffer.from(new formats[i][0](values).buffer),
  );
  emit(
    name,
    Buffer.concat([...streams, Buffer.from(Uint16Array.from(index).buffer)]),
  );
  return { file: name, n: data[0].length / 3, count: index.length };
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
