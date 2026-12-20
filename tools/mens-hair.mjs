// Rebuild the men's cut guide meshes with node tools/mens-hair.mjs.
// Coordinates in mm relative to the head reference (Y=1.55 m). Each lock
// stores five points across each row, as read by buildLocks in strands.js.
import { Vector3 } from "three";
import { writeFileSync, mkdirSync } from "node:fs";
const vector = (x, y, z) => new Vector3(x, y, z);
const cuts = [],
  base = "public/library/pieces/";
mkdirSync("exports", { recursive: true });
let pos, normals, uv, indices;
function begin() {
  pos = [];
  normals = [];
  uv = [];
  indices = [];
}
function finish(id, label) {
  id = "AllHair-" + id;
  const file = id + ".bin",
    n = pos.length / 3;
  const chunks = [pos, normals, uv].map((a) => Buffer.from(new Float32Array(a).buffer));
  chunks.push(Buffer.from(new Uint16Array(indices).buffer));
  writeFileSync(base + file, Buffer.concat(chunks));
  cuts.push({ id, label, slot: "AllHair", shape: { file, n, count: indices.length } });
}
// Optional fourth and fifth components control the width and thickness
// profile. Keep a tiny width at the tips for the outline pass.
function stroke(points, width, depth, aim = null) {
  const line = points.map(([x, y, z]) => vector(x, y, z));
  let last;
  for (const [i, p] of line.entries()) {
    const t = i / (line.length - 1),
      tangent = line[Math.min(i + 1, line.length - 1)]
        .clone()
        .sub(line[Math.max(i - 1, 0)])
        .normalize();
    const outward = aim ? vector(...aim) : vector(p.x, p.y - 6, p.z + 34);
    let across = tangent.clone().cross(outward).normalize();
    if (last && across.dot(last) < 0) across.negate();
    if (last) across.lerp(last, 0.18).normalize();
    const up = across.clone().cross(tangent).normalize();
    last = across;
    const scale = points[i][3] ?? (t === 1 ? 0.04 : 1);
    const w = width * scale,
      h = depth * (points[i][4] ?? scale);
    for (let j = 0; j <= 4; j++) {
      const a = (Math.PI * j) / 4,
        x = -Math.cos(a),
        y = Math.sin(a);
      const v = p
        .clone()
        .addScaledVector(across, x * w)
        .addScaledVector(up, y * h);
      const n = across.clone().multiplyScalar(x).addScaledVector(up, y).normalize();
      const k = pos.length / 3;
      if (i && j) indices.push(k - 6, k - 5, k - 1, k - 5, k, k - 1);
      pos.push(v.x * 0.001, 1.55 + v.y * 0.001, v.z * 0.001);
      normals.push(...n.toArray());
      uv.push(j / 4, t);
    }
  }
}
const { sin, cos, PI } = Math;
const both = (fn) => {
  for (const side of [-1, 1]) fn(side);
};
function lock(sign, width, depth, points, aim) {
  stroke(
    points.map(([x, ...rest]) => [sign * x, ...rest]),
    width,
    depth,
    aim && [aim[0] * sign, aim[1], aim[2]],
  );
}
// A layered crown follows the ear line. Recess the root of each short
// temple stroke and lift the tips of the longer hair behind the ears.
function crown(volume, flare, nape, swirl = 0) {
  for (let i = -12; i < 12; i++) {
    const a = ((i + 0.5 + 0.19 * sin(i * 9)) * PI) / 12,
      side = Math.sign(a),
      front = cos(a),
      back = Math.max(0, -front);
    let v = 1.48 - 0.31 * front + 0.94 * back + sin(i * 17) * 0.113;
    if (Math.abs(a) < 0.92) v -= 0.14;
    const path = [];
    for (let j = 0; j <= 9; j++) {
      const t = j / 9,
        r = 0.045 + t * v;
      const b =
        a +
        swirl * 0.34 * (1 - t) +
        sin(i * 47) * 0.063 * t +
        sin(PI * t) * 0.07 * sin(i * 2.7);
      const lift =
        volume * (0.6 + 0.4 * sin(PI * t)) +
        flare * t ** 6 * (1 - front) * (0.7 + 0.3 * sin(i * 17));
      const low = back ** 0.6 * t ** 4;
      const x = (99 + lift) * sin(r) * sin(b) + side * low * nape * 0.19;
      const y = 6 + (106 + lift) * cos(r) - low * nape;
      const z = -34 + (110 + lift) * sin(r) * cos(b) - low * nape * 0.25;
      const w = j === 9 ? 0.035 : Math.min(1, 0.13 + 1.18 * sin(r));
      path.push([x, y, z, w, j === 9 ? 0.04 : 1 + 0.22 * sin(i * 2)]);
    }
    stroke(path, 22 + 4 * sin(i * 7), 7 + volume * 0.3);
  }
  both((s) => {
    lock(s, 21, 8, [
      [44, 88, 12],
      [65, 73, 29],
      [84, 46, 36],
      [94, 23, 39],
      [88, 1, 31],
      [89, -24 - volume, 17],
    ]);
    lock(s, 16, 7, [
      [66, 67, 25],
      [88, 40, 31],
      [97, 23, 22],
      [102, 12, 7],
      [98, -9, -2],
      [100, -25 - volume, -14],
    ]);
  });
}
function taper(length = 0, addLayers = true) {
  // Staggered locks round the nape into a tapered V rather than a hard edge.
  for (let j = -6; j <= 6; j++) {
    const t = j / 6,
      d = Math.abs(t),
      h = 10 * sin(j * 17 + 1),
      x = 82 * t + 3 * cos(j * 8);
    stroke(
      [
        [x * 0.5 + 12, 82, -67],
        [x * 0.72 + 12, 67, -119 + 37 * d * d],
        [x * 0.93 + 4, 22, -147 + 43 * d * d],
        [x - 2, -24, -145 + 47 * d * d],
        [x * 0.93 - 6, -67 + 14 * d + h, -126 + 45 * d * d],
        [x * 0.62 + 7 * cos(j * 9), -111 + 39 * d + h - length, -89 + 29 * d * d],
      ],
      17 + 4 * cos(j * 14),
      8,
    );
  }
  if (!addLayers) return;
  for (let j = -4; j <= 4; j++) {
    const a = (j + 0.18) * 0.34,
      x = sin(a),
      z = cos(a),
      h = sin(j * 8 + length);
    stroke(
      [
        [23, 97, -58],
        [19 + 43 * x, 106, -40 - 67 * z],
        [104 * x + 5, 69 + 8 * h, -35 - 105 * z],
        [107 * x - 5, 17 + 11 * h, -35 - 128 * z],
        [105 * x - 12, -12 + 19 * h, -34 - 116 * z],
        [100 * x - 3, -26 + 33 * h, -39 - 105 * z],
      ],
      19 + 6 * h,
      9,
    );
  }
  both((s) => {
    lock(s, 18, 8, [
      [28, 102, -28],
      [80, 89, -1],
      [102, 63, -4],
      [113, 30, -28],
      [98, -16 + s * 12, -65],
    ]);
    lock(s, 11, 6, [
      [66, 64, -19],
      [93, 64, -34],
      [108, 35, -36],
      [107, 9, -55],
      [95, -14, -77],
      [82, -22, -101],
    ]);
  });
}
function caesar() {
  begin();
  crown(0.5, 1, 0, 0.24);
  taper();
  for (let i = -5; i <= 5; i++) {
    const a = i * 0.163;
    const x = sin(a),
      z = cos(a);
    const end = 12 + 9 * sin(i * 15 + 3) + Math.abs(i) ** 1.7 * 0.45;
    stroke(
      [
        [10, 100, -54],
        [9 + x * 40, 111 - 17 * x * x, -22],
        [5 + x * 72, 102 - 28 * x * x, 26 * z],
        [3 + x * 88, 79 - 27 * x * x, 62 * z - 5],
        [x * 95, 50 - 16 * x * x, 103 * z - 29],
        [x * 98 - 5, 29, 111 * z - 31, 1.2],
        [x * 101 - 11 + 8 * cos(i * 9), end, 115 * z - 32, 0.2],
      ],
      19,
      8,
    );
  }
  for (let i = -4; i <= 4; i++) {
    const a = (i + 0.5) * 0.17;
    stroke(
      [
        [22, 97, -61],
        [16 + 57 * sin(a), 122 - 32 * a * a, -22],
        [10 + 86 * sin(a), 112 - 39 * a * a, 27 * cos(a)],
        [94 * sin(a), 83 - 39 * a * a, 66 * cos(a)],
        [97 * sin(a) - 1, 49 - 17 * a * a, 108 * cos(a) - 25],
        [98 * sin(a) - 14 + 7 * sin(i), 21 + 15 * sin(i * 16), 115 * cos(a) - 30],
      ],
      12,
      5,
    );
  }
  stroke(
    [
      [44, 78, 11],
      [51, 93, 54],
      [42, 62, 82],
      [12, 39, 98],
      [1, 13, 88],
    ],
    12,
    5,
  );
  stroke(
    [
      [-12, 101, 27],
      [-40, 92, 56],
      [-61, 63, 74],
      [-72, 43, 67],
      [-87, 22, 52],
    ],
    8,
    4,
  );
  finish("caesar", "Caesar crop");
}
function quiff() {
  begin();
  crown(1, 2, 4, -0.6);
  taper(-1, false);
  for (let i = -5; i <= 5; i++) {
    const d = i / 5,
      k = d * d * 0.7 + Math.abs(d) * 0.3,
      x = 72 * d;
    stroke(
      [
        [x, 29 - 10 * k + 6 * sin(i * 7), 59 - 26 * k],
        [x - 8, 65 - 27 * k, 92 - 44 * k],
        [x - 6, 110 - 53 * k, 91 - 49 * k],
        [x + 14, 134 - 54 * k, 54 - 33 * k],
        [x + 28, 140 - 65 * k, 5 - 18 * k],
        [x + 34, 133 - 56 * k, -47],
        [x + 23, 98 - 31 * k, -105],
        [x + 18, 52 - 25 * k, -136 + 39 * k],
      ],
      22,
      11,
    );
  }
  for (let i = -3; i <= 3; i++) {
    const d = i / 4,
      k = d * d * 0.7 + Math.abs(d) * 0.3,
      x = 71 * d;
    stroke(
      [
        [x, 65 - 19 * k, 64 - 28 * k],
        [x - 3, 95 - 40 * k, 101 - 46 * k],
        [x + 2, 129 - 57 * k, 74 - 32 * k],
        [x + 32, 151 - 71 * k, 17 - 19 * k],
        [x + 45, 133 - 57 * k, -49],
        [x + 48, 103 - 48 * k, -95],
      ],
      13,
      6,
    );
  }
  both((s) => {
    for (let j = 0; j < 3; j++) {
      lock(s, 15, 6, [
        [44, 44 - j * 8, 47],
        [72, 60 - j * 15, 52],
        [95 - j * 2, 64 - j * 15, 16],
        [102, 66 - j * 21, -32],
        [97, 37 - j * 16, -79 + j * 7],
        [74, 11 - j * 17, -116 + j * 14],
      ]);
    }
  });
  stroke(
    [
      [-40, 84, 53],
      [-59, 88, 86],
      [-77, 72, 78],
      [-80, 42, 69],
      [-72, 20, 71],
      [-70, 3, 54],
    ],
    12,
    5,
  );
  stroke(
    [
      [-10, 96, 57],
      [-8, 128, 92],
      [21, 145, 65],
      [74, 123, 36],
      [96, 87, -5],
      [121, 78, -46],
    ],
    12,
    6,
  );
  stroke(
    [
      [32, 100, 42],
      [49, 108, 75],
      [77, 85, 61],
      [94, 70, 32],
      [101, 54, 6],
    ],
    9,
    5,
  );
  stroke(
    [
      [10, 70, 39],
      [36, 85, 76],
      [75, 74, 61],
      [87, 25, 47],
      [81, 8, 41],
    ],
    10,
    5,
  );
  finish("quiff", "High quiff");
}
function ivy() {
  begin();
  crown(2, 2, 6, -0.65);
  taper(5);
  for (let j = 0; j < 9; j++) {
    const z = j * 12;
    stroke(
      [
        [-55, 65, 12 - z * 0.41],
        [-47, 86 + j * 1.5, 42 - z * 0.51],
        [-27, 58 + j * 8, 89 - z * 0.9],
        [8, 33 + j * 12, 96 - z],
        [53, 25 + j * 11, 74 - z],
        [84, 29 + j * 8, 46 - z],
        [100, 29 + j * 5, -3 - z * 0.82],
        [92, 5 + j * 3, -62 - z * 0.42],
      ],
      20,
      10,
    );
  }
  for (let j = 0; j < 5; j++) {
    lock(-1, 16, 7, [
      [37, 67, 31],
      [52, 79 + j * 4, 60 - j * 11],
      [78, 68 + j * 4, 54 - j * 12],
      [95, 43 + j * 4, 23 - j * 13],
      [101, 25 + j * 4, -22 - j * 11],
      [82, 7, -99],
    ]);
  }
  stroke(
    [
      [-50, 72, 30],
      [-40, 74, 73],
      [-27, 51, 101],
      [5, 20, 91],
      [34, 9, 77],
      [58, 12, 64],
      [77, 28, 49],
    ],
    19,
    8,
  );
  stroke(
    [
      [-36, 74, 45],
      [-32, 70, 82],
      [-14, 41, 102],
      [12, 6, 82],
      [40, -7, 74],
      [55, 2, 67],
    ],
    8,
    4,
  );
  stroke(
    [
      [-40, 60, 43],
      [-56, 59, 73],
      [-73, 36, 64],
      [-74, 7, 52],
      [-68, -11, 46],
    ],
    13,
    6,
  );
  stroke(
    [
      [-54, 65, 12],
      [-40, 88, 60],
      [-3, 54, 95],
      [43, 29, 86],
      [86, 36, 49],
      [106, 21, 13],
    ],
    11,
    5,
  );
  stroke(
    [
      [-40, 73, 7],
      [-41, 97, 31],
      [-5, 100, 54],
      [56, 86, 43],
      [87, 60, 28],
      [109, 33, -27],
    ],
    10,
    5,
  );
  stroke(
    [
      [-35, 82, 34],
      [-58, 92, 54],
      [-92, 67, 55],
      [-106, 38, 35],
      [-103, 14, 24],
    ],
    11,
    5,
  );
  finish("ivy", "Ivy side part");
}

function curtains() {
  begin();
  crown(7, 5, 15);
  taper(10);
  both((s) => {
    for (let j = 0; j < 7; j++) {
      const f = j / 6;
      lock(s, 22, 11, [
        [4 * s, 92, -25 - 51 * f],
        [9 + 28 * f, 108 + 17 * f, 29 - 66 * f],
        [19 + 42 * f, 104 + 20 * f, 75 - 87 * f],
        [41 + 52 * f, 72 + 28 * f, 91 - 98 * f],
        [55 + 53 * f, 37 + 25 * f, 82 - 99 * f],
        [65 + 45 * f, -2 + 13 * f, 65 - 92 * f],
        [76 + 29 * f, -26 + 23 * f, 43 - 89 * f],
        [78 + 25 * f, -51 + 49 * f - 36 * f ** 7 + 12 * sin(j * 17 + s), 27 - 88 * f],
      ]);
    }
    lock(s, 17, 8, [
      [23, 100, 9],
      [14, 106, 69],
      [16, 73, 100],
      [31, 35, 102],
      [52, 10, 89],
      [67, -9, 57],
      [65, -38, 53],
    ]);
    lock(s, 10, 5, [
      [6, 101, 27],
      [9, 93, 82],
      [14, 57, 99],
      [22, 21, 102],
      [47, -3 + s * 8, 89],
      [51, -19 + s * 11, 67],
    ]);
    lock(s, 7, 4, [
      [37, 92, 45],
      [65, 68, 76],
      [83, 37, 67],
      [88, -13, 44],
      [88, -57, 39],
      [72, -69, 20],
    ]);
  });
  stroke(
    [
      [6, 95, 24],
      [-14, 84, 73],
      [-12, 53, 101],
      [4, 19, 100],
      [15, -6, 92],
      [13, -30, 85],
    ],
    8,
    4,
  );
  stroke(
    [
      [-9, 76, 42],
      [-18, 109, 61],
      [-51, 94, 77],
      [-74, 46, 86],
      [-99, 8, 69],
      [-120, 21, 46],
    ],
    12,
    5,
  );
  stroke(
    [
      [9, 76, 42],
      [21, 107, 58],
      [50, 105, 72],
      [74, 74, 71],
      [91, 19, 56],
      [97, -21, 36],
    ],
    12,
    5,
  );
  finish("curtains", "Curtain part");
}
function windswept() {
  begin();
  crown(7, 13, 31, 0.57);
  taper(23);
  both((s) => {
    for (let i = 0; i < 8; i++) {
      const a = 1.08 + i * 0.26;
      const x = sin(a),
        z = cos(a),
        fl = sin(i * 15 + s) * 15;
      lock(s, 22, 12, [
        [11, 96, -39],
        [60 * x, 116, -37 + 61 * z],
        [90 * x, 94, -37 + 97 * z],
        [106 * x, 57, -37 + 110 * z],
        [113 * x, 19, -50 + 115 * z],
        [x * (128 + fl), 13 + 1.6 * fl, -73 + 134 * z],
      ]);
      lock(s, 20, 11, [
        [57 * x, 76, -35 + 64 * z],
        [100 * x, 54, -40 + 105 * z],
        [104 * x, 19, -37 + 116 * z],
        [100 * x, -22, -50 + 118 * z],
        [108 * x, -45 + fl, -57 + 119 * z],
        [x * (123 - fl), -44 + 2 * fl, -76 + 122 * z],
      ]);
      lock(s, 19, 9, [
        [0, 99, -35],
        [48 * x, 133, -32 + 40 * z],
        [88 * x, 129, -35 + 78 * z],
        [108 * x, 112 + fl, -48 + 97 * z],
        [x * (113 + fl), 78 + 2.9 * fl, -76 + 114 * z],
      ]);
    }
    lock(s, 23, 10, [
      [14, 98, 4],
      [51, 99, 49],
      [92, 70, 49],
      [104, 31, 44],
      [99, -7, 35],
      [92, -47, 34],
      [98, -75, 23],
    ]);
    lock(s, 12, 5, [
      [73, 71, 30],
      [95, 28, 57],
      [96, -10, 45],
      [84, -53, 41],
      [73, -77, 31],
    ]);
  });
  for (let i = -4; i <= 4; i++) {
    const a = i / 4,
      x = a * 86,
      z = 85 - a * a * 40;
    stroke(
      [
        [13, 93, -48],
        [21 + x * 0.43, 133, -7],
        [12 + x * 0.7, 123, z * 0.77],
        [x - 5, 92, z + 11],
        [x - 7, 43, z + 12],
        [x - 8, 9 + sin(i * 15) * 16, z + 9],
        [x + 9, -14 + 18 * sin(i * 16) - 8 * Math.abs(a), z + 6],
      ],
      23,
      12,
    );
    stroke(
      [
        [0, 102, -29],
        [x * 0.47, 139, 7],
        [x * 0.83, 130, z * 0.76],
        [x + 5, 104, z + 20],
        [x + 15, 67, z + 16],
        [x + 31, 37 + 26 * sin(i * 8), z + 14],
      ],
      12,
      6,
    );
  }
  stroke(
    [
      [10, 102, 1],
      [-23, 154, -13],
      [-51, 167, -31],
      [-81, 157, -45],
      [-107, 137, -44],
    ],
    14,
    8,
  );
  stroke(
    [
      [11, 101, -8],
      [10, 131, 1],
      [-7, 161, -13],
      [-34, 178, -13],
      [-57, 172, -12],
    ],
    8,
    4,
  );
  stroke(
    [
      [10, 100, 4],
      [-6, 140, 32],
      [-53, 146, 47],
      [-99, 111, 35],
      [-128, 102, 9],
    ],
    17,
    8,
  );
  stroke(
    [
      [-17, 113, 12],
      [0, 132, 62],
      [38, 110, 115],
      [36, 69, 114],
      [9, 39, 106],
      [-5, -9, 96],
    ],
    18,
    7,
  );
  stroke(
    [
      [-14, 91, 23],
      [23, 126, 57],
      [66, 119, 76],
      [108, 79, 71],
      [128, 56, 32],
    ],
    17,
    7,
  );
  finish("tempest", "Windswept spikes");
}
function tail() {
  begin();
  crown(3, 1, 11, 0.13);
  taper(3, false);
  for (let i = -7; i <= 7; i++) {
    const d = i / 7,
      k = Math.abs(d),
      x = d * 89 - 6 * cos(i * 0.31);
    stroke(
      [
        [x, 21 - 20 * k + 6 * cos(i * 3), 57 - 56 * k * k],
        [x, 60 - 21 * k, 68 - 52 * k * k],
        [x + 7, 103 - 41 * k, 41 - 25 * k],
        [x * 1.05 + 8, 123 - 68 * k, -12],
        [x * 0.97, 127 - 51 * k, -69],
        [x * 0.8, 110 - 43 * k, -114],
        [x * 0.42, 87 - 17 * k, -135],
        [0, 73, -149],
      ],
      17,
      9,
    );
  }
  both((s) => {
    for (let j = 0; j < 4; j++) {
      lock(s, 17, 7, [
        [68, 37 - j * 10, 21],
        [91, 35 - j * 13, 24],
        [103, 39 - j * 14, -25],
        [93, 56 - j * 12, -87],
        [68, 65 - j * 6, -116],
        [22, 76, -146],
      ]);
    }
    lock(s, 20, 10, [
      [39, 81, 23],
      [61, 63, 52],
      [72, 50, 63],
      [79, 12, 59],
      [74, -25, 54],
      [78, -59, 48],
      [69, -101 + s * 23, 36],
    ]);
    lock(s, 10, 5, [
      [48, 85, 15],
      [66, 79, 61],
      [85, 46, 67],
      [90, 7, 48],
      [81, -31, 40],
      [86, -62, 31],
    ]);
  });
  stroke(
    [
      [-38, 61, 40],
      [-47, 75, 81],
      [-37, 43, 96],
      [-23, 25, 99],
      [-19, 2, 95],
      [-25, -15, 83],
    ],
    11,
    5,
  );
  stroke(
    [
      [11, 34, 46],
      [38, 51, 73],
      [72, 67, 53],
      [93, 59, 10],
      [95, 47, -36],
      [80, 31, -76],
    ],
    16,
    8,
  );
  stroke(
    [
      [-19, 25, 40],
      [-40, 54, 71],
      [-75, 57, 54],
      [-96, 32, 26],
      [-94, 18, -10],
    ],
    17,
    8,
  );
  stroke(
    [
      [27, 44, 39],
      [49, 56, 69],
      [70, 19, 69],
      [60, -14, 65],
      [58, -31, 55],
    ],
    10,
    5,
  );
  for (let j = 0; j < 13; j++) {
    const a = (j * 2 * PI) / 13,
      x = sin(a),
      y = cos(a);
    stroke(
      [
        [0, 72, -119],
        [x * 10, 85 + y * 12, -143],
        [x * 32, 132 + y * 31, -175],
        [x * 47, 110 + y * 40, -228],
        [x * 50, 68 + y * 22, -246 + y * 35],
        [x * 48 + 12, 10, -224 + y * 44],
        [x * 35 + 19, -51, -194 + y * 32],
        [x * 34 + 8, -99, -179 + y * 29],
        [x * 47 - 12, -164 + y * 43, -211 + y * 36],
        [x * 54 - 39, -201 + 45 * sin(j * 5), -231 + y * 38],
      ],
      21,
      12,
      [x, 0.42, -y],
    );
  }
  for (let i = 0; i < 3; i++) {
    stroke(
      Array.from({ length: 13 }, (_, k) => [
        32 * sin((k * PI) / 6),
        81 + 5 * i + 21 * cos((k * PI) / 6),
        -141 - i * 6 + 14 * cos((k * PI) / 6),
        1,
      ]),
      9,
      7,
      [0, 1, 0],
    );
  }
  finish("ronin", "Warrior tail");
}
caesar();
quiff();
ivy();
curtains();
windswept();
tail();
writeFileSync("exports/added-hair.json", JSON.stringify(cuts, null, 2) + "\n");
