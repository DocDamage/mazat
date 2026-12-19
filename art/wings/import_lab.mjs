// Convert Character Lab's 60 wing sets into Mazat's library format.
//
//   node art/wings/import_lab.mjs F:/dev/CharacterLab
//
// Character Lab's own generator and motion code run unchanged. This script only
// repackages their output, so the shapes, colors and strokes are the originals:
//
// - Each sculpted strip stores one color per vertex. Those colors move into a
//   small texture with one texel per vertex, which bilinear filtering blends
//   exactly like the vertex colors. Every VRM viewer can read it.
// - The seven-joint chain becomes Root, Arm, Fore, Hand, Finger, Flex and Tip.
//   Its motion drives every joint, so these wings need no spring physics.
// - One half and the clasp are stored. src/wings.js mirrors the other half.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { encode } from "fast-png";

const lab = resolve(process.argv[2] ?? "../CharacterLab");
const tools = join(lab, "Tools/Preview");
const root = resolve(import.meta.dirname, "../..");
const out = join(root, "public/library/wings");
const fps = 30;
const size = 0.0092; // Centimetres on Character Lab's body to metres on Mazat's starter.
const lift = 0.02; // Clasp height above the upper-chest joint.
const groups = {
  FTH: "Feathers",
  DRC: "Dragons",
  INS: "Insects",
  FND: "Fiends",
  MECH: "Machines",
  ELE: "Elements",
};
const flight = { FTH: "soft", DRC: "soft", INS: "insect", FND: "soft", MECH: "metal", ELE: "soft" };
const blended = ["glass", "mist", "glow"];

// Record which strip, row and column every vertex came from.
const temp = mkdtempSync(join(tmpdir(), "mazat-wings-"));
let source = readFileSync(join(tools, "wingmodels.js"), "utf8");
function patch(from, to) {
  if (source.split(from).length !== 2) throw Error("wingmodels.js changed near: " + from);
  source = source.replace(from, () => to);
}
const three = pathToFileURL(join(tools, "node_modules/three/build/three.module.js")).href;
patch("from 'three'", `from '${three}'`);
patch("const bins=new Map()", "const bins=new Map(),strips=[]");
patch("{p:[],c:[],i:[]}", "{p:[],c:[],i:[],t:[]}");
patch("const b=bin(mat),o=b.p.length/3,w=loop?n:n+1", "const b=bin(mat),o=b.p.length/3,w=loop?n:n+1;strips.push({rows:m+1,w,loop})");
patch("vert(b,p,c)\n", "vert(b,p,c);b.t.push([strips.length-1,i,j])\n");
patch("const b=bin(mat),w=a.length,h=b.p.length/3", "const b=bin(mat),w=a.length,h=b.p.length/3;strips.push({rows:4,w,loop:true});let row=-1");
patch(
  "for(const p of a)vert(b,move(mix(center,p,scale),0,0,d*height),tint(c,k))",
  "{row++;a.forEach((p,j)=>{vert(b,move(mix(center,p,scale),0,0,d*height),tint(c,k));b.t.push([strips.length-1,row,j])})}",
);
patch("let p=b.p.slice(),colors=b.c", "let p=b.p.slice(),colors=b.c,tags=b.t");
patch("p=[];colors=[]\n", "p=[];colors=[];tags=[]\n");
patch("colors.push(b.c[o],b.c[o+1],b.c[o+2])", "colors.push(b.c[o],b.c[o+1],b.c[o+2]);tags.push(b.t[a])");
patch("geo.setIndex(ix);", "geo.setIndex(ix);geo.userData={mode,tags,strips};");
writeFileSync(join(temp, "wingmodels.mjs"), source);
const { buildWings } = await import(pathToFileURL(join(temp, "wingmodels.mjs")));
const T = await import(three);
const motion = await import(pathToFileURL(join(tools, "motion.js")));

const srgb = (v) => {
  v = Math.min(1, Math.max(0, v));
  return 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
};

// Shelf-pack the strips, tallest first, one texel per vertex. Loops repeat
// their first column so the seam interpolates across neighbors.
function pack(strips) {
  const width = 256;
  let x = 0, y = 0, shelf = 0;
  for (const s of [...strips].sort((a, b) => b.rows - a.rows)) {
    s.cols = s.w + (s.loop ? 1 : 0);
    if (x + s.cols > width) (x = 0), (y += shelf), (shelf = 0);
    Object.assign(s, { x, y });
    x += s.cols;
    shelf = Math.max(shelf, s.rows);
  }
  const height = Math.ceil((y + shelf) / 4) * 4;
  return { width, height, data: new Uint8Array(width * height * 3), channels: 3 };
}

function convert(code) {
  const wing = buildWings(code);
  const halves = ["Right", "Mount"].map((name) => wing.getObjectByName(name));
  const strips = halves.flatMap((g) => g.children[0].geometry.userData.strips);
  const offset = [0, halves[0].children[0].geometry.userData.strips.length];
  const image = pack(strips);
  const v = { pos: [], normal: [], uv: [] },
    parts = new Map();
  let half = 0;
  halves.forEach((group, g) => {
    for (const mesh of group.children) {
      const geo = mesh.geometry,
        { mode, tags } = geo.userData,
        seam = new Map(),
        first = v.pos.length / 3;
      const { position: p, normal: n, color: c } = geo.attributes;
      const emit = (i, col) => {
        const [id, r] = tags[i],
          s = strips[id + offset[g]],
          px = s.x + col,
          py = s.y + r;
        const at = 3 * (py * image.width + px);
        const rgb = [c.getX(i), c.getY(i), c.getZ(i)].map((x) => Math.round(srgb(x)));
        image.data.set(rgb, at);
        v.pos.push(p.getX(i) * size, p.getY(i) * size + lift, p.getZ(i) * size);
        v.normal.push(n.getX(i), n.getY(i), n.getZ(i));
        v.uv.push((px + 0.5) / image.width, (py + 0.5) / image.height);
        return v.pos.length / 3 - 1;
      };
      for (let i = 0; i < p.count; i++) emit(i, tags[i][2]);
      const index = [...geo.index.array];
      for (let k = 0; k < index.length; k += 3) {
        const tri = index.slice(k, k + 3),
          s = strips[tags[tri[0]][0] + offset[g]];
        if (!s.loop || !tri.some((i) => tags[i][2] === s.w - 1)) continue;
        tri.forEach((i, j) => {
          if (tags[i][2]) return;
          if (!seam.has(i)) seam.set(i, emit(i, s.w) - first);
          index[k + j] = seam.get(i);
        });
      }
      if (!parts.has(mode)) parts.set(mode, [[], []]);
      for (const i of index) parts.get(mode)[g].push(i + first);
    }
    if (!g) half = v.pos.length / 3;
  });
  const n = v.pos.length / 3;
  if (2 * half + n - half > 65535) throw Error(code + " has too many vertices");

  // The same joint line and blending Character Lab binds with.
  let extent = 0;
  for (let i = 0; i < half; i++) extent = Math.max(extent, v.pos[3 * i] / size);
  const line = Array.from({ length: 7 }, (_, i) => {
    const x = 6 + ((0.91 * extent - 6) * i) / 6;
    return [x * size, lift, (-7 - 0.16 * x - 0.0015 * x * x) * size];
  });
  const along = (x) =>
    6 * Math.min(1, Math.max(0, (x - line[0][0]) / (line[6][0] - line[0][0])));
  const joints = new Uint8Array(4 * n),
    weights = new Uint8Array(4 * n);
  for (let i = 0; i < n; i++) {
    if (i >= half) {
      joints[4 * i] = 7; // The clasp stays still.
      weights[4 * i] = 255;
      continue;
    }
    const a = along(v.pos[3 * i]),
      j = Math.min(5, Math.floor(a)),
      w = Math.round((a - j) * 255);
    joints.set([j, j + 1], 4 * i);
    weights.set([255 - w, w], 4 * i);
  }
  const span = v.pos.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
  const order = [...parts].sort(([a], [b]) => blended.includes(a) - blended.includes(b));
  const index = order.flatMap(([, p]) => p.flat());
  const buffers = [
    Int16Array.from(v.pos, (x) => Math.round((x / span) * 32767)),
    Uint16Array.from(v.uv, (x) => Math.round(x * 65535)),
    Int8Array.from(v.normal, (x) => Math.round(x * 127)),
    joints,
    weights,
    Uint16Array.from(index),
  ].map((b) => Buffer.from(b.buffer, b.byteOffset, b.byteLength));
  const side = [0, 1, 2, 3, 4, 5, 6, 0].map((i) =>
    line[i].map((x) => +x.toFixed(6)),
  );
  return {
    blob: Buffer.concat(buffers),
    png: encode(image, { zlib: { level: 9 } }),
    palette: palette(image, strips),
    mesh: {
      n,
      half,
      count: index.length,
      span,
      parts: order.map(([mode, p]) => ({ mode, counts: p.map((x) => x.length) })),
    },
    heads: [...side, ...side.map(([x, y, z]) => [-x, y, z])],
  };
}

// The three dominant colors, largest first. They seed the color pickers.
function palette(image, strips) {
  const px = [];
  for (const s of strips)
    for (let r = 0; r < s.rows; r++)
      for (let c = 0; c < s.w; c++) {
        const i = 3 * ((s.y + r) * image.width + s.x + c);
        px.push([...image.data.subarray(i, i + 3)]);
      }
  const d = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  let centers = [px.reduce((m, p) => m.map((x, k) => x + p[k] / px.length), [0, 0, 0])];
  while (centers.length < 3) {
    let best = px[0], far = -1;
    for (const p of px) {
      const x = Math.min(...centers.map((c) => d(c, p)));
      if (x > far) (far = x), (best = p);
    }
    centers.push(best);
  }
  let count;
  for (let pass = 0; pass < 20; pass++) {
    const sum = centers.map(() => [0, 0, 0]);
    count = [0, 0, 0];
    for (const p of px) {
      const k = centers.map((c) => d(c, p)).reduce((b, x, i, a) => (x < a[b] ? i : b), 0);
      count[k]++;
      p.forEach((x, j) => (sum[k][j] += x));
    }
    centers = centers.map((c, k) => (count[k] ? sum[k].map((x) => x / count[k]) : c));
  }
  return centers
    .map((c, k) => [c, count[k]])
    .sort((a, b) => b[1] - a[1])
    .map(([c]) => "#" + c.map((x) => Math.round(x).toString(16).padStart(2, "0")).join(""));
}

// Sample Character Lab's own tracks. Open and Folded breathe with a faint glide
// around the exact fitted pose. Folded is its full 75 degree fold.
const chain = ["Root", "Arm", "Fore", "Hand", "Finger1", "Finger1_Flex", "Finger1_Tip"];
const names = (list) => ["L", "R"].flatMap((s) => list.map((b) => `Wing_${s}_${b}`));
function strokes(code) {
  const rig = motion.articulatedWings(code);
  const fold = (75 * Math.PI) / 180;
  const frames = [], info = {};
  for (const [mode, name, hz, amount, angle] of [
    ["folded", "Glide", 0.39, 0.3, fold],
    ["open", "Glide", 0.39, 0.3, 0],
    ["flap", "Flap", 0.89, 1, 0],
    ["glide", "Glide", 0.39, 1, 0],
  ]) {
    motion.accessorySettings("wing", { mode: name, speed: 1, amount });
    motion.setWingFold(rig, angle);
    const count = Math.round(fps / hz), duration = count / fps;
    const tracks = new Map(
      motion.attachmentTracks(rig, { name: "x_Rest", duration }).map((t) => [t.name, t]),
    );
    info[mode] = { offset: frames.length, frames: count + 1, duration: +duration.toFixed(4) };
    for (let f = 0; f <= count; f++) {
      const row = [];
      for (const side of ["R", "L"]) // Character Lab names sides as the viewer sees them.
        for (const i of chain.keys()) {
          const t = tracks.get(`CL_Wing_${side}_0${i}.quaternion`);
          if (t.times.length !== count + 1) throw Error("Unexpected sampling for " + code);
          const q = new T.Quaternion().fromArray(t.values, 4 * f);
          if (amount < 1) q.multiply(new T.Quaternion().fromArray(t.values, 0).invert());
          if (!i && angle)
            q.premultiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), angle * (side === "R" ? 1 : -1)));
          row.push(...q.toArray());
        }
      frames.push(row);
    }
  }
  return { data: Float32Array.from(frames.flat()), info };
}

const rows = JSON.parse(readFileSync(join(lab, "SourceArt/Styles.json"), "utf8"));
const list = (Array.isArray(rows) ? rows : Object.values(rows).flat()).filter((r) => r.slot === "Wings");
const file = join(out, "index.json");
const index = JSON.parse(readFileSync(file, "utf8"));
index.styles = index.styles.filter((s) => !s.lab);
const up = [-1, 0, 1, 2, 3, 4, 5, -1];
index.lab = {
  bones: names([...chain, "Mount"]),
  parents: [...up, ...up.map((i) => (i < 0 ? i : i + up.length))],
  animated: names(chain),
  springs: [],
};
const flights = {};
for (const [kind, code] of [["soft", "FTH-01"], ["insect", "INS-01"], ["metal", "MECH-01"]]) {
  const { data, info } = strokes(code);
  const name = `lab-${kind}-modes.bin`;
  writeFileSync(join(out, name), Buffer.from(data.buffer));
  flights[kind] = { file: name, ...info };
}
const styles = [];
let bytes = 0;
for (const { code, name } of list) {
  const id = name.toLowerCase().replace(/[^a-z]+/g, "-");
  const family = code.split("-")[0];
  const w = convert(code);
  writeFileSync(join(out, id + ".bin"), w.blob);
  writeFileSync(join(out, id + ".png"), w.png);
  bytes += w.blob.length + w.png.length;
  index.styles.push({
    id,
    label: name,
    lab: code,
    colors: w.palette,
    mesh: { file: id + ".bin", ...w.mesh },
    texture: id + ".png",
    seat: +(6.8 * size).toFixed(6), // The clasp rests on the back, with the hinges behind it.
    modes: flights[flight[family]],
    heads: w.heads,
  });
  styles.push({ id, label: name, group: groups[family], colors: w.palette });
}
writeFileSync(file, JSON.stringify(index, null, 1) + "\n");
writeFileSync(
  join(root, "src/lab-wings.json"),
  "[\n" + styles.map((s) => "  " + JSON.stringify(s)).join(",\n") + "\n]\n",
);
rmSync(temp, { recursive: true });
console.log(`Wrote ${styles.length} wing sets, ${(bytes / 1e6).toFixed(1)} MB`);
