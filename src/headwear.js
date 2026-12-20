// Headwear and face wear. Helmets, a hood and a headset sit on the head slot;
// shades, goggles, a visor and masks on the face slot. Like horns they are
// rigid shells skinned to the head bone, drawn in metres on the female head
// and moved onto the male one. Closed helmets hide the hair; the hood is
// cut roomy enough to go over it.
import * as T from "three";
import { enabled } from "./traits.js";
import { builder, toonMaterial } from "./races.js";
import { stream } from "./fit.js";

const { sin, cos, acos, PI, abs, pow, max, min, sign } = Math,
  tau = 2 * PI;
const V = (...a) => new T.Vector3(...a);
const rgb = (h) => h.slice(1).match(/../g).map((x) => parseInt(x, 16));
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * max(0, min(k, 1)));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, x) => {
  const t = max(0, min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const frac = (x) => x - Math.floor(x);

// primary is the shell, secondary the trim, tertiary the visor or lens.
export const headwearDefaults = {
  "visor-helmet": { primary: "#1c1d22", secondary: "#b3202a", tertiary: "#ff3b4a" },
  "heavy-helmet": { primary: "#e8b923", secondary: "#4a4d55", tertiary: "#ffae2b" },
  "racing-helmet": { primary: "#f2f4f5", secondary: "#2f6fe0", tertiary: "#b8f03a" },
  "oni-helmet": { primary: "#a3242a", secondary: "#1e2340", tertiary: "#b44cff" },
  "goggle-helmet": { primary: "#cfd5dc", secondary: "#2a2e35", tertiary: "#39ff88" },
  headset: { primary: "#e7e3f2", secondary: "#2b2633", tertiary: "#ff5fd2" },
  hood: { primary: "#15151a", secondary: "#d4a640", tertiary: "#3a2c18" },
};
export const facewearDefaults = {
  shades: { primary: "#17161a", secondary: "#b9bcc2", tertiary: "#3a0f1a" },
  goggles: { primary: "#3b2b22", secondary: "#b8893a", tertiary: "#e0262e" },
  "vr-visor": { primary: "#2a2440", secondary: "#8b5cf6", tertiary: "#b98cff" },
  "shinobi-mask": { primary: "#2a2d33", secondary: "#3c4048", tertiary: "#2ef2ff" },
  "gas-mask": { primary: "#3d3a33", secondary: "#6b6f5a", tertiary: "#a9d6c9" },
  "half-mask": { primary: "#121215", secondary: "#d4a640", tertiary: "#d4a640" },
};
export const hidesHair = new Set([
  "visor-helmet",
  "heavy-helmet",
  "racing-helmet",
  "oni-helmet",
  "goggle-helmet",
]);
const defaults = { headwearColors: headwearDefaults, facewearColors: facewearDefaults };
export const wearColors = (p, key, style) => ({ ...defaults[key][style], ...p[key] });

// Head centre on the female rig, a little behind the ears.
const C = V(0, 1.43, -0.025);
const perp = (a) => (abs(a.y) < 0.9 ? V(0, 1, 0) : V(1, 0, 0)).cross(a).normalize();

// A point on a squashed egg around the head: th turns from the face (0) to
// the left ear (+x), ph runs down from the crown. off pads every radius.
function egg(r, th, ph, off = 0) {
  const c = r.c ?? C,
    e = r.sq ?? 1,
    pw = (q) => sign(q) * pow(abs(q), e);
  const s = sin(ph),
    sx = s * sin(th),
    sy = cos(ph),
    sz = s * cos(th);
  const v = V(
    c.x + pw(sx) * (r.x + off),
    c.y + pw(sy) * ((sy > 0 ? r.top : r.bottom) + off),
    c.z + pw(sz) * ((sz > 0 ? r.front : r.back) + off),
  );
  // Masks fitted to this face: as wide as the face at each height, and lying
  // over its forward contour, bridged across the nose and eye hollows.
  if (r.fit) {
    const pad = (r.pad ?? 0.008) + off,
      wide = abs(pw(s)) * (r.x + off);
    if (wide > 0) v.x *= min(1, (r.fit.width(v.y) + pad) / wide);
    if (sz > 0) {
      const k = smooth(0, 0.45, sz / max(s, 1e-6));
      v.z = lerp(v.z, max(c.z, r.fit.depth(v.x, v.y) + pad), k);
    }
  } else if (r.jaw) {
    const [w, z] = r.jaw(v.y),
      wide = abs(pw(s)) * (r.x + off),
      deep = abs(pw(s)) * (r.front + off);
    if (wide > 0) v.x *= min(1, (w + off) / wide);
    if (sz > 0 && deep > 0) v.z = c.z + (v.z - c.z) * min(1, (z + off - c.z) / deep);
  }
  return v;
}
// The female face measured from its mesh: half width and centre depth by height.
const table = (rows) => (y) => {
  if (y <= rows[0][0]) return rows[0][1];
  for (let i = 1; i < rows.length; i++)
    if (y <= rows[i][0]) {
      const [y0, a] = rows[i - 1],
        [y1, b] = rows[i];
      return lerp(a, b, (y - y0) / (y1 - y0));
    }
  return rows.at(-1)[1];
};
const faceWidth = table([[1.28, 0.02], [1.3, 0.032], [1.32, 0.046], [1.34, 0.062], [1.36, 0.088], [1.38, 0.097]]);
const faceDepth = table([[1.28, 0.042], [1.3, 0.05], [1.31, 0.054], [1.32, 0.059], [1.34, 0.07], [1.36, 0.078], [1.38, 0.074]]);
const jaw = (pad, front = pad) => (y) => [faceWidth(y) + pad, faceDepth(y) + front];
// A lower edge that rises toward the ears, as a jaw line does.
const chinEdge = (r, y, a, rise = 0.045) => (th) => phiAt(r, y + rise * pow(min(1, abs(th) / a), 2));
// The polar angle at which the egg passes a height.
function phiAt(r, y) {
  const d = y - (r.c ?? C).y,
    q = max(-1, min(1, d / (d > 0 ? r.top : r.bottom)));
  return acos(sign(q) * pow(abs(q), 1 / (r.sq ?? 1)));
}

export function headwear({ model, wig, accessor, textures, p, rig, read }) {
  const { doc } = model;
  const male = rig === "Rimor" || rig === "Tio",
    scale = male ? 1.14 : 1;
  const place = (v) => {
    v.y = (male ? 1.527 : 1.311) + (v.y - 1.311) * scale;
    v.x *= scale;
    v.z *= scale;
    return v;
  };
  const hair = doc.nodes.find((n) => n.name === "Hair" && n.mesh != null);
  const head = doc.skins[hair.skin].joints.indexOf(
    doc.extensions.VRMC_vrm.humanoid.humanBones.head.node,
  );
  const b = builder(accessor);
  // The hair as it is now, back on the female rig. Ornaments such as horns
  // are left out, so only hair decides how far out a headset sits.
  function hairPoints() {
    const pts = [];
    for (const q of wig) {
      if (doc.materials[q.material]?.extras?.ornament) continue;
      const k = q.attributes.POSITION;
      let pos = read?.(k);
      if (!pos) {
        const a = doc.accessors[k],
          v = doc.bufferViews[a.bufferView];
        if ((v.byteOffset || 0) + (a.byteOffset || 0) + a.count * 12 <= model.binary.length) pos = stream(model, k);
      }
      if (!pos) continue;
      for (let i = 0; i < pos.length; i += 3)
        pts.push(V(pos[i] / scale, 1.311 + (pos[i + 1] - (male ? 1.527 : 1.311)) / scale, pos[i + 2] / scale));
    }
    return pts;
  }

  // The face surface as a height field: for rows of height, the half width
  // and the upper hull of the forward profile, so a mask spans the nose
  // rather than dipping into the eyes.
  function faceFit() {
    const y0 = 1.25,
      dy = 0.004,
      ny = 70,
      x0 = -0.13,
      dx = 0.004,
      nx = 66;
    const grid = new Float32Array(ny * nx).fill(-Infinity),
      width = new Float32Array(ny);
    let any = false;
    for (const node of doc.nodes.filter((n) => n.mesh != null))
      for (const q of doc.meshes[node.mesh].primitives) {
        if (!/_Face_\d+_SKIN/.test(doc.materials[q.material]?.name ?? "")) continue;
        const k = q.attributes.POSITION,
          a = doc.accessors[k],
          view = doc.bufferViews[a.bufferView];
        const pos = read?.(k) ?? ((view.byteOffset || 0) + (a.byteOffset || 0) + a.count * 12 <= model.binary.length ? stream(model, k) : null);
        if (!pos) continue;
        for (let i = 0; i < pos.length; i += 3) {
          const x = pos[i] / scale,
            y = 1.311 + (pos[i + 1] - (male ? 1.527 : 1.311)) / scale,
            z = pos[i + 2] / scale;
          const j = Math.round((y - y0) / dy),
            c = Math.round((x - x0) / dx);
          if (j < 0 || j >= ny || c < 0 || c >= nx) continue;
          grid[j * nx + c] = max(grid[j * nx + c], z);
          width[j] = max(width[j], abs(x));
          any = true;
        }
      }
    if (!any) return null;
    // Upper hull of each row's profile, as samples per column.
    const hull = new Float32Array(ny * nx).fill(-Infinity);
    for (let j = 0; j < ny; j++) {
      const pts = [];
      for (let c = 0; c < nx; c++) if (grid[j * nx + c] > -Infinity) pts.push([x0 + c * dx, grid[j * nx + c]]);
      const up = [];
      for (const pt of pts) {
        while (up.length > 1) {
          const [a, b] = [up.at(-2), up.at(-1)];
          if ((b[0] - a[0]) * (pt[1] - a[1]) - (b[1] - a[1]) * (pt[0] - a[0]) >= 0) up.pop();
          else break;
        }
        up.push(pt);
      }
      for (let c = 0, h = 0; c < nx && up.length; c++) {
        const x = x0 + c * dx;
        if (x < up[0][0] || x > up.at(-1)[0]) continue;
        while (h < up.length - 2 && up[h + 1][0] < x) h++;
        const [a, b] = [up[h], up[min(h + 1, up.length - 1)]];
        hull[j * nx + c] = b[0] === a[0] ? a[1] : lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0]));
      }
    }
    // Fill rows the face does not reach from their neighbours.
    for (let j = 1; j < ny; j++) if (!width[j]) width[j] = width[j - 1];
    for (let j = ny - 2; j >= 0; j--) if (!width[j]) width[j] = width[j + 1];
    const row = (y) => {
      const t = max(0, min(ny - 1.001, (y - y0) / dy)),
        j = Math.floor(t);
      return [j, t - j];
    };
    const at = (j, x) => {
      const c = max(0, min(nx - 1, Math.round((x - x0) / dx)));
      let v = hull[j * nx + c];
      // Past the edge of the face, fall away from the last known depth.
      for (let d = 1; v === -Infinity && d < nx; d++) {
        const e = hull[j * nx + max(0, min(nx - 1, c + (x > 0 ? -d : d)))];
        if (e > -Infinity) v = e - d * dx * 0.8;
      }
      return v === -Infinity ? -1 : v;
    };
    return {
      width: (y) => {
        const [j, t] = row(y);
        return lerp(width[j], width[j + 1], t);
      },
      depth: (x, y) => {
        const [j, t] = row(y);
        return lerp(at(j, x), at(j + 1, x), t);
      },
    };
  }
  let fitted;
  const face = (pad) => {
    fitted ??= faceFit() ?? false;
    return fitted ? { fit: fitted, pad } : {};
  };

  // One grid of quads. The winding follows want(), the outward direction at
  // a point, so the toon outline grows away from the surface.
  function patch(n, m, fn, want, wrap = false) {
    const at = (u, t) => fn(u, t)[0];
    const a = at(0.5, 0.5),
      normal = at(0.5 + 0.5 / n, 0.5)
        .sub(a)
        .cross(at(0.5, 0.5 + 0.5 / m).sub(a));
    b.surface(
      n,
      m,
      (u, t) => {
        const [v, x, y] = fn(u, t);
        return [place(v.clone()), x, y];
      },
      normal.dot(want(a)) < 0,
      wrap,
    );
  }
  // A thick strip of the egg between two polar angles that may vary with th.
  function band(r, ta, tb, pa, pb, o = {}) {
    const { n = 48, m = 12, thick = 0.003, off = 0, uv, pole = false, faces = "both" } = o;
    // A full turn keeps a doubled seam column so painted stripes do not smear.
    const round = tb - ta >= tau - 1e-9,
      wrap = false;
    const th = (u) => ta + (tb - ta) * u;
    const ph = (u, t) => lerp(pa(th(u)), pb(th(u)), t);
    const pad = (u, t) => off + (o.offset ? o.offset(th(u), ph(u, t), t) : 0);
    const P = (u, t, d) => egg(r, th(u), ph(u, t), pad(u, t) + d);
    const map = (u, t) => (uv ? uv(u, t) : [u, t]);
    const centre = r.c ?? C;
    if (faces !== "inner")
      patch(n, m, (u, t) => [P(u, t, 0), ...map(u, t)], (q) => q.clone().sub(centre), wrap);
    if (!thick) return;
    if (faces !== "outer")
      patch(n, m, (u, t) => [P(u, t, -thick), ...map(u, t)], (q) => centre.clone().sub(q), wrap);
    if (faces !== "both") return;
    for (const t of [0, 1]) {
      if (t === 0 && pole) continue;
      const e = t ? 1e-3 : -1e-3;
      patch(n, 1, (u, s) => [P(u, t, -thick * s), ...map(u, t)], () => P(0.5, t + e, 0).sub(P(0.5, t, 0)), wrap);
    }
    if (!round)
      for (const u of [0, 1]) {
        const e = u ? 1e-3 : -1e-3;
        patch(m, 1, (t, s) => [P(u, t, -thick * s), ...map(u, t)], () => P(u + e, 0.5, 0).sub(P(u, 0.5, 0)));
      }
  }
  const at = (r, y) => () => phiAt(r, y);
  function tube(points, radius, o = {}) {
    const closed = o.closed ?? false,
      M = o.m ?? 32;
    const curve = new T.CatmullRomCurve3(points.map((q) => (q.isVector3 ? q : V(...q))), closed);
    const frames = curve.computeFrenetFrames(M, closed);
    const mid = curve.getPointAt(0.5);
    patch(
      o.n ?? 10,
      M,
      (u, t) => {
        const k = Math.round(t * M),
          r = typeof radius === "function" ? radius(t) : radius,
          a = u * tau;
        const v = curve
          .getPointAt(min(t, 1))
          .addScaledVector(frames.normals[k], r * cos(a))
          .addScaledVector(frames.binormals[k], r * sin(a));
        return [v, u, t];
      },
      (q) => q.clone().sub(mid),
      true,
    );
  }
  // A capped cylinder from base c along axis.
  function cylinder(c, axis, r, len) {
    const a = axis.clone().normalize(),
      e1 = perp(a),
      e2 = a.clone().cross(e1);
    const pt = (u, h, s = 1) =>
      c
        .clone()
        .addScaledVector(a, h * len)
        .addScaledVector(e1, r * s * cos(u * tau))
        .addScaledVector(e2, r * s * sin(u * tau));
    patch(
      20,
      2,
      (u, t) => [pt(u, t), u, t],
      (q) => {
        const d = q.clone().sub(c);
        return d.sub(a.clone().multiplyScalar(d.dot(a)));
      },
      true,
    );
    for (const h of [0, 1])
      patch(20, 2, (u, s) => [pt(u, h, s), u, s], () => a.clone().multiplyScalar(h ? 1 : -1), true);
  }
  // A domed lens facing nrm.
  function disc(c, nrm, r, bulge = 0) {
    const a = nrm.clone().normalize(),
      e1 = perp(a),
      e2 = a.clone().cross(e1);
    patch(
      24,
      4,
      (u, s) => [
        c
          .clone()
          .addScaledVector(e1, r * s * cos(u * tau))
          .addScaledVector(e2, r * s * sin(u * tau))
          .addScaledVector(a, bulge * (1 - s * s)),
        0.5 + 0.5 * s * cos(u * tau),
        0.5 + 0.5 * s * sin(u * tau),
      ],
      () => a,
      true,
    );
  }
  function ring(c, nrm, R, rt) {
    const a = nrm.clone().normalize(),
      e1 = perp(a),
      e2 = a.clone().cross(e1);
    const pts = [];
    for (let i = 0; i < 24; i++)
      pts.push(c.clone().addScaledVector(e1, R * cos((i / 24) * tau)).addScaledVector(e2, R * sin((i / 24) * tau)));
    tube(pts, rt, { closed: true, m: 48, n: 8 });
  }

  // Materials: flat cel colours with a soft crown light, as the horns have.
  function material(name, paint, o = {}) {
    const k = toonMaterial(doc, textures, name, o.shade ?? [0.6, 0.6, 0.66], o.outline ?? 0.0005, paint, o.size ?? 64);
    if (o.glow) doc.materials[k].emissiveFactor = rgb(o.glow).map((v) => (v / 255) * (o.strength ?? 0.6));
    return k;
  }
  const flat = (hex, light = 0.1) => {
    const c = rgb(hex),
      top = mix(c, [255, 255, 255], light);
    return (u, v) => mix(top, c, v);
  };
  const glass = (hex) => {
    const c = rgb(hex),
      deep = mix(c, [8, 8, 12], 0.82),
      mid = mix(c, [8, 8, 12], 0.5),
      shine = mix(c, [255, 255, 255], 0.45);
    return (u, v) => (abs(u - v + 0.25) < 0.035 ? shine : mix(mid, deep, v));
  };
  const chrome = (hex) => {
    const c = rgb(hex),
      dark = mix(c, [20, 24, 30], 0.45),
      shine = mix(c, [255, 255, 255], 0.6);
    return (u, v) => (abs(v - 0.32) < 0.06 ? shine : v > 0.6 ? dark : c);
  };
  function part(mat, draw) {
    draw();
    if (!b.empty) wig.push(b.flush(mat, head));
  }
  const mirror = (fn) => {
    for (const s of [-1, 1]) fn(s);
  };
  // 1 across the face, 0 behind the ears.
  const facing = (a, b2) => (th) => smooth(cos(a), cos(b2), cos(th));

  // A helmet bowl from the crown down to the nape, cut back over the brow.
  function crown(r, brow, nape, o = {}) {
    const open = facing(o.side ?? 1.3, o.front ?? 0.95);
    const pb = phiAt(r, brow),
      pn = phiAt(r, nape);
    band(r, 0, tau, () => 0, (th) => lerp(pn, pb, open(th)), {
      n: 64,
      m: 22,
      thick: o.thick ?? 0.004,
      pole: true,
      uv: (u, t) => [u, t],
      ...o,
    });
  }
  const strip = (r, a, y0, y1, o) => band(r, -a, a, at(r, y0), at(r, y1), o);
  // Two narrow eye slits that lift toward the temples.
  const slits = (r, y) =>
    mirror((s) => {
      const lift = (th) => 0.012 * max(0, (abs(th) - 0.1) / 0.55);
      const [ta, tb] = s > 0 ? [0.1, 0.65] : [-0.65, -0.1];
      band(r, ta, tb, (th) => phiAt(r, y + 0.002 + lift(th)), (th) => phiAt(r, y - 0.01 + lift(th)), {
        thick: 0.002,
        m: 2,
        n: 12,
        off: 0.0025,
      });
    });

  if (enabled(p.headwear)) {
    const id = p.headwear,
      col = wearColors(p, "headwearColors", id);
    if (id === "visor-helmet") {
      const R = { x: 0.118, top: 0.135, bottom: 0.13, front: 0.108, back: 0.128 };
      part(material("visor helmet", flat(col.primary)), () => {
        crown(R, 1.452, 1.318);
        strip({ ...R, x: 0.122, front: 0.125, bottom: 0.22 }, 1.45, 1.362, 1.292, { thick: 0.004, m: 8 });
      });
      part(material("helmet visor", glass(col.tertiary), { glow: col.tertiary, strength: 0.25 }), () =>
        strip({ ...R, x: 0.121, front: 0.13, top: 0.139, bottom: 0.22 }, 1.28, 1.46, 1.356, { thick: 0.003, m: 8 }),
      );
      part(material("helmet trim", flat(col.secondary)), () => {
        const ridge = [-1.3, -0.9, -0.45, 0, 0.5, 1.0, 1.5, 1.9].map((q) => egg(R, q < 0 ? 0 : PI, abs(q), 0.002));
        tube(ridge, (t) => 0.0055 * min(1, 6 * t, 6 * (1 - t)) + 0.001);
        mirror((s) => cylinder(V(0.112 * s, 1.405, -0.02), V(s, 0, 0), 0.026, 0.014));
      });
    }
    if (id === "heavy-helmet") {
      const R = { x: 0.13, top: 0.145, bottom: 0.135, front: 0.115, back: 0.135, sq: 0.85 };
      part(material("heavy helmet", flat(col.primary)), () => crown(R, 1.455, 1.315));
      const dark = [34, 34, 38],
        yellow = rgb(col.primary);
      part(
        material("hazard stripes", (u, v) => (frac(u * 7 + v * 1.2) < 0.5 ? yellow : dark), { size: 128 }),
        () => strip({ ...R, x: 0.136, front: 0.135, bottom: 0.22 }, 1.5, 1.388, 1.288, { thick: 0.005, m: 8 }),
      );
      part(material("heavy visor", glass(col.tertiary), { glow: col.tertiary, strength: 0.3 }), () =>
        strip({ ...R, x: 0.133, front: 0.132, bottom: 0.22 }, 1.15, 1.458, 1.38, { thick: 0.003, m: 6 }),
      );
      part(material("heavy trim", flat(col.secondary)), () => {
        mirror((s) => cylinder(V(0.122 * s, 1.4, -0.015), V(s, 0, 0), 0.034, 0.026));
        const ridge = [-1.25, -0.8, -0.4, 0, 0.5, 1.0, 1.5, 1.85].map((q) => egg(R, q < 0 ? 0 : PI, abs(q), 0.004));
        tube(ridge, (t) => 0.01 * min(1, 5 * t, 5 * (1 - t)) + 0.002);
      });
    }
    if (id === "racing-helmet") {
      const R = { x: 0.125, top: 0.145, bottom: 0.2, front: 0.12, back: 0.138 };
      const base = rgb(col.primary),
        stripe = rgb(col.secondary),
        line = rgb(col.tertiary);
      part(
        material(
          "racing helmet",
          (u, v) => {
            const d = min(abs(u), abs(u - 0.5), abs(u - 1));
            if (d < 0.035) return stripe;
            if (d < 0.047) return line;
            return v > 0.78 ? stripe : mix(mix(base, [255, 255, 255], 0.1), base, v);
          },
          { size: 128 },
        ),
        () => crown(R, 1.458, 1.29),
      );
      part(material("racing chin bar", flat(col.secondary)), () =>
        strip({ ...R, x: 0.129, front: 0.138, bottom: 0.22 }, 1.4, 1.352, 1.282, { thick: 0.005, m: 8 }),
      );
      part(material("racing visor", glass("#22304d")), () =>
        strip({ ...R, x: 0.128, front: 0.132, top: 0.148, bottom: 0.22 }, 1.32, 1.466, 1.345, { thick: 0.003, m: 10 }),
      );
      part(material("racing spoiler", flat(col.secondary)), () =>
        tube([egg(R, PI - 0.55, 0.78, 0.006), egg(R, PI, 0.72, 0.012), egg(R, PI + 0.55, 0.78, 0.006)], (t) =>
          0.008 * min(1, 5 * t, 5 * (1 - t)) + 0.002,
        ),
      );
    }
    if (id === "oni-helmet") {
      const R = { x: 0.12, top: 0.14, bottom: 0.13, front: 0.11, back: 0.128 };
      const glow = rgb(col.tertiary),
        armour = rgb(col.secondary);
      part(material("oni kabuto", flat(col.secondary)), () => {
        crown(R, 1.455, 1.4);
        band(R, -1.1, 1.1, at(R, 1.47), at(R, 1.445), { thick: 0.003, m: 3, offset: (th, ph, t) => 0.024 * t });
      });
      part(
        material("oni neck guard", (u, v) => (v > 0.8 ? glow : mix(mix(armour, [255, 255, 255], 0.08), armour, v))),
        () => {
          for (let k = 0; k < 3; k++) {
            const top = 1.418 - k * 0.032;
            band(R, 1.0, tau - 1.0, at(R, top), at(R, top - 0.044), {
              thick: 0.003,
              m: 6,
              offset: (th, ph, t) => 0.004 + 0.012 * k + 0.02 * t,
            });
          }
        },
      );
      part(material("oni horns", flat("#c9a14a", 0.2)), () =>
        mirror((s) =>
          tube(
            [
              [0.03 * s, 1.466, 0.074],
              [0.05 * s, 1.51, 0.086],
              [0.075 * s, 1.56, 0.08],
              [0.095 * s, 1.605, 0.06],
              [0.104 * s, 1.64, 0.035],
            ],
            (t) => 0.011 * pow(1 - t, 0.8) + 0.0008,
          ),
        ),
      );
      const red = rgb(col.primary),
        mouth = [26, 10, 12],
        tooth = [246, 240, 226];
      part(
        material(
          "oni mask",
          (u, v) => {
            if (u > 0.33 && u < 0.67 && v > 0.4 && v < 0.64) {
              const f = frac(((u - 0.33) / 0.34) * 8);
              if (v < 0.42 + 0.08 * (1 - abs(2 * f - 1))) return tooth;
              if ((abs(u - 0.41) < 0.018 || abs(u - 0.59) < 0.018) && v < 0.6) return tooth;
              return mouth;
            }
            if (abs(v - 0.3 - 0.25 * abs(u - 0.5)) < 0.012 && abs(u - 0.5) > 0.12) return mix(red, mouth, 0.6);
            return mix(mix(red, [255, 255, 255], 0.08), red, v);
          },
          { size: 128 },
        ),
        () => {
          const menpo = { ...R, x: 0.104, front: 0.125, bottom: 0.22, jaw: jaw(0.013, 0.014), ...face(0.011) };
          band(menpo, -1.35, 1.35, at(menpo, 1.392), chinEdge(menpo, 1.294, 1.35), { thick: 0.004, m: 10 });
        },
      );
      const eyes = { ...R, x: 0.118, front: 0.116, bottom: 0.22 };
      part(material("oni brow", flat("#120f1c", 0)), () => strip(eyes, 1.0, 1.455, 1.388, { thick: 0.002, m: 6 }));
      part(material("oni eyes", flat(col.tertiary), { glow: col.tertiary, strength: 1 }), () => slits(eyes, 1.403));
    }
    if (id === "goggle-helmet") {
      const R = { x: 0.112, top: 0.132, bottom: 0.128, front: 0.1, back: 0.124 };
      part(material("goggle helmet", chrome(col.primary)), () => crown(R, 1.438, 1.33, { side: 1.45, front: 1.0 }));
      part(material("goggle frame", flat(col.secondary)), () => {
        mirror((s) => {
          const n = V(0.25 * s, 0, 1).normalize();
          cylinder(V(0.039 * s, 1.395, 0.084).addScaledVector(n, -0.022), n, 0.03, 0.022);
          cylinder(V(0.106 * s, 1.405, -0.02), V(s, 0, 0), 0.022, 0.014);
        });
        tube([[-0.01, 1.398, 0.083], [0, 1.401, 0.086], [0.01, 1.398, 0.083]], 0.004, { m: 6 });
        band({ x: 0.116, top: 0.128, bottom: 0.128, front: 0.105, back: 0.128 }, 0.62, tau - 0.62, at({ x: 0.116, top: 0.128, bottom: 0.128 }, 1.404), at({ x: 0.116, top: 0.128, bottom: 0.128 }, 1.386), { thick: 0.002, m: 2, n: 48 });
      });
      part(material("goggle lenses", glass(col.tertiary), { glow: col.tertiary, strength: 0.8 }), () =>
        mirror((s) => disc(V(0.039 * s, 1.395, 0.0845), V(0.25 * s, 0, 1), 0.027, 0.005)),
      );
    }
    if (id === "headset") {
      // The band hugs the top of this character's hair in the plane over the
      // ears, and the cups press in against the hair or the head at the sides.
      const hairs = hairPoints(),
        cy = 1.4,
        cz = -0.024,
        tr = 0.0065;
      const slice = hairs.filter((q) => abs(q.z - cz) < 0.028);
      const reach = (a) => {
        const skull = 1 / Math.hypot(sin(a) / 0.096, cos(a) / 0.13);
        let r = skull;
        for (const q of slice) {
          const dx = q.x,
            dy = q.y - cy;
          if (dy < -0.01) continue;
          const d = Math.hypot(dx, dy);
          if (abs(Math.atan2(dx, dy) - a) < 0.07) r = max(r, d);
        }
        return r;
      };
      const side = (s) => {
        let x = 0.098;
        for (const q of hairs)
          if (q.x * s > 0 && abs(q.y - 1.395) < 0.03 && abs(q.z + 0.022) < 0.03) x = max(x, abs(q.x));
        return x + 0.002;
      };
      const cup = { [-1]: side(-1), 1: side(1) };
      const steps = 16,
        angles = Array.from({ length: steps + 1 }, (_, i) => -1.3 + (2.6 * i) / steps),
        raw = angles.map(reach);
      // A light smoothing keeps single strands from denting the band.
      const r = raw.map((v, i) => max(v, ((raw[i - 1] ?? v) + (raw[i + 1] ?? v)) / 2));
      const arc = angles.map((a, i) => [(r[i] + tr) * sin(a), cy + (r[i] + tr) * cos(a), cz]);
      part(material("headset band", flat(col.primary)), () => {
        const ends = (s) => [(cup[s] + 0.012) * s, 1.4, cz];
        tube([ends(-1), ...arc, ends(1)], tr, { m: 64 });
      });
      part(material("headset cups", flat(col.secondary)), () => {
        mirror((s) => cylinder(V(cup[s] * s, 1.395, -0.022), V(s, 0, 0), 0.035, 0.024));
        const x = cup[1] + 0.016;
        tube([[x, 1.37, 0.0], [x - 0.03, 1.345, 0.06], [0.06, 1.335, 0.088]], 0.0028, { m: 16 });
      });
      part(material("headset glow", flat(col.tertiary), { glow: col.tertiary, strength: 0.9 }), () => {
        mirror((s) => ring(V((cup[s] + 0.025) * s, 1.395, -0.022), V(s, 0, 0), 0.026, 0.003));
        cylinder(V(0.06, 1.335, 0.088), V(-0.9, -0.1, 0.4), 0.007, 0.014);
      });
    }
    if (id === "hood") {
      const R = { x: 0.152, top: 0.172, bottom: 0.16, front: 0.135, back: 0.168, c: V(0, 1.42, -0.03) };
      const open = facing(1.35, 0.7),
        pb = phiAt(R, 1.53),
        edge = (th) => lerp(2.35, pb, open(th));
      const drape = (th, ph) => 0.11 * smooth(1.7, 2.6, ph);
      const o = { n: 72, m: 24, pole: true, offset: drape };
      part(material("hood", flat(col.primary, 0.06)), () => band(R, 0, tau, () => 0, edge, { ...o, thick: 0, faces: "outer" }));
      part(material("hood lining", flat(col.tertiary, 0)), () =>
        band(R, 0, tau, () => 0, edge, { ...o, thick: 0, faces: "outer", offset: (th, ph) => drape(th, ph) - 0.004 }),
      );
      part(material("hood trim", flat(col.secondary, 0.25)), () =>
        band(R, 0, tau, (th) => edge(th) - 0.07, (th) => edge(th) + 0.004, {
          n: 72,
          m: 3,
          thick: 0.006,
          offset: (th, ph) => drape(th, ph) + 0.002,
        }),
      );
    }
  }

  if (enabled(p.facewear)) {
    const id = p.facewear,
      col = wearColors(p, "facewearColors", id);
    const lens = (s, z, r, bulge) => disc(V(0.039 * s, 1.394, z), V(0.2 * s, 0, 1), r, bulge);
    if (id === "shades") {
      part(material("shades frame", flat(col.primary, 0.15), { outline: 0.0003 }), () => {
        mirror((s) => {
          ring(V(0.039 * s, 1.394, 0.076), V(0.2 * s, 0, 1), 0.024, 0.0019);
          tube(
            [
              [0.062 * s, 1.398, 0.07],
              [0.088 * s, 1.402, 0.048],
              [0.1 * s, 1.401, 0.0],
              [0.102 * s, 1.39, -0.03],
              [0.098 * s, 1.375, -0.045],
            ],
            0.0016,
            { m: 20, n: 6 },
          );
        });
      });
      part(material("shades bridge", flat(col.secondary, 0.3), { outline: 0.0003 }), () =>
        tube([[-0.0152, 1.398, 0.079], [0, 1.403, 0.082], [0.0152, 1.398, 0.079]], 0.0016, { m: 8, n: 6 }),
      );
      part(material("shades lenses", glass(col.tertiary)), () => mirror((s) => lens(s, 0.076, 0.0235, 0.003)));
    }
    if (id === "goggles") {
      part(material("goggle rims", flat(col.secondary, 0.3)), () => {
        mirror((s) => {
          const n = V(0.22 * s, 0, 1).normalize();
          cylinder(V(0.04 * s, 1.395, 0.084).addScaledVector(n, -0.022), n, 0.028, 0.022);
          ring(V(0.04 * s, 1.395, 0.084), n, 0.028, 0.003);
        });
        tube([[-0.012, 1.398, 0.08], [0, 1.402, 0.083], [0.012, 1.398, 0.08]], 0.003, { m: 8 });
      });
      const strap = { x: 0.13, top: 0.14, bottom: 0.14, front: 0.115, back: 0.148 };
      part(material("goggle strap", flat(col.primary, 0.05)), () =>
        band(strap, 0.66, tau - 0.66, at(strap, 1.404), at(strap, 1.386), { thick: 0.002, m: 2, n: 48 }),
      );
      part(material("goggle glass", glass(col.tertiary), { glow: col.tertiary, strength: 0.3 }), () =>
        mirror((s) => disc(V(0.04 * s, 1.395, 0.0845), V(0.22 * s, 0, 1), 0.026, 0.004)),
      );
    }
    if (id === "vr-visor") {
      const R = { x: 0.106, top: 0.14, bottom: 0.22, front: 0.108, back: 0.11 };
      part(material("vr visor", flat(col.primary, 0.12)), () => strip(R, 1.4, 1.432, 1.362, { thick: 0.012, m: 8 }));
      part(material("vr pods", flat(col.secondary)), () =>
        mirror((s) => cylinder(V(0.1 * s, 1.398, -0.012), V(s, 0, 0), 0.016, 0.016)),
      );
      part(material("vr glow", flat(col.tertiary), { glow: col.tertiary, strength: 1 }), () =>
        strip(R, 1.1, 1.403, 1.389, { thick: 0.002, m: 2, off: 0.003 }),
      );
    }
    if (id === "shinobi-mask") {
      const R = { x: 0.1, top: 0.14, bottom: 0.22, front: 0.122, back: 0.115, jaw: jaw(0.011, 0.011), ...face(0.008) };
      part(material("shinobi mask", flat(col.primary, 0.1)), () =>
        band(R, -1.75, 1.75, at(R, 1.505), chinEdge(R, 1.292, 1.75, 0.06), { thick: 0.003, m: 20 }),
      );
      part(material("shinobi jaw plate", flat(col.secondary, 0.15)), () =>
        band(R, -1.05, 1.05, at(R, 1.352), chinEdge(R, 1.298, 1.05, 0.02), { thick: 0.003, m: 6, off: 0.004 }),
      );
      part(material("shinobi slits", flat(col.tertiary), { glow: col.tertiary, strength: 1 }), () => slits(R, 1.403));
    }
    if (id === "gas-mask") {
      const R = { x: 0.1, top: 0.14, bottom: 0.22, front: 0.12, back: 0.11, jaw: jaw(0.013, 0.014), ...face(0.01) };
      part(material("gas mask", flat(col.primary, 0.08)), () => {
        band(R, -1.5, 1.5, at(R, 1.455), chinEdge(R, 1.3, 1.5), { thick: 0.003, m: 16 });
        const strap = { x: 0.13, top: 0.14, bottom: 0.14, front: 0.11, back: 0.148 };
        for (const y of [1.43, 1.35]) band(strap, 1.4, tau - 1.4, at(strap, y + 0.008), at(strap, y - 0.008), { thick: 0.002, m: 2 });
      });
      part(material("gas mask filters", flat(col.secondary, 0.12)), () => {
        const snout = { x: 0.096, top: 0.14, bottom: 0.22, front: 0.138, back: 0.11, jaw: jaw(0.022, 0.03), ...face(0.024) };
        band(snout, -0.95, 0.95, at(snout, 1.372), chinEdge(snout, 1.302, 0.95, 0.02), { thick: 0.003, m: 8 });
        cylinder(V(0, 1.336, 0.098), V(0, -0.25, 1), 0.022, 0.03);
        mirror((s) => cylinder(V(0.042 * s, 1.33, 0.066), V(0.75 * s, -0.3, 0.65), 0.018, 0.03));
        mirror((s) => cylinder(V(0.039 * s, 1.395, 0.084), V(0.2 * s, 0, 1), 0.025, 0.016));
      });
      part(material("gas mask lenses", glass(col.tertiary), { glow: col.tertiary, strength: 0.2 }), () =>
        mirror((s) => disc(V(0.039 * s, 1.395, 0.1003), V(0.2 * s, 0, 1), 0.022, 0.003)),
      );
    }
    if (id === "half-mask") {
      const R = { x: 0.1, top: 0.14, bottom: 0.22, front: 0.122, back: 0.11, jaw: jaw(0.012, 0.012), ...face(0.009) };
      const base = rgb(col.primary),
        gold = rgb(col.secondary);
      part(
        material(
          "half mask",
          (u, v) => {
            const lines = (frac(u * 6) < 0.05 && v > 0.45) || (abs(v - 0.72) < 0.025 && frac(u * 3 + 0.25) < 0.5);
            return lines ? gold : mix(mix(base, [255, 255, 255], 0.08), base, v);
          },
          { size: 128 },
        ),
        () => band(R, -1.5, 1.5, at(R, 1.37), chinEdge(R, 1.296, 1.5), { thick: 0.003, m: 12 }),
      );
      part(material("half mask trim", flat(col.tertiary, 0.25)), () =>
        strip(R, 1.5, 1.375, 1.364, { thick: 0.003, m: 2, off: 0.002 }),
      );
    }
  }
}
