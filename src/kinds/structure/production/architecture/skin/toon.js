import {MeshToonMaterial} from 'three';
// Only alter untextured opaque structure preview materials. Reversible and view-only.
export function toon(room){
 const originals=new Map(),converted=new Map();
 const convert=m=>{
  if(!m?.isMeshStandardMaterial||m.transparent||m.map||m.normalMap||m.alphaMap||m.roughnessMap||m.metalnessMap)return m;
  if(!converted.has(m))converted.set(m,new MeshToonMaterial({
   color:m.color,side:m.side,vertexColors:m.vertexColors,emissive:m.emissive
  }));
  return converted.get(m);
 };
 room.group.traverse(o=>{
  if(!o.isMesh)return;
  originals.set(o,o.material);
  o.material=Array.isArray(o.material)?o.material.map(convert):convert(o.material);
 });
 const release=room.dispose;
 room.dispose=()=>{
  for(const [mesh,m] of originals)mesh.material=m;
  for(const m of converted.values())m.dispose();
  originals.clear();converted.clear();release();
 };
}
