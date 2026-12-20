import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createNodePhysicsPool} from '../ragdoll/node-worker-pool.mjs';
import {ThreadedRagdollSolver} from '../../src/creatures/physics-workers/threaded-solver.js';
import {StrainDispatcher} from '../../src/creatures/physics-workers/strain-dispatcher.js';
import {selectPhysicsIslands,separated} from '../../src/creatures/physics-workers/physics-lod.js';
import {packActors,unpackActors,packState} from '../../src/creatures/physics-workers/rig-codec.js';
import {RigidCapsule} from '../../src/creatures/ragdoll/body.js';
import {RagdollSolver} from '../../src/creatures/ragdoll/solver.js';
import {Joint} from '../../src/creatures/ragdoll/joints.js';
import {arena} from '../../src/creatures/world.js';
import {ThreadedCrowdPhysics} from '../../src/creatures/ragdoll/threaded-crowd.js';
import {RigBinding} from '../../src/creatures/ragdoll/binding.js';
import {VrmRiderPose} from '../../src/creatures/three/ik.js';
import {riderFixture} from './rider-fixture.js';
import {projectStrain} from '../../src/creatures/physics-workers/strain-kernel.js';
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const body=(id,actor,x,y=2,kinematic=false)=>new RigidCapsule({id,actor,region:'torso',p:V(x,y),q:new T.Quaternion(),axis:V(0,1,0),half:.1,radius:.2,mass:10,kinematic});
const actor=(id,bodies,joints=[])=>({actor:id,active:bodies.some(b=>!b.kinematic),bodies,joints,ignore:new Set()});
function state(actors){return actors.flatMap(a=>a.bodies).map(packState)}
function near(a,b){assert.equal(a.length,b.length);for(let i=0;i<a.length;i++){assert.equal(a[i].id,b[i].id);assert.equal(a[i].support,b[i].support);for(const k of ['p','q','v','w','oldP','oldQ'])for(let j=0;j<a[i][k].length;j++)assert.ok(Math.abs(a[i][k][j]-b[i][k][j])<1e-10,k+' '+a[i].id+' '+a[i][k][j]+' '+b[i][k][j])}}
test('worker island solver reproduces shared reference states, impulses, water and kinematic contacts',async()=>{
 const pool=createNodePhysicsPool({size:3}),s=new ThreadedRagdollSolver({pool}),r=new RagdollSolver();
 try{
  const a=body('a','a',0),b=body('b','a',.3),j=new Joint(a,b,V(.15,2),new T.Quaternion(),{swing:45,twist:20});
  a.v.set(0,-7,0);b.v.set(0,-5,0);
  const c=body('c','c',8);c.v.set(-2,-5,0);const d=body('d','d',8.35,2,true);
  const actors=[actor('a',[a,b],[j]),actor('c',[c]),actor('d',[d]),actor('far',[body('far','far',25,2,true)])],reference=unpackActors(packActors(actors));
  const world=arena({water:1,obstacles:[{center:[8,0,0],radius:.5}]});
  for(let i=0;i<45;i++){const h=await s.stepAsync(1/60,world,actors),expected=r.step(1/60,world,reference);assert.deepEqual(h,expected);near(state(actors),state(reference))}
  assert.ok(s.stats.parallel>0);assert.ok(s.stats.kinematic>0);assert.equal(s.stats.localFallbacks,0);assert.equal(s.time,r.time);
 }finally{pool.close()}
});
test('isolated worker results with overlapping solved envelopes are rejected and replayed',async()=>{
 const pool=createNodePhysicsPool({size:2}),s=new ThreadedRagdollSolver({pool,padding:0}),r=new RagdollSolver();
 try{
  // Prediction ignores contact-generated projection. An obstacle pushes one
  // sphere into the other after initially separated actor envelopes.
  const a=body('a','a',0,2),b=body('b','b',.7,2),actors=[actor('a',[a]),actor('b',[b])],reference=unpackActors(packActors(actors));
  const w=arena({obstacles:[{center:[-.25,2,0],radius:.65}]});
  assert.equal(selectPhysicsIslands(actors,1/120,{padding:0}).length,2);
  await s.stepAsync(1/60,w,actors);r.step(1/60,w,reference);near(state(actors),state(reference));
  assert.ok(s.stats.replays>0,'expected conservative replay');assert.equal(s.stats.localFallbacks,0);
 }finally{pool.close()}
});
test('explicit pairs and overlapping envelopes retain all constraints; distant kinematic LOD is lossless',()=>{
 const a=actor('a',[body('a','a',0)]),b=actor('b',[body('b','b',10)]),c=actor('c',[body('c','c',25,2,true)]);
 const groups=selectPhysicsIslands([a,b,c],1/120,{links:[['a','b']]});assert.deepEqual(groups.map(x=>x.tier),['contact-island-full','kinematic-exact']);
 assert.equal(separated([{envelope:[0,0,0,1,1,1]},{envelope:[1,0,0,2,1,1]}]),false);
});
test('unsupported custom worlds and worker failures replay locally without missing collision or time',async()=>{
 const pool=createNodePhysicsPool({size:1}),s=new ThreadedRagdollSolver({pool}),r=new RagdollSolver();
 try{
  const actors=[actor('a',[body('a','a',0,.4)])],reference=unpackActors(packActors(actors)),w=arena();
  const custom={...w};await s.stepAsync(1/60,custom,actors);r.step(1/60,custom,reference);near(state(actors),state(reference));
  pool.close();await s.stepAsync(1/60,w,actors);r.step(1/60,w,reference);near(state(actors),state(reference));
  assert.equal(s.stats.localFallbacks,2);
 }finally{pool.close()}
});
test('strain worker uses the identical packed kernel, transfers copies and retains cached topology',async()=>{
 const pool=createNodePhysicsPool({size:2}),dispatcher=new StrainDispatcher(pool);
 try{
  const f=x=>new Float64Array(x),work={base:f([0,0,0,2,0,0]),points:f(6),ea:new Int32Array([0]),eb:new Int32Array([3]),rest:f([1]),low:f([.68]),high:f([1.17]),low2:f([.68**2]),high2:f([1.17**2]),weightA:f([.5]),weightB:f([.5]),ratios:f(1),componentStats:f(8),rejected:new Uint8Array(2)};
  const capture={key:'test-topology',work,params:{inv:[1,1],components:[0,0],iterations:12,stretch:1.17,compression:.68,limit:.4,strength:1}};
  const local={project:c=>projectStrain(c.work,c.params)};
  const expected=Array.from(local.project(capture).points);
  for(let i=0;i<2;i++){const output=await dispatcher.solve(local,capture);assert.deepEqual(Array.from(output.points),expected);assert.equal(work.base.byteLength,48)}
  assert.equal(dispatcher.stats.cacheHits,1);assert.equal(dispatcher.stats.failures,0);
 }finally{pool.close()}
});
test('async crowd runs original three fixture scales, serializes mutation, reports time debt',async()=>{
 const pool=createNodePhysicsPool({size:2}),crowd=new ThreadedCrowdPhysics({world:arena(),pool,backend:"workers"});
 try{
  for(const [i,scale] of [.55,.8,1].entries()){
   const a=riderFixture(scale);a.scene.position.set(i*5,2,0);a.scene.updateMatrixWorld(true);const b=RigBinding.rider(new VrmRiderPose(a),{actor:'fixture-'+i,fitSkin:false});crowd.add(b);crowd.impact(b.actor,{force:true,velocity:[0,-2,0]});
  }
  const task=crowd.advanceAsync(1/60);assert.throws(()=>crowd.remove('fixture-0'),/in flight/);await assert.rejects(crowd.advanceAsync(1/60),/in flight/);await task;
  crowd.enqueue(c=>c.remove('fixture-0'));const report=await crowd.advanceAsync(1/60);assert.equal(report.steps,1);assert.equal(crowd.actors.size,2);assert.equal(report.droppedSeconds,0);
  // Real wall-clock catch-up can exceed the per-call cap, but time isn't thrown away.
  const lag=await crowd.advanceAsync(.2);assert.equal(lag.steps,8);assert.ok(lag.backlogSeconds>.01);assert.equal(lag.droppedSeconds,0);
  assert.deepEqual(crowd.status().physics.issues,{});assert.equal(crowd.status().workerFault,null);
 }finally{crowd.dispose()}
});
test('adaptive policy chooses the faster backend without changing any quality parameters',async()=>{
 const {BackendPolicy}=await import('../../src/creatures/physics-workers/backend-policy.js'),p=new BackendPolicy({warmup:3,probeEvery:120});
 for(let i=0;i<6;i++){const b=p.choose('scene');p.observe('scene',b,b==='local'?5:20)}
 assert.equal(p.choose('scene'),'local');
 assert.equal(p.choose('high',{eligible:false}),'local');
 const w=new BackendPolicy({warmup:3});for(let i=0;i<6;i++){const b=w.choose('scene');w.observe('scene',b,b==='workers'?5:25)}
 assert.equal(w.choose('scene'),'workers');
});
test('equipment worker preserves exact BVH traversal, layered cloth/hair/plate output and previous state',async()=>{
 const {CollisionRuntime}=await import('../../src/creatures/collision/runtime.js');
 const {EquipmentDispatcher}=await import('../../src/creatures/physics-workers/equipment-dispatcher.js');
 const {worldVertices}=await import('../../src/creatures/collision/surface.js');
 const pool=createNodePhysicsPool({size:2}),dispatcher=new EquipmentDispatcher(pool);
 function avatar(){
  const scene=new T.Scene(),body=new T.Mesh(new T.PlaneGeometry(2,2,4,4),new T.MeshBasicMaterial({name:'_SKIN'}));
  scene.add(body);const pieces=[];
  for(const name of ['steel armor','_CLOTH','hair back']){const m=new T.Mesh(new T.PlaneGeometry(.15,.15,2,2),new T.MeshBasicMaterial({name}));m.position.set(0,1,-.012);scene.add(m);pieces.push(m)}
  scene.updateMatrixWorld(true);return {scene,pieces};
 }
 const a=avatar(),b=avatar(),x=new CollisionRuntime({strictTiming:true,maxMilliseconds:5000}),y=new CollisionRuntime({strictTiming:true,maxMilliseconds:5000});
 x.world=y.world=arena({floor:-2,water:.2});
 try{
  for(let i=0;i<3;i++){
   a.pieces[1].position.z+=.001;b.pieces[1].position.z+=.001;
   dispatcher.beginFrame();const actual=await x.stepAsync(a,1/60,{water:true,weaponShape:{a:[0,1,-.1],b:[0,1,.1],r:.02}},dispatcher),expected=y.step(b,1/60,{water:true,weaponShape:{a:[0,1,-.1],b:[0,1,.1],r:.02}});
   for(const k of ['meshes','vertices','residual','maxDepth','issues'])assert.deepEqual(actual[k],expected[k],k);
   for(let j=0;j<a.pieces.length;j++){const aa=worldVertices(a.pieces[j]),bb=worldVertices(b.pieces[j]);assert.equal(aa.length,bb.length);aa.forEach((v,k)=>assert.ok(v.distanceTo(bb[k])<1e-10))}
  }
  assert.equal(dispatcher.stats.jobs,9);assert.equal(dispatcher.stats.failures,0);
 }finally{x.clear();y.clear();pool.close()}
});
test('worker world revision changes during a tick force exact local replay',async()=>{
 const {withStructures}=await import('../../src/kinds/structure/physics-world.js');
 const id='wall-1',manifest={pieces:[{pieceId:id,piece:'wall',state:'intact',translation:[0,1,0],facing:0}],assets:{wall:{states:{intact:{colliders:[{center:[0,0,0],size:[.2,2,2]}]},open:{colliders:[]}}}}};
 const world=withStructures(arena(),manifest),pool=createNodePhysicsPool({size:2}),s=new ThreadedRagdollSolver({pool}),r=new RagdollSolver();
 try{
  const a=[actor('a',[body('a','a',0,1)])],b=unpackActors(packActors(a)),task=s.stepAsync(1/60,world,a);
  const state=Object.keys(manifest.assets[manifest.pieces[0].piece].states).find(k=>k!==manifest.pieces[0].state);world.setStructureState(id,state);
  await task;r.step(1/60,world,b);near(stateOf(a),stateOf(b));assert.equal(s.stats.localFallbacks,1);assert.equal(s.fault,null);
 }finally{pool.close()}
 function stateOf(a){return a.flatMap(x=>x.bodies).map(packState)}
});
test('terminating a busy pool replays the original tick without committing partial results',async()=>{
 const pool=createNodePhysicsPool({size:2}),s=new ThreadedRagdollSolver({pool}),r=new RagdollSolver(),w=arena();
 const a=[actor('a',[body('a','a',0,1)]),actor('b',[body('b','b',8,1)])],b=unpackActors(packActors(a));
 const task=s.stepAsync(1/60,w,a);pool.close();await task;r.step(1/60,w,b);
 near(state(a),state(b));assert.equal(s.stats.localFallbacks,1);assert.ok(s.fault);assert.equal(s.time,r.time);
});
