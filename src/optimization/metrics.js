// What a model costs to draw, read from the file alone.
export function geometryMetrics(doc) {
  let triangles = 0,
    vertices = 0,
    primitives = 0;
  const counted = new Set();
  for (const mesh of doc.meshes ?? [])
    for (const p of mesh.primitives ?? []) {
      const n = doc.accessors[p.attributes.POSITION].count;
      const count = p.indices === undefined ? n : doc.accessors[p.indices].count;
      // Parts of one mesh often share a vertex buffer.
      if (!counted.has(p.attributes.POSITION)) vertices += n;
      counted.add(p.attributes.POSITION);
      primitives++;
      const mode = p.mode ?? 4;
      triangles +=
        mode === 4 ? Math.floor(count / 3) : mode === 5 || mode === 6 ? Math.max(0, count - 2) : 0;
    }
  return { triangles, vertices, primitives, materials: doc.materials?.length ?? 0 };
}

function pngSize(binary, view) {
  const at = view.byteOffset || 0;
  const h = new DataView(binary.buffer, binary.byteOffset + at, view.byteLength);
  return view.byteLength > 24 && h.getUint32(0) === 0x89504e47
    ? [h.getUint32(16), h.getUint32(20)]
    : null;
}

export function modelMetrics({ doc, binary }) {
  const used = new Set((doc.meshes ?? []).flatMap((m) => m.primitives.map((p) => p.material)));
  // MToon draws an outlined surface a second time.
  let outlines = 0;
  const textures = new Set();
  const collect = (value) => {
    if (!value || typeof value !== "object") return;
    for (const [k, v] of Object.entries(value))
      if (k.endsWith("Texture") && Number.isInteger(v?.index)) textures.add(v.index);
      else collect(v);
  };
  for (const mesh of doc.meshes ?? [])
    for (const p of mesh.primitives) {
      const toon = doc.materials?.[p.material]?.extensions?.VRMC_materials_mtoon;
      if (toon && (toon.outlineWidthMode ?? "none") !== "none" && toon.outlineWidthFactor > 0)
        outlines++;
    }
  for (const i of used) collect(doc.materials?.[i]);
  const images = new Set([...textures].map((i) => doc.textures[i].source));
  let textureBytes = 0,
    largestTexture = 0,
    unmeasured = 0;
  for (const i of images) {
    const view = doc.bufferViews[doc.images[i]?.bufferView];
    const size = view && pngSize(binary, view);
    if (!size) {
      unmeasured++;
      continue;
    }
    // RGBA with mipmaps.
    textureBytes += Math.round((size[0] * size[1] * 4 * 4) / 3);
    largestTexture = Math.max(largestTexture, ...size);
  }
  const geometry = geometryMetrics(doc);
  return {
    ...geometry,
    drawCalls: geometry.primitives + outlines,
    bones: new Set((doc.skins ?? []).flatMap((s) => s.joints)).size,
    morphTargets: Math.max(
      0,
      ...(doc.meshes ?? []).flatMap((m) => m.primitives.map((p) => p.targets?.length ?? 0)),
    ),
    springs: doc.extensions?.VRMC_springBone?.springs?.length ?? 0,
    textures: images.size,
    textureBytes,
    largestTexture,
    unmeasured,
  };
}

// Starting points for tuning, not limits of any engine.
export const budgets = {
  Desktop: { triangles: 75000, drawCalls: 35 },
  Mobile: { triangles: 25000, drawCalls: 20 },
};
export const overBudget = (metrics, name) =>
  Object.keys(budgets[name]).filter((k) => metrics[k] > budgets[name][k]);
