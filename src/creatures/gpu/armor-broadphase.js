import {SurfaceField} from '../collision/surface.js';
import {CapsuleField} from '../collision/runtime.js';
import {solveRigid} from '../collision/solver.js';
import {encodeBounds} from './broadphase.js';
import {overlap} from '../physics-workers/physics-lod.js';
function padded(min,max,p){return [min.x-p,min.y-p,min.z-p,max.x+p,max.y+p,max.z+p]}
function boundsFor(f,profile){
 // Only the built-in, finite, bounded fields admit this proof. Swept
 // environment/custom fields remain in every vertex candidate list.
 if(f.constructor===SurfaceField&&f.root&&!f.root.bounds.isEmpty()){
  const p=Math.max(.06,profile.margin)+1e-6;
  return padded(f.root.bounds.min,f.root.bounds.max,p);
 }
 if(f.constructor===CapsuleField&&Number.isFinite(f.r)&&f.r>=0){
  const p=f.r+profile.margin+1e-6;
  return padded(f.a.clone().min(f.b),f.a.clone().max(f.b),p);
 }
 return null;
}
// Rigid armor moves by a single displacement clamped to profile.limit at
// every iteration. This bound is NOT sound for flexible intermediate poses.
export async function armorCandidates(compute,base,fields,profile){
 if(!compute?.healthy||!Number.isFinite(profile.limit)||profile.limit<0||!Number.isFinite(profile.margin)||profile.margin<0)return null;
 const supported=fields.map(f=>boundsFor(f,profile)),map=[],boxes=[];
 for(let i=0;i<supported.length;i++)if(supported[i]){map.push(i);boxes.push(supported[i])}
 const n=base.length,m=boxes.length;if(!n||!m||n*m>1048576)return null;
 const q=base.map(p=>padded(p,p,profile.limit+1e-6)),query=encodeBounds(q),field=encodeBounds(boxes);
 if(!query||!field)return null;
 const flags=await compute.run('contact-flags',[query,field],n*m*4,n*m,Uint32Array);
 if(flags.length!==n*m||flags.some(x=>x>1))throw Error('Invalid GPU armor candidate flags');
 const indices=new Map(map.map((i,j)=>[i,j]));
 // A cheap exact CPU AABB confirmation for negative flags prevents a
 // malformed GPU result or numerical boundary from suppressing a contact.
 // All accepted candidates retain original field order and narrow phase.
 return q.map((b,i)=>fields.filter((f,k)=>!indices.has(k)||flags[i*m+indices.get(k)]||overlap(b,supported[k])));
}
export class GpuArmorBroadphase{
 constructor(compute){this.compute=compute;this.stats={jobs:0,accepted:0,fallbacks:0,culled:0}}
 async solve(job){
  const local=()=>solveRigid(job.base,job.contacts,job.profile);
  if(!this.compute?.healthy||job.r!=='armor')return local();
  try{
   this.stats.jobs++;const candidates=await armorCandidates(this.compute,job.base,job.contacts,job.profile);
   if(!candidates)return local();
   this.stats.accepted++;this.stats.culled+=job.base.length*job.contacts.length-candidates.reduce((n,a)=>n+a.length,0);
   // The original full exact final residual audit still checks EVERY field.
   return solveRigid(job.base,job.contacts,job.profile,candidates);
  }catch(e){this.stats.fallbacks++;this.compute.disable?.(String(e.message??e));return local()}
 }
}
