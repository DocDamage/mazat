import * as T from 'three';
import {closed,facesFrom,split,volume} from './live-cut.js';
const boxOf=faces=>new T.Box3().setFromPoints(faces.flatMap(f=>f.v.map(a=>a.p)));
function indexed(faces,center){
 const p=[],n=[],uv=[],ix=[],map=new Map(),g=new T.BufferGeometry();
 for(const m of [...new Set(faces.map(f=>f.m))].sort((a,b)=>a-b)){
  const start=ix.length;
  for(const f of faces)if(f.m===m)for(const a of f.v){
   const k=[...a.p,...a.n,...a.uv].map(v=>Math.round(v*1e7)).join(',');
   if(!map.has(k)){map.set(k,p.length/3);p.push(...a.p.clone().sub(center));n.push(...a.n);uv.push(...a.uv)}
   ix.push(map.get(k));
  }
  g.addGroup(start,ix.length-start,m);
 }
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeBoundingBox();g.computeBoundingSphere();
 return g;
}
// Geometry and hit are in one coordinate system. For Three meshes pass matrixWorld.
export function* fractureSteps(geometry,{hit,normal,seed=42,count=5,budget=6000,kind='stone',matrix=new T.Matrix4(),coreIndex}={}){
 if(!hit?.isVector3||!normal?.isVector3||![...hit,...normal].every(Number.isFinite)||normal.lengthSq()<1e-8||
   !Number.isInteger(count)||count<2||count>16||!Number.isInteger(budget)||budget<12||budget>20000||!Number.isSafeInteger(seed))throw Error('Invalid fracture request');
 const attr=geometry.index??geometry.getAttribute('position');
 if(!attr||attr.count/3>budget)return null;
 const source=facesFrom(geometry,matrix),vol=volume(source);
 if(!closed(source)||Math.abs(vol)<1e-6)return null;
 const core=coreIndex??Math.max(...source.map(x=>x.m))+1;
 let total=source.length;const parts=[source],cuts=[];
 let state=seed>>>0;
 const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
 const axis=normal.clone().normalize();
 while(parts.length<count){
  const ids=parts.map((f,i)=>({i,score:Math.abs(volume(f))/(.15+boxOf(f).getCenter(new T.Vector3()).distanceToSquared(hit))})).sort((a,b)=>b.score-a.score);
  let accepted=false;
  for(const {i} of ids){
   const f=parts[i],box=boxOf(f);
   for(let a=0;a<6;a++){
    const n=new T.Vector3(rand()*2-1,rand()*2-1,rand()*2-1).normalize();
    if(!cuts.length)n.addScaledVector(axis,-n.dot(axis)).normalize();
    if(kind==='wood'){n.y*=.22;n.normalize()}
    if(n.lengthSq()<.5)continue;
    const o=box.getCenter(new T.Vector3()).lerp(hit.clone().clamp(box.min,box.max),cuts.length?.4:.65);
    if(!cuts.length&&!a)o.copy(hit);
    o.addScaledVector(n,(a+1)*.00017);
    const mask=yield {faces:f,origin:o,normal:n};
    const children=split(f,o,n,core,mask);
    if(!children)continue;
    const next=total-f.length+children[0].length+children[1].length;
    if(next>budget)continue;
    parts.splice(i,1);parts.push(...children);total=next;cuts.push({point:o.toArray(),normal:n.toArray()});accepted=true;break;
   }
   if(accepted)break;
  }
  if(!accepted)break;
 }
 if(parts.length<2)return null;
 const fragments=parts.map(f=>{
  const signed=volume(f),center=new T.Vector3();
  for(const {v:[a,b,c]} of f)center.addScaledVector(a.p.clone().add(b.p).add(c.p),a.p.dot(b.p.clone().cross(c.p))/24);
  center.divideScalar(signed);
  return {geometry:indexed(f,center),center,volume:Math.abs(signed),triangles:f.length};
 });
 if(Math.abs(fragments.reduce((s,f)=>s+f.volume,0)/Math.abs(vol)-1)>.002){fragments.forEach(f=>f.geometry.dispose());return null}
 return {fragments,cuts,triangles:total,sourceTriangles:source.length,volume:Math.abs(vol),coreIndex:core};
}

export function fractureGeometry(geometry,options){
 const steps=fractureSteps(geometry,options);let next=steps.next();
 while(!next.done)next=steps.next(null);
 return next.value;
}
export async function fractureGeometryAsync(geometry,options,classify){
 const steps=fractureSteps(geometry,options);let next=steps.next();
 while(!next.done){
  let mask=null;
  if(classify)try{mask=await classify(next.value)}catch{}
  next=steps.next(mask);
 }
 return next.value;
}
