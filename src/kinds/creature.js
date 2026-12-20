// V7 is the authority for rig/capabilities/clip/socket validation. The new
// project envelope references a catalog asset; it does not replace the V7 sidecar.
import {kindOf} from "./index.js";
import {sha256} from "./structure/hash.js";
const id=/^[a-zA-Z][a-zA-Z0-9_-]{0,79}$/;
const hash=/^[a-f0-9]{64}$/;
export function validateCreatureProject(p,catalog) {
  if (kindOf(p)!=="creature" || p.kind!=="creature" || p.schemaVersion!==1) throw Error("Expected a creature project, not a V7 manifest");
  if (!id.test(p.creatureId)||!hash.test(p.sha256)||typeof p.name!=="string"||!p.name.trim()||p.name.length>100) throw Error("Invalid creature reference");
  const entry=catalog.find(r=>r.id===p.creatureId);
  if(!entry||entry.sha256!==p.sha256)throw Error("Creature missing or catalog revision differs");
  return {project:structuredClone(p),record:entry};
}
export async function buildCreature(project,catalog,loadVerified,validateManifest) {
  const {record}=validateCreatureProject(project,catalog);
  const {bytes,manifest}=await loadVerified(record);
  if(await sha256(bytes)!==record.sha256 || (record.bytes!==undefined&&bytes.byteLength!==record.bytes))throw Error("Creature bytes differ from catalog");
  const tagged=kindOf(bytes);if(tagged!==null&&tagged!=="creature")throw Error("Not a creature GLB");
  const validated=validateManifest(manifest);
  if(validated.id!==record.id)throw Error("Creature manifest mismatch");
  // Preserve source GLB exactly, including skins, animations, morphs, names.
  return {kind:"creature",bytes,manifest:validated,record};
}
