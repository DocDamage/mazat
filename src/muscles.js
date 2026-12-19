import { decode, encode, convertIndexedToRgb } from "fast-png";

// Muscle lines are painted into the body skin, so they travel with every export
// and any clothing layer covers them. Both fitted rigs share one texture layout.
// On the front the center is u = 0.5, the navel is at v = 0.41 and the rib arch
// starts near v = 0.31. The back is two mirrored strips that meet along the
// spine at u = 0.242 and 0.758.
const navel = 0.41,
  spine = 0.242;
// One metre across the back covers less of the texture than one metre down it.
const across = 1.75;
// These are painted. "pecs", "abs" and "lats" are shaped in sculpt.js, live.
const lines = [
  "pecLines",
  "abLines",
  "obliques",
  "backLines",
  "armLines",
  "legLines",
];
const styles = ["pecStyle", "abRows", "abStyle", "backStyle"];
export const muscleKey = (values = {}) =>
  lines.some((k) => values[k])
    ? [...lines, ...styles].map((k) => values[k] ?? "").join()
    : "";

// A tapered pen stroke through points, as [x, y, width] in texture units.
// Nothing reaches further than this from a stroke.
const reach = 0.02;
function segments(points) {
  return points.slice(1).map(([bx, by, bw], i) => {
    const [ax, ay, aw] = points[i],
      dx = bx - ax,
      dy = by - ay;
    return { ax, ay, aw, dx, dy, dw: bw - aw, span: dx * dx + dy * dy || 1 };
  });
}
// Sort strokes into a grid, so each texel only meets the ones beside it.
function easel(groups) {
  const cells = new Map(),
    id = (x, y) => Math.floor(x / reach) * 4096 + Math.floor(y / reach);
  for (const [strength, lines] of groups)
    if (strength)
      for (const line of lines)
        for (const s of segments(line)) {
          const x0 = Math.min(s.ax, s.ax + s.dx) - reach,
            x1 = Math.max(s.ax, s.ax + s.dx) + reach,
            y0 = Math.min(s.ay, s.ay + s.dy) - reach,
            y1 = Math.max(s.ay, s.ay + s.dy) + reach;
          for (let x = Math.floor(x0 / reach); x * reach <= x1; x++)
            for (let y = Math.floor(y0 / reach); y * reach <= y1; y++) {
              const key = x * 4096 + y;
              if (!cells.has(key)) cells.set(key, []);
              cells.get(key).push({ ...s, strength });
            }
        }
  return (x, y) => {
    let best = 0;
    for (const s of cells.get(id(x, y)) ?? []) {
      const u = Math.max(
        0,
        Math.min(1, ((x - s.ax) * s.dx + (y - s.ay) * s.dy) / s.span),
      );
      const ex = x - s.ax - u * s.dx,
        ey = y - s.ay - u * s.dy,
        square = ex * ex + ey * ey;
      if (square > reach * reach) continue;
      const w = s.aw + s.dw * u,
        d = Math.sqrt(square);
      // A firm core with a soft shadow beside it.
      const core = 1 - Math.min(1, Math.max(0, (d - w * 0.5) / 0.0007));
      const blur = Math.min(0.009, w * 3.2 + 0.0026);
      const soft = Math.exp(-square / (blur * blur));
      best = Math.max(
        best,
        s.strength *
          Math.min(1, w / 0.0012) *
          Math.max(0.72 * core, 0.4 * soft),
      );
    }
    return best;
  };
}
// Sample a curve into a tapered stroke, thickest in the middle.
function curve(x, y, width, count = 10) {
  return Array.from({ length: count + 1 }, (_, i) => {
    const t = i / count;
    return [x(t), y(t), width * Math.sin(Math.PI * (0.06 + 0.88 * t)) ** 0.8];
  });
}
// A smooth tapered stroke through a few points.
function ink(width, ...points) {
  const at = (k, t) => {
    const s = t * (points.length - 1),
      i = Math.min(points.length - 2, Math.floor(s)),
      f = s - i;
    const p = (j) => points[Math.max(0, Math.min(points.length - 1, j))][k];
    const [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
    return (
      b +
      0.5 *
        f *
        (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)))
    );
  };
  return curve(
    (t) => at(0, t),
    (t) => at(1, t),
    width,
    6 * (points.length - 1),
  );
}
const mix = (a, b, t) => a + (b - a) * t;

// Styles: even blocks, blocks offset from side to side, or a tapering V.
function stomach(rows, style, side) {
  const n = rows / 2 - 1,
    top = 0.314,
    step = (navel - 0.004 - top) / n,
    shift = style === 1 && side < 0 ? 0.3 * step : 0;
  // The outer edge of the muscle narrows below the navel.
  const edge = (v) =>
    (v < navel ? 0.05 - 0.04 * (v - 0.31) : 0.046 - 0.3 * (v - navel)) *
    (style === 2 ? mix(1.2, 0.62, (v - 0.31) / 0.15) : 1);
  // Each block of muscle bows out between its tendons.
  const bow = (v) =>
    edge(v) + 0.0045 * Math.abs(Math.sin((Math.PI * (v - top - shift)) / step));
  const out = [
    curve(
      () => 0,
      (t) => mix(0.318, 0.402, t),
      0.0013,
    ),
    curve(
      () => 0,
      (t) => mix(0.42, 0.452, t),
      0.0008,
    ),
    // Rib arch.
    curve(
      (t) => mix(0.005, 0.064, t),
      (t) => 0.313 + 0.034 * t ** 1.9,
      0.0011,
    ),
  ];
  for (let i = 0; i <= n; i++) {
    const from = top + step * i + shift,
      to = Math.min(0.462, from + step);
    if (to - from < 0.01) continue;
    // The ribs already close the outer edge of the first block.
    const start = i ? from + step * 0.08 : Math.max(from + step * 0.35, 0.334);
    const end = to - step * 0.06;
    if (start < end - 0.006)
      out.push(
        curve(
          (t) => bow(mix(start, end, t)),
          (t) => mix(start, end, t),
          i === n ? 0.0007 : 0.001,
        ),
      );
    if (i)
      out.push(
        curve(
          (t) => mix(i === n ? 0.008 : 0.002, edge(from) - 0.004, t),
          (t) => from + 0.003 * Math.sin(Math.PI * t) - 0.006 * t * t,
          0.0012,
        ),
      );
  }
  return out;
}
const sides = [0, 1, 2].map((i) =>
  curve(
    (t) => 0.083 - 0.004 * i - 0.023 * t,
    (t) => 0.344 + 0.02 * i + 0.014 * t + 0.004 * Math.sin(Math.PI * t),
    0.0011,
  ),
);

// The male chest: the lower border up to the armpit, the breastbone, and a
// faint split between the upper and lower fibers.
const breastbone = curve(
  () => 0,
  (t) => mix(0.2, 0.28, t),
  0.0011,
);
const split = ink(0.0005, [0.012, 0.233], [0.04, 0.219], [0.066, 0.213]);
const rounded = [
  [0.007, 0.28, 0.0003],
  [0.02, 0.2845, 0.001],
  [0.036, 0.2835, 0.0014],
  [0.053, 0.2775, 0.0015],
  [0.068, 0.2685, 0.0014],
  [0.08, 0.256, 0.0013],
  [0.0875, 0.242, 0.001],
  [0.09, 0.224, 0.0002],
];
const chest = [
  [rounded, breastbone, split],
  // A flat shelf with a firm outer corner.
  [
    ink(
      0.0016,
      [0.004, 0.283],
      [0.03, 0.285],
      [0.058, 0.281],
      [0.079, 0.273],
      [0.088, 0.257],
      [0.091, 0.222],
    ),
    breastbone,
    split,
  ],
  // Fibers fan from the breastbone to the shoulder.
  [
    rounded,
    breastbone,
    ...[0, 1, 2, 3, 4].map((i) =>
      ink(
        0.0007,
        [0.006, 0.214 + 0.0135 * i],
        [0.034, 0.213 + 0.0125 * i],
        [0.066 + 0.002 * i, 0.209 + 0.0085 * i],
      ),
    ),
  ],
];

// Back patterns in metres: distance from the spine, then down the texture.
const column = ink(0.0016, [0, 0.165], [0, 0.3], [0, 0.44]);
const loins = ink(0.0011, [0.026, 0.345], [0.033, 0.39], [0.025, 0.44]);
const blade = ink(
  0.0014,
  [0.042, 0.196],
  [0.052, 0.238],
  [0.085, 0.262],
  [0.126, 0.246],
);
const trapezius = ink(
  0.0013,
  [0.002, 0.325],
  [0.028, 0.278],
  [0.048, 0.236],
  [0.082, 0.192],
);
const backs = [
  [
    column,
    loins,
    blade,
    trapezius,
    ink(0.0011, [0.066, 0.212], [0.098, 0.226], [0.13, 0.228]),
    // The lower border of the lats.
    ink(0.0015, [0.132, 0.272], [0.108, 0.33], [0.06, 0.385], [0.014, 0.425]),
  ],
  // Lats spread like wings, with fibers running into the waist.
  [
    column,
    loins,
    blade,
    trapezius,
    ink(0.0019, [0.142, 0.25], [0.132, 0.31], [0.084, 0.38], [0.012, 0.438]),
    ...[0, 1, 2, 3].map((i) =>
      ink(
        0.0009,
        [0.126 - 0.018 * i, 0.272 + 0.004 * i],
        [0.1 - 0.017 * i, 0.322 + 0.006 * i],
        [0.048 - 0.01 * i, 0.378 + 0.004 * i],
      ),
    ),
  ],
  // The Demon. Tensed muscle gathers into a snarling face: the shoulder blades
  // frown over hollow eyes, and the small of the back bares its teeth. The waist
  // narrows, so its lower half is drawn wide.
  [
    ink(0.0018, [0, 0.165], [0, 0.21], [0, 0.262]),
    // Brows, driven down to the spine.
    ink(0.0062, [0.009, 0.266], [0.036, 0.25], [0.076, 0.215], [0.13, 0.196]),
    ink(0.0018, [0.01, 0.246], [0.034, 0.226], [0.062, 0.198], [0.084, 0.174]),
    ink(0.0012, [0.05, 0.226], [0.084, 0.198], [0.118, 0.18]),
    // The shadow under each shoulder blade.
    ink(0.0125, [0.034, 0.272], [0.058, 0.263], [0.092, 0.239]),
    ink(0.0018, [0.02, 0.284], [0.052, 0.288], [0.09, 0.27], [0.122, 0.236]),
    // Bridge and flare beside the spine.
    ink(0.0022, [0.014, 0.282], [0.011, 0.305], [0.024, 0.326], [0.042, 0.33]),
    // Lats drag the cheeks back.
    ink(0.0028, [0.046, 0.312], [0.088, 0.324], [0.118, 0.356], [0.112, 0.41]),
    ink(0.002, [0.076, 0.3], [0.114, 0.306], [0.135, 0.336]),
    ink(0.0015, [0.1, 0.28], [0.132, 0.284], [0.146, 0.31]),
    // Strands of the lower back, clenched like teeth between two folds.
    ink(0.0042, [0.004, 0.352], [0.04, 0.344], [0.076, 0.352], [0.104, 0.384]),
    ink(0.0028, [0.008, 0.424], [0.046, 0.422], [0.08, 0.41], [0.104, 0.384]),
    ...[0, 0.023, 0.046, 0.068].map((x, i) =>
      ink(
        0.0024 - 0.0003 * i,
        [x, 0.352 + 0.002 * i],
        [x * 1.05, 0.385],
        [x * 0.95, 0.426 - 0.006 * i],
      ),
    ),
  ],
];

// Limb lines are drawn on the limb itself, as [distance along it, angle around
// it]. The first joint is 0, the elbow or knee 1 and the wrist or ankle 2. An
// angle of 0 faces forward, a quarter turn faces outward and a half turn back.
const round = (length, radius, width, ...points) =>
  ink(width, ...points.map(([h, angle]) => [h * length, angle * radius]));
const armScale = [0.24, 0.036];
const arm = (...a) => round(...armScale, ...a);
const armLines = [
  // Deltoid, closing to a point on the outside of the arm.
  arm(0.0016, [0.06, 0], [0.22, 0.45], [0.42, 1.35]),
  arm(0.0015, [0.06, 3.1], [0.22, 2.6], [0.42, 1.65]),
  arm(0.0008, [0.02, 1.1], [0.18, 1.25], [0.34, 1.45]),
  // Biceps, with its outer groove and lower end.
  arm(0.0014, [0.46, 1.4], [0.7, 1.15], [0.94, 0.95]),
  arm(0.0012, [0.84, 0.8], [0.93, 0.1], [0.86, -0.6]),
  arm(0.0006, [0.45, 0.1], [0.65, 0.1], [0.82, 0.05]),
  arm(0.0012, [0.34, -0.85], [0.6, -0.85], [0.88, -0.7]),
  // Triceps horseshoe.
  arm(0.0012, [0.36, 3.14], [0.5, 3.14], [0.64, 3.14]),
  arm(0.0015, [0.5, 2.1], [0.7, 2.35], [0.82, 3.14], [0.7, 3.9], [0.5, 4.2]),
  // Forearm.
  arm(0.0014, [0.98, 1], [1.18, 0.6], [1.5, 0.35], [1.78, 0.4]),
  arm(0.0011, [1.06, 1.7], [1.35, 1.55], [1.72, 1.55]),
  arm(0.0011, [1.08, 2.5], [1.38, 2.25], [1.74, 2.05]),
  arm(0.0009, [1.1, -0.45], [1.4, -0.4], [1.76, -0.2]),
];
const legScale = [0.39, 0.06];
const leg = (...a) => round(...legScale, ...a);
const legLines = [
  // The front of the thigh: the long middle muscle, its outer neighbour and
  // the teardrop above the inside of the knee.
  leg(0.0016, [0.32, 0.6], [0.58, 0.55], [0.84, 0.32]),
  leg(0.0013, [0.4, -0.35], [0.62, -0.35], [0.82, -0.22]),
  leg(0.0017, [0.64, -0.95], [0.82, -1.05], [0.93, -0.75], [0.9, -0.32]),
  leg(0.0014, [0.72, 1.1], [0.87, 0.95], [0.92, 0.45]),
  leg(0.0011, [0.34, 1.55], [0.6, 1.6], [0.88, 1.5]),
  // Kneecap.
  leg(
    0.0011,
    [0.98, 0.48],
    [1.05, 0.28],
    [1.07, 0],
    [1.05, -0.28],
    [0.98, -0.48],
  ),
  // Hamstrings.
  leg(0.0014, [0.42, 3.14], [0.66, 3.14], [0.9, 3.14]),
  leg(0.0012, [0.5, 2.35], [0.74, 2.4], [0.96, 2.2]),
  leg(0.0012, [0.56, 3.95], [0.76, 3.9], [0.96, 4.1]),
  // Shin, then the two heads of the calf.
  leg(0.0011, [1.14, -0.2], [1.45, -0.2], [1.76, -0.1]),
  leg(0.0012, [1.1, 0.85], [1.36, 0.95], [1.72, 0.65]),
  leg(0.0014, [1.08, 3.14], [1.26, 3.14], [1.4, 3.14]),
  leg(0.0016, [1.22, 1.75], [1.41, 2.3], [1.42, 3]),
  leg(0.0016, [1.24, 4.5], [1.48, 4], [1.44, 3.28]),
  leg(0.0009, [1.48, 2.1], [1.62, 2.35], [1.76, 2.6]),
];
// Find the limb and the place on it for a point of the resting body.
function limbs(rig) {
  const wrap = (angle) => (angle < -1.3 ? angle + 2 * Math.PI : angle);
  const along = (p, a, b, c, axis) => {
    const upper = (p[axis] - a[axis]) / (b[axis] - a[axis]);
    return upper < 1 ? upper : 1 + (p[axis] - b[axis]) / (c[axis] - b[axis]);
  };
  const center = (h, a, b, c, k) =>
    h < 1
      ? mix(a[k], b[k], Math.max(0, h))
      : mix(b[k], c[k], Math.min(1, h - 1));
  const { arm, elbow, wrist, hip, knee, ankle } = rig;
  return {
    arm: {
      lines: armLines,
      scale: armScale,
      within: (p) => p.x > arm.x - 0.03 && p.y > hip.y + 0.12,
      place(p) {
        const h = along(p, arm, elbow, wrist, "x");
        return [
          h,
          wrap(
            Math.atan2(
              p.y - center(h, arm, elbow, wrist, "y"),
              p.z - center(h, arm, elbow, wrist, "z"),
            ),
          ),
        ];
      },
    },
    leg: {
      lines: legLines,
      scale: legScale,
      within: (p) => p.y < hip.y && p.x < hip.x + 0.16,
      place(p) {
        const h = along(p, hip, knee, ankle, "y");
        return [
          h,
          wrap(
            Math.atan2(
              p.x - center(h, hip, knee, ankle, "x"),
              p.z - center(h, hip, knee, ankle, "z"),
            ),
          ),
        ];
      },
    },
  };
}
// Walk every texel of the triangles on a limb and draw what crosses it.
function paintLimb(
  { lines, scale, within, place },
  body,
  size,
  strength,
  shade,
) {
  const { pos, uv, indices } = body,
    [width, height] = size,
    done = new Uint8Array(width * height);
  const draw = easel([[strength, lines]]);
  const p = { x: 0, y: 0, z: 0 };
  for (let k = 0; k < indices.length; k += 3) {
    const [a, b, c] = indices.subarray(k, k + 3);
    const inside = [a, b, c].every((i) =>
      within({ x: Math.abs(pos[3 * i]), y: pos[3 * i + 1], z: pos[3 * i + 2] }),
    );
    if (!inside) continue;
    const [ax, ay, bx, by, cx, cy] = [a, b, c].flatMap((i) => [
      uv[2 * i] * width - 0.5,
      uv[2 * i + 1] * height - 0.5,
    ]);
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (!area) continue;
    // Spill two texels over island edges so filtering leaves no bright seams.
    const pad =
      (2 * Math.hypot(bx - ax, by - ay, cx - ax, cy - ay)) / Math.abs(area);
    const edge = -Math.min(1, pad);
    const x1 = Math.min(width - 1, Math.max(ax, bx, cx) + 2),
      y1 = Math.min(height - 1, Math.max(ay, by, cy) + 2);
    for (
      let y = Math.max(0, Math.floor(Math.min(ay, by, cy) - 2));
      y <= y1;
      y++
    )
      for (
        let x = Math.max(0, Math.floor(Math.min(ax, bx, cx) - 2));
        x <= x1;
        x++
      ) {
        if (done[y * width + x]) continue;
        const v = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / area,
          w = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / area,
          u = 1 - v - w;
        if (u < edge || v < edge || w < edge) continue;
        const solid = u >= 0 && v >= 0 && w >= 0;
        p.x = Math.abs(u * pos[3 * a] + v * pos[3 * b] + w * pos[3 * c]);
        p.y = u * pos[3 * a + 1] + v * pos[3 * b + 1] + w * pos[3 * c + 1];
        p.z = u * pos[3 * a + 2] + v * pos[3 * b + 2] + w * pos[3 * c + 2];
        const [h, angle] = place(p),
          amount = draw(h * scale[0], angle * scale[1]);
        // Let a texel inside another triangle replace a spilled one.
        if (solid || amount > 0.004) done[y * width + x] = 1;
        shade(x, y, amount);
      }
  }
}

// "body" holds the resting skin mesh and joints. Only the limbs need it.
export function paintMuscles(png, values, body) {
  const image = decode(png),
    { width, height } = image;
  const data = image.palette ? convertIndexedToRgb(image) : image.data;
  const channels = data.length / (width * height);
  const level = (k) => (values[k] ?? 0) / 100;
  const shade = (x, y, amount) => {
    if (amount < 0.004) return;
    const i = (y * width + x) * channels;
    for (let k = 0; k < 3; k++)
      data[i + k] = Math.round(
        data[i + k] * (1 - amount * [0.34, 0.5, 0.5][k]),
      );
  };
  // Cover the rows from v0 to v1 and "wide" either side of a center line.
  function paint(v0, v1, wide, scale, groups, place) {
    const draw = easel(groups);
    for (let y = Math.floor(v0 * height); y < v1 * height; y++)
      for (let x = 0; x < wide * width; x++)
        place(x, y, draw(((x + 0.5) / width) * scale, (y + 0.5) / height));
  }
  if (level("pecLines") || level("abLines") || level("obliques"))
    for (const side of [1, -1])
      paint(
        level("pecLines") ? 0.18 : 0.3,
        0.475,
        0.098,
        1,
        [
          [level("pecLines"), chest[values.pecStyle ?? 0]],
          [
            level("abLines"),
            stomach(values.abRows ?? 6, values.abStyle ?? 0, side),
          ],
          [level("obliques"), sides],
        ],
        (x, y, amount) =>
          shade(side > 0 ? width / 2 + x : width / 2 - 1 - x, y, amount),
      );
  if (level("backLines")) {
    const start = Math.floor(spine * width);
    paint(
      0.15,
      0.455,
      0.086,
      across,
      [[level("backLines"), backs[values.backStyle ?? 0]]],
      (x, y, amount) => {
        shade(start + x, y, amount);
        shade(width - 1 - start - x, y, amount);
        // Bleed past the seam so filtering leaves no bright thread.
        if (x < 3) {
          shade(start - 1 - x, y, amount);
          shade(width - start + x, y, amount);
        }
      },
    );
  }
  if (body && (level("armLines") || level("legLines"))) {
    const parts = limbs(body.rig);
    for (const key of ["arm", "leg"])
      if (level(key + "Lines"))
        paintLimb(
          parts[key],
          body,
          [width, height],
          level(key + "Lines"),
          shade,
        );
  }
  return encode({ width, height, channels, data }, { zlib: { level: 1 } });
}
