import * as T from 'three';
import {FracturePool} from './fracture-pool.js';
import {encodeGeometry,decodeGeometry,transferGeometry} from './fracture-transport.js';
const nextFrame=()=>new Promise(resolve=>{
 if(typeof requestAnimationFrame!=='function'){setTimeout(resolve,0);return}
 let raf;const timer=setTimeout(()=>{cancelAnimationFrame(raf);resolve()},50);
 raf=requestAnimationFrame(()=>{clearTimeout(timer);resolve()});
});
export class LiveFractureClient{
 constructor({pool=null,timeoutMs=5000,workers,enableGpu=true,uploadBudgetMs=2,uploadPerFrame=1,maxLiveTriangles=100000}={}){
  this.pool=pool??new FracturePool({size:workers,timeoutMs,enableGpu});this.ownsPool=!pool;this.pending=new Map();
  if(!Number.isFinite(uploadBudgetMs)||uploadBudgetMs<=0||!Number.isInteger(uploadPerFrame)||uploadPerFrame<1||!Number.isInteger(maxLiveTriangles)||maxLiveTriangles<1)throw Error('Invalid upload budget');
  this.uploadBudgetMs=uploadBudgetMs;this.uploadPerFrame=uploadPerFrame;this.maxLiveTriangles=maxLiveTriangles;this.liveTriangles=0;this.reservedTriangles=0;
 }
 async cut(mesh,intersection,{seed=42,count=5,budget=6000,kind='stone',lod=false}={}){
  if(!Number.isInteger(budget)||budget<12||budget>20000||!Number.isInteger(count)||count<2||count>16||this.pending.has(mesh)||this.reservedTriangles+this.liveTriangles+budget>this.maxLiveTriangles)return null;
  if(!(mesh?.isMesh)||mesh.isInstancedMesh||mesh.isSkinnedMesh||mesh.morphTargetInfluences?.some(x=>x)||!intersection?.point?.isVector3||!intersection.face?.normal)return null;
  mesh.updateWorldMatrix(true,false);
  const normal=intersection.face.normal.clone().applyNormalMatrix(new T.Matrix3().getNormalMatrix(mesh.matrixWorld));
  const matrix=mesh.matrixWorld.toArray(),geometry=mesh.geometry;
  const material=Array.isArray(mesh.material)?mesh.material:[mesh.material];
  if((geometry.index??geometry.attributes.position).count/3>budget||material.length>1&&geometry.groups.some(g=>g.materialIndex>=material.length))return null;
  const snapshot=encodeGeometry(geometry,{copy:true,singleMaterial:material.length===1});
  const job={geometry:snapshot,hit:intersection.point.toArray(),normal:normal.toArray(),matrix,options:{seed,count,budget,kind,coreIndex:material.length,lod}};
  const handle=this.pool.submit(job,transferGeometry(snapshot)),token={handle,canceled:false};this.pending.set(mesh,token);this.reservedTriangles+=budget;
  const current=()=>{
   mesh.updateWorldMatrix(true,false);
   return !token.canceled&&mesh.geometry===geometry&&!matrix.some((v,i)=>Math.abs(v-mesh.matrixWorld.elements[i])>1e-6);
  };
  let core,fragments=[],accepted=false,reservation=budget;
  try{
   const result=await handle.promise;if(!result||!current()||!Number.isSafeInteger(result.triangles)||result.triangles<1||result.triangles>budget)return null;
   // Upload may span several frames. Only the returned triangles are still
   // reserved, so small utility cuts cannot starve unrelated worker jobs.
   this.reservedTriangles-=reservation-result.triangles;reservation=result.triangles;
   core=new T.MeshStandardMaterial({color:kind==='wood'?0x8f6942:kind==='glass'?0x9cbbb9:kind==='steel'?0x89949b:0x77716b,roughness:kind==='steel'?.38:.92,metalness:kind==='steel'?.7:0});
   const materials=[...material,core];let stamp=performance.now(),uploads=0;
   for(const [i,f] of result.fragments.entries()){
    if(!current())return null;
    const geo=decodeGeometry(f.geometry);geo.computeBoundingBox();geo.computeBoundingSphere();
    const visual=new T.Mesh(geo,materials);visual.position.fromArray(f.center);
    let low=null;
    if(f.lod){
     low=new T.BufferGeometry();
     for(const [name,attr] of Object.entries(geo.attributes))low.setAttribute(name,attr);
     low.setIndex(new T.BufferAttribute(f.lod.index,1));
     for(const group of f.lod.groups)low.addGroup(group.start,group.count,group.materialIndex);
     low.boundingBox=geo.boundingBox;low.boundingSphere=geo.boundingSphere;
    }
    fragments.push({mesh:visual,volume:f.volume,triangles:f.triangles,lodGeometry:low,lodTriangles:f.lod?.triangles??f.triangles});
    if(++uploads>=this.uploadPerFrame||performance.now()-stamp>=this.uploadBudgetMs){if(i<result.fragments.length-1)await nextFrame();uploads=0;stamp=performance.now()}
   }
   if(!current())return null;
   accepted=true;this.liveTriangles+=result.triangles;let disposed=false;
   return {...result,fragments,dispose:()=>{if(disposed)return;disposed=true;fragments.forEach(f=>{f.mesh.geometry.dispose();f.lodGeometry?.dispose()});core.dispose();this.liveTriangles-=result.triangles}};
  }finally{
   this.pending.delete(mesh);this.reservedTriangles-=reservation;
   if(!accepted){fragments.forEach(f=>{f.mesh.geometry.dispose();f.lodGeometry?.dispose()});core?.dispose()}
  }
 }
 cancel(mesh){for(const [m,t] of this.pending)if(!mesh||mesh===m){t.canceled=true;t.handle.cancel()}}
 dispose(){this.cancel();if(this.ownsPool)this.pool.close()}
}
// Host admits all rigid bodies and adds visuals under an identity root, then
// removes the source collider/visual. No scene mutations inside this adapter.
