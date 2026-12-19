import { packGlb, readAvatar } from "../avatar.js";
import { provenance } from "./provenance.js";

// What a plain GLB keeps and loses next to the VRM, for the export screen.
export const glbLosses = [
  "Toon shading and outlines",
  "Spring bones",
  "Expression presets (the shape keys stay)",
];

// A standard glTF with skin, shape keys, textures and clips. The source VRM's
// terms move to asset.copyright and asset.extras, since the extension that
// held them is gone.
export function glbProfile(bytes) {
  const { doc: source, binary } = readAvatar(bytes);
  const doc = structuredClone(source);
  const terms = provenance(source);
  const { humanoid } = source.extensions.VRMC_vrm;
  for (const key of Object.keys(doc.extensions)) if (/^VRMC_/.test(key)) delete doc.extensions[key];
  for (const node of doc.nodes ?? []) strip(node);
  for (const m of doc.materials ?? []) {
    const toon = m.extensions?.VRMC_materials_mtoon;
    strip(m);
    // Cel shading is gone, so let the surface take ordinary light.
    if (toon) {
      delete m.extensions?.KHR_materials_unlit;
      if (m.extensions && !Object.keys(m.extensions).length) delete m.extensions;
      const pbr = (m.pbrMetallicRoughness ??= {});
      pbr.metallicFactor = 0;
      pbr.roughnessFactor = Math.max(0.85, pbr.roughnessFactor ?? 1);
    }
  }
  const text = JSON.stringify([doc.nodes, doc.materials, doc.textures, doc.meshes, doc.extensions]);
  for (const key of ["extensionsUsed", "extensionsRequired"]) {
    doc[key] = doc[key]?.filter((name) => text.includes('"' + name + '"'));
    if (!doc[key]?.length) delete doc[key];
  }
  if (!Object.keys(doc.extensions).length) delete doc.extensions;
  const credit = [terms.copyrightInformation, ...terms.authors].filter(Boolean).join(", ");
  doc.asset = {
    ...doc.asset,
    ...(credit && !doc.asset.copyright ? { copyright: credit } : {}),
    extras: {
      ...doc.asset.extras,
      vrmLicense: terms,
      // Engines can still map a humanoid from these bone names.
      humanoid: Object.fromEntries(
        Object.entries(humanoid.humanBones).map(([k, { node }]) => [k, doc.nodes[node].name]),
      ),
    },
  };
  return packGlb(doc, [binary], binary.length);
}
function strip(object) {
  if (!object.extensions) return;
  for (const key of Object.keys(object.extensions))
    if (/^VRMC_/.test(key)) delete object.extensions[key];
  if (!Object.keys(object.extensions).length) delete object.extensions;
}
