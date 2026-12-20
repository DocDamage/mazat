import {Scene} from 'three';
import {loadCreature} from '../../src/creatures/three/asset.js';
import {RigBinding} from '../../src/creatures/ragdoll/binding.js';
import {PhysicsDirector} from '../../src/creatures/ragdoll/director.js';
import {StrainDispatcher} from '../../src/creatures/physics-workers/strain-dispatcher.js';
import {GpuSkinCorrector} from '../../src/creatures/gpu/skin-corrector.js';
import {arena} from '../../src/creatures/world.js';
import {worldVertices} from '../../src/creatures/collision/surface.js';
const requireThat=(v,m)=>{if(!v)throw Error(m)};
const pct=(a,p)=>[...a].sort((x,y)=>x-y)[Math.ceil(a.length*p)-1]??0;
export async function runCreatureGpuChecks({compute,load,frames=60,ids=['horse','dragon','griffin','riverdrake','wolf'],onProgress=()=>{}}){
 const a=new PhysicsDirector(),b=new PhysicsDirector(),dispatcher=new StrainDispatcher(null),gpu=new GpuSkinCorrector(compute),assets=[],world=arena({water:.3}),metrics=[],gpuMs=[],cpuMs=[];
 try{
  for(const [i,id] of ids.entries()){
   const {bytes,manifest}=await load(id),x=await loadCreature(bytes,manifest),y=await loadCreature(bytes,manifest);assets.push(x,y);
   new Scene().add(x.root);new Scene().add(y.root);
   for(const z of [x,y]){z.root.position.set(i*10,2,0);z.root.updateMatrixWorld(true)}
   const p=RigBinding.creature(x,{actor:id}),q=RigBinding.creature(y,{actor:id});
   const meshes=[],other=[];x.root.traverse(m=>{if(m.isSkinnedMesh)meshes.push({mesh:m,geometry:m.geometry,positions:m.geometry.attributes.position.array.slice(),weights:m.geometry.attributes.skinWeight.array.slice()})});y.root.traverse(m=>{if(m.isSkinnedMesh)other.push(m)});
   a.bind(id,p);b.bind(id,q);for(const d of [a,b])requireThat(d.impact(id,{force:true,velocity:[1.5,-2,0]}),'Ragdoll trigger failed');
   metrics.push({id,p,q,meshes,other,maxBodyDelta:0,maxVertexDelta:0,maxStretch:1,maxJoint:0,minSkin:Infinity,samples:0});
  }
  for(let step=0;step<frames;step++){
   let t=performance.now();await a.stepAsync(1/60,world,dispatcher,{useAsyncSolver:false,useWorkers:false,gpu});gpuMs.push(performance.now()-t);
   t=performance.now();b.step(1/60,world);cpuMs.push(performance.now()-t);
   requireThat(!Object.keys(a.issues).length&&!Object.keys(b.issues).length,'Director errors');
   for(const m of metrics){
    const report=m.p.metrics();m.maxJoint=Math.max(m.maxJoint,report.maxJoint);m.maxStretch=Math.max(m.maxStretch,report.strain.after??1);m.minSkin=Math.min(m.minSkin,report.skinClearance.minClearance+report.skinClearance.lift);
    for(let i=0;i<m.p.bodies.length;i++){const p=m.p.bodies[i],q=m.q.bodies[i];m.maxBodyDelta=Math.max(m.maxBodyDelta,p.p.distanceTo(q.p));}
    if(step%10===0||step===frames-1)for(let i=0;i<m.meshes.length;i++){
     const {mesh,geometry,positions,weights}=m.meshes[i],x=worldVertices(mesh),y=worldVertices(m.other[i]);
     requireThat(positions.every((v,k)=>geometry.attributes.position.array[k]===v)&&weights.every((v,k)=>geometry.attributes.skinWeight.array[k]===v),m.id+' source mesh changed');
     for(let j=0;j<x.length;j++){m.maxVertexDelta=Math.max(m.maxVertexDelta,x[j].distanceTo(y[j]));m.samples++}
    }
   }
   if(step%10===0)onProgress(step+1,frames);
  }
  for(const m of metrics){
   requireThat(m.maxStretch<=1.25&&m.maxJoint<=.08&&m.minSkin>=-.035,m.id+' strict mesh/physics gate');
   // Conservative long-run drift bound (the per-correction audit is 5um).
   requireThat(m.maxBodyDelta<=.002&&m.maxVertexDelta<=.002,m.id+' accumulated parity drift: '+m.maxBodyDelta+', '+m.maxVertexDelta);
  }
  requireThat(gpu.stats.accepted>0,'No GPU corrections accepted; cannot certify GPU path');
  return {frames,skinStats:gpu.stats,compute:compute.stats,timing:{gpuP50:pct(gpuMs,.5),gpuP95:pct(gpuMs,.95),cpuP50:pct(cpuMs,.5),cpuP95:pct(cpuMs,.95)},actors:metrics.map(({id,maxBodyDelta,maxVertexDelta,maxStretch,maxJoint,minSkin,samples})=>({id,maxBodyDelta,maxVertexDelta,maxStretch,maxJoint,minSkin,samples}))};
 }finally{a.clearAll();b.clearAll();for(const asset of assets)asset.dispose()}
}
