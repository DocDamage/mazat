import {sha256} from '../../../hash.js';
const encode=x=>new TextEncoder().encode(JSON.stringify(x));
export const digest=x=>sha256(encode(x));
export const isId=s=>typeof s==='string'&&/^[a-z][a-z0-9_]{0,39}$/.test(s);
export function ordered(entries){
 const by=new Map();
 for(const e of entries){
  if(!isId(e.uid)||by.has(e.uid))throw Error('Missing or duplicate placement UID');
  by.set(e.uid,e);
 }
 const order=[],slots=new Map(),pending=new Set();
 function visit(uid){
  if(slots.has(uid))return slots.get(uid);
  const e=by.get(uid);
  if(!e||pending.has(uid))throw Error('Missing or cyclic parent '+uid);
  pending.add(uid);
  const parents=e.parents??[];
  if(e.supports!==undefined||!Array.isArray(parents)||new Set(parents).size!==parents.length)throw Error('Use unique parent UIDs');
  const supports=parents.map(visit);
  pending.delete(uid);slots.set(uid,order.length);
  order.push({...e,supports});
  return slots.get(uid);
 }
 [...by.keys()].sort().forEach(visit);
 return order;
}
export async function binding(kit,entries){
 const pieces=[],actions=[],keys=new Set();
 for(const {id:section,kit:k} of kit.sections)for(const r of k.rows){
  const m=/^p(\d+)_(.+)$/.exec(r.id),upper=/^p(\d+)_(.+)$/.exec(section);
  const slot=upper?.[1]??m?.[1],uid=entries[slot]?.uid;
  if(!isId(uid))throw Error('Cannot bind placement '+section+'/'+r.id);
  const logical=uid+'/'+(upper?.[2]??'base')+'/'+(upper?r.id:m[2]);
  if(keys.has(logical))throw Error('Duplicate piece '+logical);
  keys.add(logical);
  pieces.push({logical,section,runtime:r.id,exportName:section+'_'+r.id});
  if(r.motion?.kind==='hinge')actions.push({logical,action:'toggle',group:r.motion.group});
 }
 const revision=await digest(kit.regionIndex);
 return {kind:'mazat-skin-binding',version:1,revision,pieces,actions};
}
// Use the current runtime state as authority. No expression evaluator.
export function dispatch(map,revision,worlds,logical,clear){
 if(map?.version!==1||map.kind!=='mazat-skin-binding'||map.revision!==revision||
    !Array.isArray(map.actions)||!Array.isArray(map.pieces)||typeof clear!=='function')return false;
 const matches=map.actions.filter(a=>a.logical===logical);
 const refs=map.pieces.filter(a=>a.logical===logical);
 if(matches.length!==1||refs.length!==1||matches[0].action!=='toggle')return false;
 const {section,runtime}=refs[0],world=worlds.get(section);
 const g=world?.mechanisms?.byPiece.get(runtime);
 if(!g||g.id!==matches[0].group||g.kind!=='hinge'||g.locked||g.emergency||
    g.value!==g.target||!(world.health.get(runtime)>0)||clear(section,runtime)!==true)return false;
 return world.mechanisms.toggle(runtime);
}
export function committedBatch(map,revision,changes){
 if(map.revision!==revision||changes.length>256)throw Error('Wrong revision or batch too large');
 const seen=new Set();
 return changes.map(({logical,health,maximum})=>{
  const refs=map.pieces.filter(r=>r.logical===logical);
  if(seen.has(logical)||refs.length!==1||![health,maximum].every(Number.isFinite)||
   maximum<=0||health<0||health>maximum)throw Error('Invalid committed state');
  seen.add(logical);
  return {id:refs[0].exportName,normalizedHealth:health/maximum};
 });
}
