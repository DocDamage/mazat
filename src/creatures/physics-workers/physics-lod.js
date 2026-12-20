// Lossless physics LOD: change collision scheduling, not contact sampling,
// joint count, rig bones, solver iterations or simulation clock.
export const emptyBounds=()=>[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
export function extendBounds(out,p,r){
 for(let i=0;i<3;i++){const x=Array.isArray(p)?p[i]:p.getComponent(i);out[i]=Math.min(out[i],x-r);out[i+3]=Math.max(out[i+3],x+r)}
 return out;
}
export const overlap=(a,b)=>a[0]<=b[3]&&a[3]>=b[0]&&a[1]<=b[4]&&a[4]>=b[1]&&a[2]<=b[5]&&a[5]>=b[2];
export function actorEnvelope(actor,h,padding=.25){
 const result=emptyBounds();
 for(const b of actor.bodies){
  const p=b.p.toArray(),r=b.half+b.radius+padding;
  extendBounds(result,p,r);
  // Broad prediction only. Actual solved envelopes are independently checked.
  if(!b.kinematic)extendBounds(result,p.map((x,i)=>x+b.v.getComponent(i)*h),r);
 }return result;
}
export function selectPhysicsIslands(actors,h,{padding=.25,forceShared=false,links=[],candidatePairs=null}={}){
 if(!Number.isFinite(padding)||padding<0)throw Error('Invalid island padding');
 if(!actors.length)return [];
 // Cross-actor joints or explicit paired links must stay in one island.
 const parents=actors.map((_,i)=>i),find=i=>parents[i]===i?i:(parents[i]=find(parents[i]));
 const join=(a,b)=>{const x=find(a),y=find(b);if(x!==y)parents[y]=x};
 const bodyOwner=new Map(),actorIndex=new Map();
 actors.forEach((a,i)=>{actorIndex.set(a.actor,i);for(const b of a.bodies)bodyOwner.set(b.id,i)});
 const boxes=candidatePairs===null?actors.map(a=>actorEnvelope(a,h,padding)):null;
 for(let i=0;i<actors.length;i++){
  for(const j of actors[i].joints){
   const a=bodyOwner.get(j.a.id),b=bodyOwner.get(j.b.id);
   if(a===undefined||b===undefined)throw Error('Incomplete cross-actor rig');
   join(i,a);join(i,b);
  }
  if(forceShared||boxes)for(let j=i+1;j<actors.length;j++)if(forceShared||overlap(boxes[i],boxes[j]))join(i,j);
 }
 if(candidatePairs!==null)for(const [i,j] of candidatePairs){if(!Number.isInteger(i)||!Number.isInteger(j)||i<0||j>=actors.length||i>=j)throw Error('Invalid candidate pair');join(i,j)}
 for(const [a,b] of links){if(actorIndex.has(a)&&actorIndex.has(b))join(actorIndex.get(a),actorIndex.get(b))}
 const groups=new Map();
 for(let i=0;i<actors.length;i++){const key=find(i);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(i)}
 return [...groups.values()].map(indices=>({
  indices,
  tier:indices.every(i=>actors[i].bodies.every(b=>b.kinematic))?'kinematic-exact':indices.length===1?'isolated-full':'contact-island-full'
 }));
}
// Conservative post-solve proof: if two independently solved envelopes touch
// (even only due to a constraint correction), reject the speculative result.
// No far actor may miss a near contact just because it was far at tick start.
export function separated(outputs){
 for(let i=0;i<outputs.length;i++)for(let j=i+1;j<outputs.length;j++){
  if(outputs[i].kinematic&&outputs[j].kinematic)continue;
  if(overlap(outputs[i].envelope,outputs[j].envelope))return false;
 }return true;
}
export const orderCompare=(a,b)=>{for(let i=0;i<Math.max(a.length,b.length);i++){const d=(a[i]??0)-(b[i]??0);if(d)return d}return 0};
