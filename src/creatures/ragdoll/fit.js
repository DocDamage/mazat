import {worldVertices} from '../collision/surface.js';
import {role} from '../collision/roles.js';
import {clamp,V} from './math.js';
// Optional calibration against the actual visible skin (or explicit body proxy)
// in the currently composed avatar, never garments/armor/hair. Tight bounded
// radius changes avoid treating a whole wing or long mane as a giant sphere.
export function fitSkin(binding,rawNodes){
 const shapes=binding.shapes(),byBone=new Map(shapes.map(s=>[rawNodes?.[s.e.spec.name]??s.e.node,s])),clouds=new Map(shapes.map(s=>[s.e.spec.name,[]])),points=new Map(shapes.map(s=>[s.e.spec.name,[]]));
 const meshes=[];binding.root.traverse(m=>{
  if(!m.isSkinnedMesh||!m.geometry?.attributes.skinWeight)return;
  const tag=m.userData?.mazatCollision??m.parent?.userData?.mazatCollision;
  if(binding.kind==='rider'&&(role(m)!=='body'&&!tag?.colliderOnly))return;
  if(binding.kind==='creature'&&tag?.colliderOnly)return;meshes.push(m);
 });
 for(const m of meshes){
  const pos=worldVertices(m),{skinIndex,skinWeight}=m.geometry.attributes,used=m.geometry.index;
  const ids=used?[...new Set(used.array)]:Array.from({length:pos.length},(_,i)=>i),stride=Math.max(1,Math.ceil(ids.length/3000));
  for(let k=0;k<ids.length;k+=stride){
   const i=ids[k];let best=0;for(let j=1;j<4;j++)if(skinWeight.getComponent(i,j)>skinWeight.getComponent(i,best))best=j;
   if(skinWeight.getComponent(i,best)<.4)continue;
   const s=byBone.get(m.skeleton.bones[skinIndex.getComponent(i,best)]);if(!s)continue;
   const axis=s.axis.clone().applyQuaternion(s.q),delta=pos[i].clone().sub(s.p),d=delta.addScaledVector(axis,-clamp(delta.dot(axis),-s.half,s.half)).length();
   if(Number.isFinite(d)){clouds.get(s.e.spec.name).push(d);points.get(s.e.spec.name).push(pos[i].clone().sub(s.p).applyQuaternion(s.q.clone().invert()))}
  }
 }
 const factors=new Map(),supports=new Map(),coverage=[];
 for(const s of shapes){
  const a=clouds.get(s.e.spec.name).sort((x,y)=>x-y);if(a.length<6)continue;
  const p85=a[Math.floor(.85*(a.length-1))],factor=clamp(p85/s.radius,.75,1.4);
  factors.set(s.e.spec.name,factor);
  const local=points.get(s.e.spec.name),selected=[];
  // A small set of extremal fitted skin points supplements capsule surfaces
  // for feet, wing membranes, head and saddle edges on terrain.
  for(const axis of [V(1,0,0),V(-1,0,0),V(0,1,0),V(0,-1,0),V(0,0,1),V(0,0,-1)]){
   let best=null,max=-Infinity;for(const p of local){const d=p.dot(axis);if(d>max){best=p;max=d}}
   if(!best||selected.some(p=>p.distanceToSquared(best)<.0004))continue;
   const along=clamp(best.dot(s.axis),-s.half,s.half),dist=best.clone().addScaledVector(s.axis,-along).length();
   if(dist>s.radius*factor+.008)selected.push(best.clone());
  }
  if(selected.length)supports.set(s.e.spec.name,{points:selected,scale:binding.root.getWorldScale(V()).x});
  coverage.push({bone:s.e.spec.name,samples:a.length,radius:s.radius*factor,coverage:a.filter(d=>d<=s.radius*factor).length/a.length});
 }
 return {factors,supports,coverage};
}
