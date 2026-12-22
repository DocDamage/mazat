import {selection} from '../catalog.js';
import {profile} from './profiles.js';
import {isId} from './contract.js';
import {padsOf} from './footing.js';
// A lot address survives a reordering of the baked dataset. Any geometry change invalidates the review.
export const lotKey=h=>h.c.map(n=>n.toFixed(3)).join(',');
export function assignLots(model,overrides){
 if(!Array.isArray(overrides))throw Error('Expected reviewed lot array');
 const keys=new Map(),uids=new Set();
 for(const job of overrides){
  if(!isId(job.uid)||uids.has(job.uid)||keys.has(job.key)||job.approved!==true)throw Error('Ambiguous or unapproved lot');
  uids.add(job.uid);keys.set(job.key,job);
 }
 const found=new Set();
 // The ground is levelled under what stands on it. A lot that cannot be built
 // gets no pads here; the tile that builds it reports why.
 const level=h=>{try{return {...h,skinEntry:{...h.skinEntry,pads:padsOf(h)}}}catch{return h}};
 const houses=model.houses.map(h=>{
  const key=lotKey(h),job=keys.get(key);
  if(!job)return h;
  if(found.has(key)||JSON.stringify(job.outline)!==JSON.stringify(h.outline))throw Error('Lot moved, collided or changed: '+key);
  found.add(key);
  if(job.entry){
   const e=job.entry;
   if(e.options?.rooms!==undefined)throw Error('Town lots do not take furnished rooms yet. Remove rooms from '+job.uid);
   if(e.type!=='outline_building'||e.uid!==job.uid||!e.provenance?.sourceHash||
      e.rotation!==0||JSON.stringify(e.options.outline)!==JSON.stringify(h.outline))throw Error('Imported building footprint differs from the reviewed lot');
   const p=profile(e.options.skin);
   if(e.style!==p.style||e.material!==p.material)throw Error('Prefab does not match profile');
   return level({...h,material:e.material,options:e.options,skinEntry:{uid:e.uid,style:e.style,provenance:e.provenance}});
  }
  const p=profile(job.region);
  selection('outline_building',p.style,'standard',p.material);
  if(!Number.isInteger(job.seed)||job.seed<0||job.seed>2147483647)throw Error('Supply a stable lot seed');
  if(job.front!==undefined&&(!Number.isInteger(job.front)||job.front<0||job.front>=h.outline.length))throw Error('Lot front must be an outline edge: '+job.uid);
  return level({...h,material:p.material,skinEntry:{uid:job.uid,style:p.style},
   options:{...h.options,...(job.artPass===undefined?{}:{artPass:job.artPass}),...(job.front===undefined?{}:{front:job.front}),skin:p.id,seed:job.seed,roof:p.roof,porch:p.porch,chimney:p.chimney,widowsWalk:p.widowsWalk}});
 });
 if(found.size!==keys.size)throw Error('Unmatched lot');
 return {...model,houses};
}
