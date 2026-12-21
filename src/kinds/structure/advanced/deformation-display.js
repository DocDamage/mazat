import * as T from 'three';
import {FracturePool} from './fracture-pool.js';
import {encodeGeometry,decodeGeometry,transferGeometry} from './fracture-transport.js';
import {magnitude} from './deformation-model.js';
const equal=(a,b)=>['elastic','plastic','buckle','crush','tear'].every(k=>Math.abs(a[k]-b[k])<=.018)&&a.direction.every((x,i)=>x===b.direction[i]);
// Real worker meshes, with separate sealed fracture/collision geometry.
// Host collision update must atomically accept or refuse the new shape;
// absent callback this is explicitly visual-only.
export class DeformationDisplay{
 constructor({sharedDeform=null,workerFactory=()=>new Worker(new URL('./deformation-worker.js',import.meta.url),{type:'module'}),applyCollision=null,maxTriangles=16000}={}){
  this.ownsPool=!sharedDeform;this.pool=sharedDeform??new FracturePool({size:1,queueLimit:1,enableGpu:false,workerFactory});this.applyCollision=applyCollision;this.maxTriangles=maxTriangles;
  this.sources=new Map();this.active=new Map();this.clock=0;this.busy=false;this.closed=false;this.workerMs=0;this.generated=0;
 }
 register(id,mesh){
  if(!mesh?.isMesh||mesh.isInstancedMesh||mesh.isSkinnedMesh)throw Error('Static single mesh required');
  if(!this.remove(id))return false;this.sources.set(id,{mesh,original:mesh.geometry});return true;
 }
 fractureSource(id){
  const entry=this.active.get(id);
  if(!entry)return this.sources.get(id)?.mesh;
  const source=this.sources.get(id).mesh;source.updateWorldMatrix(true,false);
  entry.closedMesh.matrix.copy(source.matrixWorld);entry.closedMesh.matrixWorld.copy(source.matrixWorld);entry.closedMesh.matrixWorldNeedsUpdate=false;
  return entry.closedMesh;
 }
 clear(id,force=false){
  const entry=this.active.get(id);if(!entry)return true;
  const s=this.sources.get(id);
  if(!force&&this.applyCollision&&this.applyCollision(id,s.original)!==true)return false;
  if(s.mesh.geometry===entry.visual)s.mesh.geometry=s.original;
  entry.visual.dispose();entry.closed.dispose();this.active.delete(id);return true;
 }
 remove(id){if(!this.clear(id))return false;this.sources.delete(id);return true}
 get resident(){return [...this.active.values()].reduce((n,r)=>n+r.triangles+r.closedTriangles,0)}
 async tick(runtime,dt,view,quality=0){
  if(this.closed||this.busy||runtime.inFlight)return false;
  quality=Math.max(0,Math.min(3,quality|0));
  this.clock+=dt;if(this.clock<[.12,.20,.32,.55][quality])return false;this.clock=0;
  const candidates=[];
  for(const [id,s] of this.sources){
   const state=runtime.deformations.get(id);if(!state||runtime.health.get(id)<=0||!s.mesh.visible||magnitude(state)<.012)continue;
   const d=s.mesh.getWorldPosition(new T.Vector3()).distanceTo(view);
   if(d<[32,25,18,12][quality]*(this.active.has(id)?1.1:1))candidates.push({id,d});
  }
  candidates.sort((a,b)=>a.d-b.d||a.id.localeCompare(b.id));
  const keep=new Set(candidates.slice(0,[8,6,4,2][quality]).map(x=>x.id));
  for(const id of this.active.keys())if(!keep.has(id))return this.clear(id,runtime.health.get(id)<=0);
  for(const id of keep){
   const s=this.sources.get(id),old=this.active.get(id),state=structuredClone(runtime.deformations.get(id));
   if(old&&equal(state,old.state))continue;
   const budget=Math.min(2800,Math.floor((this.maxTriangles-this.resident+(old?old.triangles+old.closedTriangles:0))/2));
   if(budget<24)continue;
   const source=s.original,geometry=encodeGeometry(source,{copy:true,singleMaterial:!Array.isArray(s.mesh.material)}),sequence=runtime.sequence;
   this.busy=true;
   try{
    const r=await this.pool.submit({geometry,state,budget},transferGeometry(geometry)).promise;
    if(!r||this.closed||runtime.inFlight||sequence!==runtime.sequence||this.sources.get(id)!==s)return false;
    const visual=decodeGeometry(r.visual),closed=decodeGeometry(r.closed);visual.computeBoundingBox();visual.computeBoundingSphere();closed.computeBoundingBox();closed.computeBoundingSphere();
    try{
     if(this.applyCollision&&this.applyCollision(id,closed)!==true){visual.dispose();closed.dispose();return false}
    }catch(error){visual.dispose();closed.dispose();throw error}
    const mesh=new T.Mesh(closed,s.mesh.material);mesh.matrixAutoUpdate=false;
    s.mesh.geometry=visual;old?.visual.dispose();old?.closed.dispose();
    this.active.set(id,{visual,closed,closedMesh:mesh,state,triangles:r.triangles,closedTriangles:r.closedTriangles});
    this.workerMs=r.workerMs;this.generated++;return true;
   }finally{this.busy=false}
  }
  return false;
 }
 dispose(){this.closed=true;if(this.ownsPool)this.pool.close();for(const id of this.active.keys())this.clear(id,true);this.sources.clear()}
}
