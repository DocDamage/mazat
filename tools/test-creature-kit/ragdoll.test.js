import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {V,Q} from '../../src/creatures/ragdoll/math.js';
import {RigidCapsule} from '../../src/creatures/ragdoll/body.js';
import {RagdollSolver} from '../../src/creatures/ragdoll/solver.js';
import {Joint} from '../../src/creatures/ragdoll/joints.js';
import {RigBinding} from '../../src/creatures/ragdoll/binding.js';
import {PhysicsDirector} from '../../src/creatures/ragdoll/director.js';
import {InjuryLedger,classifyImpact} from '../../src/creatures/ragdoll/injury.js';
import {GetUp} from '../../src/creatures/ragdoll/recovery.js';
import {RECOVERY_CLIPS,sampleRecovery} from '../../src/creatures/ragdoll/recovery-clips.js';
import {arena} from '../../src/creatures/world.js';
import {VrmRiderPose} from '../../src/creatures/three/ik.js';
import {CreaturePreview} from '../../src/creatures/three/runtime.js';
import {riderFixture} from './rider-fixture.js';
const dt=1/60;
const body=(id,p,extra={})=>new RigidCapsule({id,actor:id,region:'torso',p,q:Q(),axis:V(0,1,0),half:.15,radius:.10,mass:10,...extra});
const group=(b,joints=[])=>({active:true,bodies:b,joints,ignore:new Set()});
test('rigid capsule falls onto ground without nonfinite state or tunneling',()=>{
 const b=body('fall',V(0,6,0));b.v.set(2,-12,0);
 const solver=new RagdollSolver(),world=arena();let impacts=0,min=Infinity;
 for(let i=0;i<180;i++){impacts+=solver.step(dt,world,[group([b])]).length;const cap=b.capsule();min=Math.min(min,cap.a.y-b.radius,cap.b.y-b.radius)}
 assert.ok(impacts>0);assert.ok(min>-.018,'ground penetration '+min);assert.ok(b.v.length()<.9);assert.ok(Math.abs(b.q.length()-1)<1e-6);
});
test('high-speed sphere sweep detects world obstacle and bound wall',()=>{
 const w=arena({floor:0,bounds:4,obstacles:[{center:[0,1,0],radius:.45}]});
 const hit=w.ragdollSweep([-2,1,0],[2,1,0],.1);assert.ok(hit.t<.5);assert.equal(hit.material,'obstacle');
 assert.equal(w.ragdollSweep([3,1,0],[5,1,0],.1).material,'wall');
 const b=body('wall',V(-2,1,0),{half:0});b.v.x=50;const s=new RagdollSolver();
 for(let i=0;i<8;i++)s.step(dt,w,[group([b])]);
 assert.ok(b.p.x<.5,'tunneled across obstacle');
});
test('anchored capsule joint converges and preserves finite unit quaternions',()=>{
 const a=body('a',V(0,4,0)),b=body('b',V(0,3.5,0));
 const j=new Joint(a,b,V(0,3.75,0),Q(),{swing:40,twist:15});
 b.v.set(6,0,0);const s=new RagdollSolver(),g=group([a,b],[j]);g.ignore.add('a|b');
 for(let i=0;i<80;i++)s.step(dt,arena(),[g]);
 assert.ok(j.error()<.05,j.error());assert.ok(Math.abs(a.q.length()-1)<1e-6&&Math.abs(b.q.length()-1)<1e-6);
});
test('two actors collide; rigid capsules do not change lengths',()=>{
 const a=body('a',V(-.25,1,0)),b=body('b',V(.25,1,0));a.v.x=3;b.v.x=-3;
 const s=new RagdollSolver();
 for(let i=0;i<20;i++)s.step(dt,arena(),[group([a]),group([b])]);
 assert.ok(a.p.distanceTo(b.p)>.13);assert.equal(a.half,.15);assert.equal(b.half,.15);
});
test('underwater body has drag and buoyancy, without teleport on surface crossing',()=>{
 const dry=body('dry',V(0,2,0)),wet=body('wet',V(0,2,0));dry.v.z=wet.v.z=6;
 const s=new RagdollSolver(),r=new RagdollSolver();
 for(let i=0;i<30;i++){s.step(dt,arena(),[group([dry])]);r.step(dt,arena({water:3}),[group([wet])])}
 assert.ok(wet.v.z<dry.v.z*.5);assert.ok(wet.p.y>dry.p.y);
});
test('all three scale/proportion fixtures ragdoll through existing humanoid FK without modifying bones',()=>{
 for(const size of [1,.8,.55]){
  const model=riderFixture(size),rig=new VrmRiderPose(model),binding=RigBinding.rider(rig),original=new Map(Object.entries(model.bones).map(([k,b])=>[k,{p:b.position.clone(),s:b.scale.clone()}]));
  model.scene.position.y=1.8;binding.observe(dt);binding.activate({velocity:[1,-1,0]});
  const solver=new RagdollSolver(),world=arena();
  for(let i=0;i<100;i++){solver.step(dt,world,[binding]);binding.apply()}
  for(const [k,b] of Object.entries(model.bones)){assert.ok(b.position.equals(original.get(k).p));assert.ok(b.scale.equals(original.get(k).s));assert.ok(Math.abs(b.quaternion.length()-1)<1e-6)}
  assert.ok(binding.metrics().maxJoint<.09);assert.ok(binding.metrics().maxVisual<.13);
 }
});
test('standalone avatar can fall from existing pose, recover, and keep injuries; no creature required',()=>{
 const model=riderFixture(),runtime=new CreaturePreview(new T.Scene());runtime.scene.add(model.scene);model.scene.position.y=1.7;runtime.setModel(model);
 // Simulate arbitrary existing animation before triggering.
 model.bones.leftUpperArm.rotation.z=-.8;model.bones.rightUpperLeg.rotation.x=-.4;runtime.deform(dt);
 assert.ok(runtime.triggerFall('rider',{velocity:[1,-1,0],impulse:[0,0,0]}));
 let gotUp=false,sawPhysics=false;for(let i=0;i<420;i++){runtime.advance(dt);runtime.pose();const a=runtime.physics.actors.get('rider');sawPhysics||=a.state==='gettingUp';if(a.state==='animated'){gotUp=true;break}}
 assert.ok(sawPhysics&&gotUp);assert.equal(runtime.registry.claims.size,0);assert.ok(runtime.health.rider>0);assert.ok(runtime.health.rider<=100);assert.equal(runtime.physics.blocking('rider'),false);
});
test('injury thresholds, repeat-contact filtering, disabled flight and persistent injury saves',()=>{
 const l=new InjuryLedger(),e={region:'Lwing',material:'ground',speed:12,time:1};const h=l.impact(e);assert.ok(h.damage>0);assert.equal(l.impact({...e,time:1.1}),null);
 l.wound('Lwing',.9);assert.equal(l.impairments().noFlight,true);
 assert.equal(classifyImpact({speed:3,type:'ground'}),'none');assert.equal(classifyImpact({speed:8,type:'ground'}),'ragdoll');assert.equal(classifyImpact({speed:8,type:'water'}),'brace');
 const r=new PhysicsDirector(),binding=RigBinding.rider(new VrmRiderPose(riderFixture()));r.bind('rider',binding);r.setHealth('rider',65);r.actors.get('rider').ledger.wound('leftleg',.5);const save=r.serialize();r.heal('rider');r.restoreInjuries(save);assert.equal(r.actors.get('rider').ledger.health,65);assert.ok(r.impairment('rider').speed<1);
 assert.throws(()=>r.restoreInjuries({version:1,actors:{rider:{health:150,regions:{}}}}));
});
test('defeated actor cannot recover, heal does not automatically revive incapacitated body',()=>{
 const r=new PhysicsDirector(),binding=RigBinding.rider(new VrmRiderPose(riderFixture()));r.bind('rider',binding);r.setHealth('rider',0);r.impact('rider',{defeated:true,velocity:[0,0,0]});
 r.step(dt,arena());assert.equal(r.actors.get('rider').state,'incapacitated');assert.equal(r.requestRecovery('rider',arena(),{force:true}),false);
});
test('nonswimming incapacitated actor cannot use a water getup',()=>{
 const model=riderFixture();model.scene.position.y=1;const r=new PhysicsDirector(),binding=RigBinding.rider(new VrmRiderPose(model));r.bind('rider',binding,{canSwim:false});
 r.impact('rider',{force:true});assert.equal(r.requestRecovery('rider',arena({water:4}),{force:true}),false);
});
test('recovery refuses blocked corridor and preserves original bones',()=>{
 const b=RigBinding.rider(new VrmRiderPose(riderFixture()));b.activate({velocity:[0,0,0]});const w=arena(),g=new GetUp(b,w);b.deactivate();
 const last=g.last.p.clone();assert.equal(g.step(.5,{...w,clear:()=>false}),false);assert.equal(g.blocked,true);assert.ok(b.root.getWorldPosition(V()).distanceTo(last)<1e-6);
});
test('all five actual recovery motion definitions interpolate finite normalized rotations',()=>{
 assert.equal(Object.keys(RECOVERY_CLIPS).length,5);for(const n of Object.keys(RECOVERY_CLIPS))for(const t of [0,.1,.3,.5,.9,1]){
  const pose=sampleRecovery(n,t);for(const q of pose.values()){assert.ok(q.toArray().every(Number.isFinite));assert.ok(Math.abs(q.length()-1)<1e-6)}
 }
});

test('attached skinned surface follows moving root once, even before render traversal',async()=>{
 const {worldVertices}=await import('../../src/creatures/collision/surface.js');
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([0,0,0,1,0,0,0,1,0],3));
 g.setAttribute('skinIndex',new T.Uint16BufferAttribute([0,0,0,0,0,0,0,0,0,0,0,0],4));g.setAttribute('skinWeight',new T.Float32BufferAttribute([1,0,0,0,1,0,0,0,1,0,0,0],4));
 const root=new T.Group(),mesh=new T.SkinnedMesh(g,new T.MeshBasicMaterial()),bone=new T.Bone();root.add(mesh);mesh.add(bone);root.updateMatrixWorld(true);mesh.bind(new T.Skeleton([bone]));
 root.position.set(3,4,5);root.updateWorldMatrix(true,true);const sample=worldVertices(mesh);
 assert.ok(sample[0].distanceTo(V(3,4,5))<1e-6);assert.ok(sample[1].distanceTo(V(4,4,5))<1e-6);
 g.dispose();mesh.material.dispose();mesh.skeleton.dispose();
});
