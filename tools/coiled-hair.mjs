// Build indexed curl shells directly in Mazat's neutral scalp frame (mm).
// Run from the project root with node tools/coiled-hair.mjs.
import { mkdirSync, writeFileSync } from "node:fs";
import { BufferGeometry, Float32BufferAttribute, Vector3 } from "three";

const { abs, sin, cos, PI, max, min, sqrt } = Math;
const clamp = (x) => max(0, min(1, x));
const mix = (a, b, t) => a + (b - a) * t;
function smooth(a, b, x) {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
const cuts = [
  ["high-short", "Short high top", 1675],
  ["high-medium", "Medium high top", 1715],
  ["afro-short", "Short afro", 1694],
];

function cut([name, label, height]) {
  const round = name === "afro-short";
  const tall = name === "high-medium";
  const points = [],
    normals = [],
    uv = [],
    faces = [];
  const N = 148,
    M = 62;
  // Close taper, defined temple corners, then a boxed or rounded crown.
  function surface(angle, t) {
    const x = sin(angle),
      z = cos(angle);
    const front = smooth(0.33, 0.77, z);
    const back = smooth(-0.08, -0.98, z);
    const edge =
      1535 +
      18 * front +
      27 * smooth(0.73, 0.78, z) -
      43 * back -
      32 * Math.exp(-((z - 0.375) ** 2) / 0.009) -
      (round ? 5 : 0);
    const h = tall ? 8 : 0;
    // Half width, half depth, height. Collapse first row inside the scalp.
    const profile = [
      [89, 96, edge + 4],
      [96, 106, edge],
      [98, 107, edge + 6],
      [99, 108, mix(edge, 1615, 0.44)],
      [
        round ? 106 : 99,
        round ? 118 : 109,
        mix(edge, round ? 1598 : 1615, 0.76),
      ],
      ...(round
        ? [
            [111, 123, 1597],
            [111, 124, 1631],
            [99, 113, 1657],
            [78, 92, 1679],
            [47, 57, 1692],
            [19, 24, 1697],
          ]
        : [
            [98 + h * 0.22, 109 + h * 0.22, 1615],
            [95 + h * 0.57, 105 + h * 0.57, height - 37],
            [90 + h, 100 + h, height - 16],
            [79 + h, 89 + h, height - 5],
            [61, 71, height - 1],
            [29, 34, height],
          ]),
      [0, 0, height],
    ];
    const l = profile.length - 1,
      p = l * t,
      i = Math.floor(p),
      f = p - i;
    function param(k) {
      const at = (j) => profile[max(0, min(j, l))][k];
      const a = at(i - 1),
        b = at(i),
        c = at(i + 1),
        d = at(i + 2);
      return (
        b +
        0.5 *
          f *
          (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)))
      );
    }
    const box =
      (round ? 0.02 : 0.08) * smooth(0.2, 0.6, t) * (1 - smooth(0.69, 1, t));
    const r = 1 + box * x * x * z * z;
    const y = param(2);
    const nape = 1 - smooth(1485, 1550, y);
    const taper = smooth(-0.15, -0.9, z);
    const forehead = smooth(0.43, 0.77, z) * (1 - smooth(1582, 1625, y));
    return new Vector3(
      (param(0) - nape * 20) * x * r,
      y,
      -32 +
        param(1) * z * r +
        nape * taper * 30 +
        forehead * 1.25 +
        front *
          (tall ? 2 : 1) *
          smooth(0.08, 0.39, t) *
          (1 - smooth(0.45, 0.73, t)),
    );
  }

  // Stagger and jitter curl centres in surface area, avoiding a polar seam.
  let seed = 103;
  function random() {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const centers = [];
  const size = round ? 19 : tall ? 14 : 13;
  let distance = 0;
  for (let i = 1; i <= 300; i++) {
    const t = i / 300;
    distance += surface(1.7, t).distanceTo(surface(1.7, t - 1 / 300));
    if (distance < size * 0.77) continue;
    distance = 0;
    const n = max(1, Math.round((2 * PI * surface(PI / 2, t).x) / size));
    const offset = random();
    for (let j = 0; j < n; j++) {
      const a = (2 * PI * (j + offset + 0.57 * (random() - 0.5))) / n;
      centers.push({
        c: surface(a, clamp(t + (random() - 0.5) * 0.033)),
        r: size * (0.45 + 0.32 * random()),
        light: random(),
      });
    }
  }
  function curl(v, axis, t) {
    const { x, y, z } = v;
    const volume = smooth(0.15, round ? 0.395 : 0.47, t);
    let d = Infinity,
      next = Infinity,
      main;
    for (const center of centers) {
      const dist = v.distanceToSquared(center.c) / (center.r * center.r);
      if (dist < d) {
        next = d;
        d = dist;
        main = center;
      } else next = min(next, dist);
    }
    const u = sqrt(d),
      gap = smooth(0.01, 0.54, next - d);
    const noise =
      sin(x * 0.6 + y * 0.41) * sin(z * 0.57 - x * 0.38) +
      0.51 * cos(x * 0.88 + y * 0.33 + z * 0.54);
    const bump = clamp(1 - u * 0.75) * (0.75 + 0.25 * gap);
    const lift = round ? 12 : tall ? 6.2 : 4.6;
    const height =
      volume *
      (lift * (bump - 0.24) + noise * 0.68) *
      (0.43 + 0.57 * smooth(1600, 1630, y));
    const band = smooth(0.13, 0.4, t);
    const shine =
      max(0, 1 - abs(u - 0.59) * 5) * main.light * smooth(-2, 5, y - main.c.y);
    const shade =
      0.438 -
      0.14 * band +
      volume *
        (0.26 * bump +
          0.11 * gap +
          0.65 * shine +
          0.058 * noise -
          0.19 * (1 - gap));
    uv.push(max(0.02, min(0.98, shade)), smooth(0.22, 0.76, t));
    normals.push(...axis.toArray());
    points.push(
      ...v.addScaledVector(axis, height).multiplyScalar(0.001).toArray(),
    );
  }
  // Resample along the arc so the taller crown has equally defined curls.
  const steps = [0];
  let arc = 0;
  for (let k = 1; k <= 240; k++) {
    for (const a of [0, PI / 2, PI])
      arc += surface(a, k / 240).distanceTo(surface(a, (k - 1) / 240));
    steps.push(arc);
  }
  for (let i = 0; i < M; i++) {
    const target = (i / M) * arc,
      s = steps.findIndex((v) => v >= target);
    const t = s
      ? (s - 1 + (target - steps[s - 1]) / (steps[s] - steps[s - 1])) / 240
      : 0;
    for (let j = 0; j < N; j++) {
      const a = (2 * PI * j) / N;
      const axis = surface(a + 0.001, t)
        .sub(surface(a - 0.001, t))
        .cross(surface(a, t + 0.001).sub(surface(a, max(0, t - 0.001))))
        .normalize();
      curl(surface(a, t), axis, t);
      const k = i * N + j,
        b = i * N + ((j + 1) % N);
      if (i === M - 1) faces.push(k, b, N * M);
      else faces.push(k, b, k + N, b, b + N, k + N);
    }
  }
  curl(surface(0, 1), new Vector3(0, 1, 0), 1);
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(points, 3));
  g.setIndex(faces);
  g.computeVertexNormals();
  const soft = new Vector3();
  for (let i = 0; i < normals.length; i += 3) {
    soft
      .fromArray(normals, i)
      .lerp(
        new Vector3().fromArray(g.attributes.normal.array, i),
        round ? 0.52 : 0.34,
      )
      .normalize()
      .toArray(normals, i);
  }
  const id = "AllHair-" + name,
    file = id + ".bin";
  const bytes = [points, normals, uv].map((a) =>
    Buffer.from(new Float32Array(a).buffer),
  );
  bytes.push(Buffer.from(new Uint16Array(faces).buffer));
  writeFileSync("public/library/pieces/" + file, Buffer.concat(bytes));
  return {
    id,
    label,
    slot: "AllHair",
    shape: { file, n: points.length / 3, count: faces.length, coils: true },
  };
}
mkdirSync("exports", { recursive: true });
writeFileSync(
  "exports/added-coils.json",
  JSON.stringify(cuts.map(cut), null, 2),
);
