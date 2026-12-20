import * as T from 'three';
import {StrainCorrective} from '../ragdoll/strain.js';
import {SkinCorrection} from '../collision/skin.js';
import {packPoints} from './equipment-codec.js';
const meshKeys=['ea','eb','rest','low','high','low2','high2','weightA','weightB'];
const attrKeys=['position','normal','tangent','skinIndex','skinWeight'];
const attributeIds=new WeakMap();let serial=0;
const id=a=>{if(!attributeIds.has(a))attributeIds.set(a,++serial);return attributeIds.get(a)};
function supported(a){return !a||!a.isInterleavedBufferAttribute&&!a.isFloat16BufferAttribute&&ArrayBuffer.isView(a.array)}
const wire=a=>a?{array:a.array,itemSize:a.itemSize,normalized:a.normalized}:null;
const attribute=x=>new T.BufferAttribute(x.array,x.itemSize,x.normalized);
function source(e){return e.correction?.original??e.mesh.geometry}
function staticAttrs(g){return [g.index,g.attributes.skinIndex,g.attributes.skinWeight,g.attributes.tangent,...(g.morphAttributes.position??[]),...(g.morphAttributes.normal??[])].filter(Boolean)}
// All live source positions/normals and pose matrices are copied every frame.
// Static skin/morph/index data are cached by identity+Three attribute version.
export function fullStrainKey(strain){
 if(!strain.entries.length||!strain.work)return null;
 const stamps=[];
 for(const e of strain.entries){
  const g=source(e),m=e.mesh;
  if(!m.isSkinnedMesh||!m.skeleton?.bones.length||g.attributes.position.count!==e.map.length||!attrKeys.every(k=>supported(g.attributes[k]))||!staticAttrs(g).every(supported))return null;
  if(!g.attributes.skinIndex||!g.attributes.skinWeight||g.attributes.skinIndex.count!==e.map.length||g.attributes.skinWeight.count!==e.map.length)return null;
  stamps.push([g.uuid,g.morphTargetsRelative,...staticAttrs(g).map(a=>id(a)+':'+a.version),id(g.attributes.position),g.attributes.normal?id(g.attributes.normal):0]);
 }
 return strain.topologyKey+'|'+JSON.stringify(stamps);
}
export function fullSetup(strain){
 return {size:strain.binding.size,iterations:strain.iterations,stretch:strain.stretch,compression:strain.compression,
  inv:strain.inv,components:strain.components,work:Object.fromEntries(meshKeys.map(k=>[k,strain.work[k]])),
  entries:strain.entries.map(e=>{const g=source(e);return {map:e.map,rigid:e.rigid,attrs:Object.fromEntries(attrKeys.filter(k=>g.attributes[k]).map(k=>[k,wire(g.attributes[k])])),
  index:wire(g.index),relative:g.morphTargetsRelative,morph:Object.fromEntries(['position','normal'].filter(k=>g.morphAttributes[k]).map(k=>[k,g.morphAttributes[k].map(wire)]))}})
 };
}
export function fullPose(strain){
 const b=strain.binding;b.humanoid?.update?.();b.root.updateWorldMatrix(true,true);
 const transfer=[];
 const entries=strain.entries.map(e=>{
  const m=e.mesh,g=source(e);m.updateWorldMatrix(true,false);
  const position=g.attributes.position.array.slice(),normal=g.attributes.normal?.array.slice()??null;
  transfer.push(position.buffer);if(normal)transfer.push(normal.buffer);
  // Use current authored matrices, including arbitrary scales and bind mode.
  return {position,normal,world:m.matrixWorld.toArray(),bind:m.bindMatrix.toArray(),inverse:m.bindMatrixInverse.toArray(),bindMode:m.bindMode,
   bones:m.skeleton.bones.map(b=>b.matrixWorld.toArray()),boneInverses:m.skeleton.boneInverses.map(x=>x.toArray()),
   influences:[...(m.morphTargetInfluences??[])],recomputeNormals:!!m.userData?.mazatCollision?.recomputeNormals};
 });
 return {entries,transfer};
}
function makeGeometry(spec){
 const g=new T.BufferGeometry();for(const [k,x] of Object.entries(spec.attrs))g.setAttribute(k,attribute(x));
 if(spec.index)g.setIndex(attribute(spec.index));g.morphTargetsRelative=spec.relative;
 for(const [k,list] of Object.entries(spec.morph))g.morphAttributes[k]=list.map(attribute);
 return g;
}
const matrix=a=>new T.Matrix4().fromArray(a);
export function makeFullStrain(setup){
 const s=new StrainCorrective({size:setup.size,root:{updateWorldMatrix(){}}},{iterations:setup.iterations,stretch:setup.stretch,compression:setup.compression});
 s.inv=setup.inv;s.components=setup.components;s.reference={length:s.inv.length};s.edges={length:setup.work.ea.length};
 const n=s.inv.length,E=s.edges.length;
 s.work={...setup.work,base:new Float64Array(n*3),points:new Float64Array(n*3),samples:new Uint32Array(n),ratios:new Float64Array(E),componentStats:new Float64Array(n*4),rejected:new Uint8Array(n)};
 s.topologyKey='worker';s.poseVertices=new Map();
 s.entries=setup.entries.map(spec=>{
  const original=makeGeometry(spec),mesh={geometry:original,isSkinnedMesh:true,frustumCulled:false,updateWorldMatrix(){},matrixWorld:new T.Matrix4(),bindMatrix:new T.Matrix4(),bindMatrixInverse:new T.Matrix4(),skeleton:{bones:[],boneInverses:[]},userData:{}};
  return {mesh,map:spec.map,rigid:spec.rigid,original,correction:spec.rigid?null:new SkinCorrection(mesh)};
 });
 return s;
}
export function runFullStrain(s,pose,strength=1){
 if(pose.length!==s.entries.length)throw Error('Full skin mesh count mismatch');
 for(let i=0;i<pose.length;i++){
  const x=pose[i],e=s.entries[i],m=e.mesh,g=e.original;
  g.attributes.position.array.set(x.position);if(x.normal)g.attributes.normal.array.set(x.normal);
  m.matrixWorld.fromArray(x.world);m.bindMatrix.fromArray(x.bind);m.bindMatrixInverse.fromArray(x.inverse);m.bindMode=x.bindMode;
  if(m.skeleton.bones.length!==x.bones.length)m.skeleton.bones=x.bones.map(a=>({matrixWorld:matrix(a)}));else for(let k=0;k<x.bones.length;k++)m.skeleton.bones[k].matrixWorld.fromArray(x.bones[k]);
  if(m.skeleton.boneInverses.length!==x.boneInverses.length)m.skeleton.boneInverses=x.boneInverses.map(matrix);else for(let k=0;k<x.boneInverses.length;k++)m.skeleton.boneInverses[k].fromArray(x.boneInverses[k]);
  m.morphTargetInfluences=x.influences;m.userData.mazatCollision={recomputeNormals:x.recomputeNormals};
 }
 const report=s.apply(strength),transfer=[];
 const meshes=s.entries.map(e=>{
  const world=packPoints(s.poseVertices.get(e.mesh));
  const position=e.correction?e.correction.position.array.slice():null,normal=e.correction?.geometry.attributes.normal?.array.slice()??null;
  transfer.push(world.buffer);if(position)transfer.push(position.buffer);if(normal)transfer.push(normal.buffer);
  return {world,position,normal};
 });
 return {result:{report,meshes},transfer};
}
export function validateFullStrain(strain,result,key){
 if(key!==fullStrainKey(strain)||result?.meshes?.length!==strain.entries.length)throw Error('Stale or invalid full skin result');
 const report=result.report;
 if(report?.vertices!==strain.inv.length||report?.edges!==strain.edges.length||['before','after','minBefore','minAfter','moved','singular'].some(k=>!Number.isFinite(report[k])))throw Error('Invalid full skin audit');
 for(let i=0;i<result.meshes.length;i++){
  const x=result.meshes[i],e=strain.entries[i],n=e.map.length;
  if(x.world?.length!==n*3||!x.world.every(Number.isFinite))throw Error('Invalid worker world skin');
  if(e.correction&&(x.position?.length!==e.correction.position.array.length||!x.position.every(Number.isFinite)||x.normal&&(x.normal.length!==n*3||!x.normal.every(Number.isFinite))))throw Error('Invalid worker mesh buffers');
 }
}
export function commitFullStrain(strain,result,key){
 validateFullStrain(strain,result,key);strain.poseVertices.clear();
 for(let i=0;i<result.meshes.length;i++){
  const x=result.meshes[i],e=strain.entries[i],n=e.map.length;
  e.threadPoints??=Array.from({length:n},()=>new T.Vector3());
  for(let j=0;j<n;j++)e.threadPoints[j].fromArray(x.world,j*3);
  strain.poseVertices.set(e.mesh,e.threadPoints);
  if(e.correction){
   e.correction.position.array.set(x.position);e.correction.position.needsUpdate=true;
   if(x.normal){let normal=e.correction.geometry.attributes.normal;if(!normal){normal=new T.BufferAttribute(x.normal.slice(),3);e.correction.geometry.setAttribute('normal',normal)}else normal.array.set(x.normal);normal.needsUpdate=true}
  }
 }strain.report=result.report;
}
