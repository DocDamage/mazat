import { packGlb, readGlb } from "../avatar.js";

const components = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const sizes = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };

// Correct the buffer descriptions that shape edits leave behind. Only the JSON
// changes. Every vertex, index and image byte stays where it was.
export function conform(bytes) {
  const { doc, binary } = readGlb(bytes);
  const vertex = new Set();
  for (const mesh of doc.meshes ?? [])
    for (const p of mesh.primitives)
      for (const set of [p.attributes, ...(p.targets ?? [])])
        for (const [name, i] of Object.entries(set)) {
          vertex.add(i);
          // glTF needs bounds on positions only. Those on normals go stale.
          if (name === "NORMAL" || name === "TANGENT") {
            delete doc.accessors[i].min;
            delete doc.accessors[i].max;
          }
        }
  const uses = new Map();
  for (const i of vertex) {
    const { bufferView } = doc.accessors[i];
    if (bufferView !== undefined) uses.set(bufferView, (uses.get(bufferView) ?? 0) + 1);
  }
  for (const i of vertex) {
    const a = doc.accessors[i],
      v = doc.bufferViews[a.bufferView];
    const size = sizes[a.componentType] * components[a.type];
    if (!v || v.byteStride || v.extensions || !size || uses.get(a.bufferView) < 2) continue;
    const { name, byteOffset = 0, ...rest } = v;
    const at = byteOffset + (a.byteOffset ?? 0);
    a.bufferView =
      doc.bufferViews.push({ ...rest, byteOffset: at, byteLength: a.count * size }) - 1;
    delete a.byteOffset;
  }
  return packGlb(doc, [binary], binary.length);
}
