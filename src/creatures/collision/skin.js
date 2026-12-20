import * as T from 'three';
import {worldVertices} from './surface.js';
const v=()=>new T.Vector3();
// Inverse linear skinning maps world displacement to private rest positions.
// Original weights, morphs, bone matrices and source geometry stay untouched.
export class SkinCorrection{
 constructor(mesh){
  this.mesh=mesh;this.original=mesh.geometry;this.geometry=mesh.geometry.clone();
  const p=this.original.attributes.position,values=new Float32Array(p.count*3);
  for(let i=0;i<p.count;i++)v().fromBufferAttribute(p,i).toArray(values,i*3);
  this.base=values;this.position=new T.BufferAttribute(values.slice(),3).setUsage(T.DynamicDrawUsage);
  this.geometry.setAttribute('position',this.position);this.initialCull=mesh.frustumCulled;
  mesh.geometry=this.geometry;mesh.frustumCulled=false;
 }
 reset(){
  // MAZAT liveSculpt and softTissue retain references to source buffers and
  // may update them each frame. Never freeze an old body/garment rest pose.
  const source=this.original.attributes.position;
  if(!source.isInterleavedBufferAttribute&&!source.isFloat16BufferAttribute&&!source.normalized&&source.itemSize===3)this.base.set(source.array);
  else {const point=v();for(let i=0;i<source.count;i++)point.fromBufferAttribute(source,i).toArray(this.base,i*3);}
  this.position.array.set(this.base);this.position.needsUpdate=true;
  const from=this.original.attributes.normal,to=this.geometry.attributes.normal;
  if(from&&to&&from.count===to.count){if(!from.isInterleavedBufferAttribute&&!to.isInterleavedBufferAttribute&&!from.isFloat16BufferAttribute&&!to.isFloat16BufferAttribute&&!from.normalized&&!to.normalized&&from.itemSize===3&&to.itemSize===3)to.array.set(from.array);else for(let i=0;i<from.count;i++)to.setXYZ(i,from.getX(i),from.getY(i),from.getZ(i));to.needsUpdate=true}
 }
 read(out=null){this.reset();return worldVertices(this.mesh,out)}
 write(basePose,solved){
  const m=this.mesh,attr=this.geometry.attributes,raw=this.position.array;
  if(!m.geometry.morphTargetsRelative&&(m.morphTargetInfluences??[]).some(w=>Math.abs(w)>1e-7))return {unsupported:'absolute-morph-active'};
  const inverse=m.bindMode==='attached'?m.matrixWorld.clone().invert():m.bindMatrixInverse;
  const world=new T.Matrix3().setFromMatrix4(m.matrixWorld),maps=m.isSkinnedMesh?m.skeleton.bones.map((bone,i)=>{
   const mat=new T.Matrix4().multiplyMatrices(bone.matrixWorld,m.skeleton.boneInverses[i]);
   return new T.Matrix3().setFromMatrix4(inverse.clone().multiply(mat).multiply(m.bindMatrix));
  }):null;
  let singular=0;const d=v(),linear=new T.Matrix3(),blend=new T.Matrix3();
  for(let i=0;i<basePose.length;i++){
   d.copy(solved[i]).sub(basePose[i]);if(d.lengthSq()<1e-14)continue;
   linear.copy(world);
   if(maps){
    blend.elements.fill(0);
    for(let k=0;k<4;k++){const w=attr.skinWeight.getComponent(i,k),map=maps[attr.skinIndex.getComponent(i,k)];
     if(!map||w===0)continue;for(let n=0;n<9;n++)blend.elements[n]+=w*map.elements[n]}
    linear.multiply(blend);
   }
   if(Math.abs(linear.determinant())<1e-7){singular++;continue}
   d.applyMatrix3(linear.invert());if(!Number.isFinite(d.x)||!Number.isFinite(d.y)||!Number.isFinite(d.z)){singular++;continue}
   raw[i*3]+=d.x;raw[i*3+1]+=d.y;raw[i*3+2]+=d.z;
  }
  this.position.needsUpdate=true;
  if(m.userData?.mazatCollision?.recomputeNormals&&!this.geometry.morphAttributes.normal?.length&&!this.geometry.attributes.tangent)this.geometry.computeVertexNormals();
  return {singular};
 }
 dispose(){if(this.mesh.geometry===this.geometry){this.mesh.geometry=this.original;this.mesh.frustumCulled=this.initialCull}this.geometry.dispose()}
}
export function isRigid(mesh){
 if(!mesh.isSkinnedMesh)return true;
 const {skinIndex:i,skinWeight:w}=mesh.geometry.attributes;if(!i||!w)return false;
 let joint=null;
 for(let n=0;n<w.count;n++)for(let k=0;k<4;k++){
  const weight=w.getComponent(n,k),j=i.getComponent(n,k);
  if(weight<.001)continue;if(weight<.999)return false;
  if(joint===null)joint=j;else if(j!==joint)return false;
 }
 return joint!==null;
}
