// The registry is routing, not an alternative avatar validator. It never mutates bytes or recipes.
import { readGlb } from "../avatar.js";
export const kinds = Object.freeze({
  avatar: Object.freeze({id:"avatar", projectExtension:".avatar.json", modelExtension:".vrm"}),
  structure: Object.freeze({id:"structure", projectExtension:".structure.json", modelExtension:".glb"}),
  creature: Object.freeze({id:"creature", projectExtension:".creature-project.json", modelExtension:".glb"})
});
const record = x => x && typeof x === "object" && !Array.isArray(x);
export function kindOf(value) {
  if (value instanceof ArrayBuffer || ArrayBuffer.isView(value)) {
    const bytes = value instanceof ArrayBuffer ? new Uint8Array(value) : new Uint8Array(value.buffer,value.byteOffset,value.byteLength);
    const { doc } = readGlb(bytes);
    const vrm = doc.extensions?.VRMC_vrm;
    const kind = doc.asset?.extras?.mazat?.kind;
    if (vrm) {
      if (kind && kind !== "avatar") throw Error("Conflicting VRM and asset kind");
      return "avatar";
    }
    if (kind === "structure" || kind === "creature") return kind;
    if (kind !== undefined) throw Error("Unknown or invalid binary asset kind");
    // Existing glbProfile deliberately strips VRMC_vrm and retains these fields.
    if (typeof doc.asset?.extras?.humanoid?.head==="string"&&doc.asset?.extras?.vrmLicense) return "avatar"; // export-only, not editable VRM
    return null; // untagged GLB requires explicit classification + validation
  }
  if (!record(value)) throw Error("Expected a project");
  if (Object.hasOwn(value,"kind")) {
    if (!Object.hasOwn(kinds,value.kind)) throw Error("Unknown asset kind: "+value.kind);
    return value.kind;
  }
  if (value.version === 1 && typeof value.base === "string" && typeof value.name === "string") return "avatar";
  if (value.version === 1 && value.capabilities && value.config && value.sockets && value.clips) return "creature"; // V7 sidecar, NOT project
  return null;
}
export function kindDescriptor(value) {
  const k=kindOf(value); if (!k) throw Error("Classify this asset explicitly");
  return kinds[k];
}
export const projectSuffix = project => kindDescriptor(project).projectExtension;
export function assertProjectKind(project, expected) {
  if (kindOf(project)!==expected) throw Error("Expected a "+expected+" project");
  return project;
}
// Keep legacy recipe bytes and JSON shape unchanged. Do not inject kind or schemaVersion into avatars.
export function avatarAdapter({validate,compose,packAvatar,glbProfile}) {
  return {kind:"avatar", validate:(p,lib)=>validate(assertProjectKind(p,"avatar"),lib),
    compose:(p,...args)=>compose(assertProjectKind(p,"avatar"),...args), packAvatar,glbProfile};
}
