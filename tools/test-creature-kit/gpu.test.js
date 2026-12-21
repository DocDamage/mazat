import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {SoftwareCompute} from './gpu-emulator.js';
import {runComputeChecks,skinFixture,boxesFixture} from '../ragdoll/gpu-qa-fixtures.mjs';
import {ComputeDevice,deadline} from '../../src/creatures/gpu/device.js';
import {GpuAcceleration} from '../../src/creatures/gpu/runtime.js';
import {GpuSkinCorrector} from '../../src/creatures/gpu/skin-corrector.js';
import {gpuPairs,cpuPairs,encodeBounds} from '../../src/creatures/gpu/broadphase.js';
import {createNodePhysicsPool} from '../ragdoll/node-worker-pool.mjs';
import {ThreadedRagdollSolver} from '../../src/creatures/physics-workers/threaded-solver.js';
import {RagdollSolver} from '../../src/creatures/ragdoll/solver.js';
import {RigidCapsule} from '../../src/creatures/ragdoll/body.js';
import {packActors,unpackActors,packState} from '../../src/creatures/physics-workers/rig-codec.js';
import {arena} from '../../src/creatures/world.js';
import {GpuPolicy} from '../../src/creatures/gpu/policy.js';
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
test('GPU protocol emulator: compact exact broadphase, batched inverse skin for three proportions, rigid gear candidates',async()=>{
 const result=await runComputeChecks(new SoftwareCompute());assert.equal(result.skinStats.accepted,3);assert.equal(result.skinStats.batches,1);assert.ok(result.pairs>0);
});
test('GPU signed quantization is outward and rejects unsupported bounds',async()=>{
 const b=[[-.000001,-10,-1,.000001,-5,0]];const out=encodeBounds(b);
 for(let k=0;k<3;k++){assert.ok(out[k]/4096<=b[0][k]);assert.ok(out[k+3]/4096>=b[0][k+3])}
 assert.equal(encodeBounds([[1,0,0,0,1,1]]),null);assert.equal(encodeBounds([[1e9,0,0,1e9+1,1,1]]),null);
 const engine=new SoftwareCompute();assert.deepEqual(await gpuPairs(engine,[[1e9,0,0,1e9+1,1,1]]),[]);assert.equal(engine.stats.dispatches,0);
});
test('GPU corrupt proposal is rejected and CPU writes exactly; singular and absolute morph paths preserve source',async()=>{
 const engine=new SoftwareCompute();engine.bad=true;const gpu=new GpuSkinCorrector(engine,{minVertices:1});
 const a=skinFixture(),b=skinFixture();try{
  const base=a.correction.read(),ref=b.correction.read(),target=base.map(p=>p.clone().add(V(.001,.002,.003))),other=ref.map(p=>p.clone().add(V(.001,.002,.003)));
  await gpu.write(a.correction,base,target);b.correction.write(ref,other);
  assert.deepEqual(a.correction.position.array,b.correction.position.array);assert.equal(gpu.stats.rejected,1);
 }finally{a.dispose();b.dispose()}
 const c=skinFixture(1,{absolute:true});try{const p=c.correction.read(),r=await gpu.write(c.correction,p,p.map(x=>x.clone().add(V(.01,0,0))));assert.equal(r.unsupported,'absolute-morph-active')}finally{c.dispose()}
});
test('GPU device failure falls back to precise CPU and invalid pair stream disables accelerator',async()=>{
 const engine=new SoftwareCompute();engine.fail=true;const gpu=new GpuAcceleration(engine,{mode:'force'});const boxes=boxesFixture();
 assert.deepEqual(await gpu.pairs(boxes),cpuPairs(boxes));assert.equal(gpu.healthy,false);assert.equal(gpu.stats.pairFallbacks,1);
 assert.equal(await ComputeDevice.create({gpu:null}),null);
 await assert.rejects(deadline(new Promise(()=>{}),5),/deadline/);
});
test('GPU inverse device failure preserves original exact correction',async()=>{
 const e=new SoftwareCompute();e.fail=true;const gpu=new GpuSkinCorrector(e,{minVertices:1}),a=skinFixture(),b=skinFixture();
 try{const p=a.correction.read(),q=b.correction.read(),delta=V(.001,.002,.003);await gpu.write(a.correction,p,p.map(v=>v.clone().add(delta)));b.correction.write(q,q.map(v=>v.clone().add(delta)));assert.deepEqual(a.correction.position.array,b.correction.position.array)}finally{a.dispose();b.dispose()}
});
test('GPU mode adaptive comparisons never require compute for unsupported or slower workloads',()=>{
 const p=new GpuPolicy('auto');for(let i=0;i<12;i++){const g=p.choose('key',true);p.observe('key',g,g?20:2)}
 assert.equal(p.choose('key',true),false);assert.equal(new GpuPolicy('force').choose('key',false),false);
});
test('GPU broadphase protocol with actual worker rigid solver retains state and impact parity',async()=>{
 const e=new SoftwareCompute(),gpu=new GpuAcceleration(e,{mode:'force',verifyPairs:true}),pool=createNodePhysicsPool({size:2});
 const solver=new ThreadedRagdollSolver({pool,gpu}),ref=new RagdollSolver();
 const actors=Array.from({length:4},(_,i)=>{const id='actor-'+i,b=new RigidCapsule({id,actor:id,region:'torso',p:V(i===1?.3:i*3,1),q:new T.Quaternion(),axis:V(0,1,0),half:.1,radius:.2,mass:10,kinematic:i===3});b.v.set(-.1,-3,0);return {actor:id,active:!b.kinematic,bodies:[b],joints:[],ignore:new Set()}});
 const other=unpackActors(packActors(actors)),w=arena({water:.5,obstacles:[{center:[.5,.5,0],radius:.25}]});
 try{for(let i=0;i<20;i++){assert.deepEqual(await solver.stepAsync(1/60,w,actors),ref.step(1/60,w,other));assert.deepEqual(actors.flatMap(a=>a.bodies.map(packState)),other.flatMap(a=>a.bodies.map(packState)))}
 assert.ok(gpu.stats.pairJobs>0);assert.equal(gpu.stats.pairFallbacks,0)}finally{pool.close();gpu.close()}
});
test('GPU gear route preserves layered collision order, CPU narrow phase and private source buffers',async()=>{
 const {CollisionRuntime}=await import('../../src/creatures/collision/runtime.js'),{EquipmentDispatcher}=await import('../../src/creatures/physics-workers/equipment-dispatcher.js'),{worldVertices}=await import('../../src/creatures/collision/surface.js');
 const compute=new SoftwareCompute(),gpu=new GpuAcceleration(compute,{mode:'force',minVertices:1}),dispatcher=new EquipmentDispatcher(null);
 dispatcher.gpu=gpu.skin;dispatcher.gpuArmor=gpu.armor;dispatcher.useWorkers=false;
 function avatar(){
  const scene=new T.Scene(),body=new T.Mesh(new T.PlaneGeometry(2,2,4,4),new T.MeshBasicMaterial({name:'_SKIN'}));scene.add(body);const pieces=[];
  for(const name of ['steel armor','_CLOTH','hair back']){const m=new T.Mesh(new T.PlaneGeometry(.15,.15,2,2),new T.MeshBasicMaterial({name}));m.position.set(0,.2,-.012);scene.add(m);pieces.push(m)}
  scene.updateMatrixWorld(true);return {scene,pieces};
 }
 const a=avatar(),b=avatar(),x=new CollisionRuntime({strictTiming:true,maxMilliseconds:5000}),y=new CollisionRuntime({strictTiming:true,maxMilliseconds:5000});x.world=y.world=arena({floor:-2,water:.2});
 try{for(let i=0;i<3;i++){
  a.pieces[1].position.z+=.001;b.pieces[1].position.z+=.001;
  dispatcher.beginFrame();const options={water:true,weaponShape:{a:[10,1,0],b:[10,2,0],r:.02}},actual=await x.stepAsync(a,1/60,options,dispatcher),expected=y.step(b,1/60,options);
  assert.equal(actual.vertices,expected.vertices);assert.equal(actual.residual,expected.residual);assert.ok(Math.abs(actual.maxDepth-expected.maxDepth)<.000005);
  for(let j=0;j<a.pieces.length;j++){const p=worldVertices(a.pieces[j]),q=worldVertices(b.pieces[j]);p.forEach((v,k)=>assert.ok(v.distanceTo(q[k])<.000006))}
 }assert.ok(gpu.armor.stats.accepted>0);assert.ok(gpu.skin.stats.accepted>0)}finally{x.clear();y.clear();gpu.close()}
});
test('device compute transport caches staging buffers and handles device loss without live state changes',async()=>{
 let destroyed=0,created=0,resolveLoss;
 class Buffer{
  constructor(size){this.data=new ArrayBuffer(size);this.mapState='unmapped'}
  async mapAsync(){this.mapState='mapped'}
  getMappedRange(offset,size){return this.data.slice(offset,offset+size)}
  unmap(){this.mapState='unmapped'}destroy(){destroyed++}
 }
 const device={lost:new Promise(r=>resolveLoss=r),limits:{maxStorageBufferBindingSize:1<<20,maxBufferSize:1<<20,maxComputeWorkgroupsPerDimension:65535},
  addEventListener(){},createShaderModule(){return {getCompilationInfo:async()=>({messages:[]})}},createComputePipelineAsync:async()=>({getBindGroupLayout:()=>({})}),createBuffer(o){created++;return new Buffer(o.size)},
  pushErrorScope(){},popErrorScope:async()=>null,createBindGroup:()=>({}),createCommandEncoder(){return {beginComputePass:()=>({setPipeline(){},setBindGroup(){},dispatchWorkgroups(){},end(){}}),copyBufferToBuffer(src,off,dst,to,n){new Uint8Array(dst.data,to,n).set(new Uint8Array(src.data,off,n))},finish(){return {}}}},
  queue:{writeBuffer(buffer,offset,arr){new Uint8Array(buffer.data,offset,arr.byteLength).set(new Uint8Array(arr.buffer,arr.byteOffset,arr.byteLength))},submit(){}},destroy(){}
 };
 const c=await ComputeDevice.create({gpu:{requestAdapter:async()=>({requestDevice:async()=>device})}});
 assert.ok(c?.healthy);await c.run('pairs',[new Int32Array(16)],8,4,Uint32Array);const n=created;
 await c.run('pairs',[new Int32Array(16)],8,4,Uint32Array);assert.equal(created,n);assert.equal(c.stats.dispatches,2);assert.equal(c.stats.bindGroupAllocations,1);assert.equal(c.stats.bufferAllocations,n);
 resolveLoss({message:'fake loss'});await Promise.resolve();assert.equal(c.healthy,false);assert.equal(destroyed,created);await assert.rejects(c.run('pairs',[new Int32Array(16)],8,4,Uint32Array),/lost/i);
});
test('frame profiler keeps cadence, backlog and quality failures in the release gate',async()=>{
 const {CrowdFrameProfiler}=await import('../../src/creatures/gpu/frame-profiler.js'),p=new CrowdFrameProfiler({warmup:0,frames:3});
 for(let i=0;i<3;i++){p.begin(i*1000/60);await p.stage('physics',()=>{});p.end()}
 assert.equal(p.report().complete,true);assert.equal(p.report().pass,true);
 p.reset();for(let i=0;i<3;i++){p.begin(i*1000/30);p.end({backlogSeconds:i===1?.1:0,issues:i===1?1:0})}
 assert.equal(p.report().pass,false);assert.equal(p.report().backlog,true);assert.equal(p.report().qualityFailures,1);
});
