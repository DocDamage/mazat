import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {arena} from '../../src/creatures/world.js';
import {CrowdPhysics} from '../../src/creatures/ragdoll/crowd.js';
import {RigBinding} from '../../src/creatures/ragdoll/binding.js';
import {RigidCapsule} from '../../src/creatures/ragdoll/body.js';
import {RagdollSolver} from '../../src/creatures/ragdoll/solver.js';
import {environmentContacts} from '../../src/creatures/ragdoll/contacts.js';
import {worldVertices} from '../../src/creatures/collision/surface.js';
import {SkinCorrection} from '../../src/creatures/collision/skin.js';
import {VrmRiderPose} from '../../src/creatures/three/ik.js';
import {riderFixture} from './rider-fixture.js';
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const ball=(id,x,kinematic=false)=>new RigidCapsule({id,actor:id,region:'torso',p:V(x,2,0),q:new T.Quaternion(),axis:V(0,1,0),half:.1,radius:.3,mass:10,kinematic});
test('exact mutable pair broad phase retains cross-actor overlap, including kinematic actors',()=>{
 const a=ball('a',0),b=ball('b',.3,true);
 const solver=new RagdollSolver();solver.step(1/60,arena(),[{active:true,bodies:[a],joints:[],ignore:new Set()},{active:false,bodies:[b],joints:[],ignore:new Set()}]);
 assert.ok(a.p.distanceTo(b.p)>.57);assert.equal(b.p.x,.3);
});
test('contact envelope exits only when both swept endpoints and support points clear',()=>{
 const world=arena(),body=ball('a',0);assert.equal(world.ragdollRegionClear(body.p,body.oldP,body.contactExtent),true);
 body.oldP.set(0,2,0);body.p.set(0,.1,0);
 assert.equal(world.ragdollRegionClear(body.p,body.oldP,body.contactExtent),false);assert.ok(environmentContacts(body,world,true).some(c=>c.material==='ground'));
 const busy=arena({obstacles:[{center:[0,2,0],radius:.5}]});assert.equal(busy.ragdollRegionClear(V(0,2,0),null,.5),false);
});
test('crowd fixed step, unique actors, capacity reservation and safe removal at three fixture scales',()=>{
 const crowd=new CrowdPhysics({world:arena(),maxBodies:70});const actors=[];
 for(const [i,scale] of [.55,.8,1].entries()){
  const avatar=riderFixture(scale);avatar.scene.position.set(i*3,1,0);avatar.scene.updateMatrixWorld(true);
  const b=RigBinding.rider(new VrmRiderPose(avatar),{actor:'fixture-'+i,fitSkin:false});crowd.add(b);actors.push(b);
 }
 assert.throws(()=>crowd.add(actors[0]),/duplicate/);
 const fourth=RigBinding.rider(new VrmRiderPose(riderFixture()),{actor:'extra',fitSkin:false});
 assert.throws(()=>crowd.add(fourth),/budget/);assert.equal(crowd.actors.size,3);
 for(const b of actors)assert.ok(crowd.impact(b.actor,{force:true,velocity:[0,-1,0]}));
 const time=crowd.advance(1/30);assert.equal(time.steps,2);assert.equal(crowd.director.solver.time,1/30);
 assert.deepEqual(crowd.status().physics.issues,{});
 crowd.remove('fixture-1');assert.equal(crowd.actors.size,2);assert.equal(actors[1].active,false);
 crowd.clear();assert.equal(crowd.reserved,0);
});
test('cached skin read retains live source changes, normalized weights, and independent buffers',()=>{
 const bone=new T.Bone(),geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute([0,0,0,1,0,0,0,1,0],3));
 geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(new Uint16Array(12),4));
 geo.setAttribute('skinWeight',new T.Uint8BufferAttribute([255,0,0,0,255,0,0,0,255,0,0,0],4,true));
 const mesh=new T.SkinnedMesh(geo,new T.MeshBasicMaterial());mesh.add(bone);mesh.bind(new T.Skeleton([bone]));mesh.updateMatrixWorld(true);
 const correction=new SkinCorrection(mesh),first=correction.read();geo.attributes.position.setX(1,2);
 const second=correction.read(first);assert.equal(first,second);assert.equal(second[1].x,2);assert.equal(worldVertices(mesh)[1].x,2);
 correction.dispose();assert.equal(mesh.geometry,geo);assert.equal(geo.attributes.skinWeight.getX(0),1);
 const half=new T.Float16BufferAttribute(new Uint16Array(9),3);half.setXYZ(1,.5,.25,.125);
 geo.setAttribute('position',half);const halfCorrection=new SkinCorrection(mesh);
 assert.equal(halfCorrection.read()[1].x,.5);assert.equal(worldVertices(mesh)[1].z,.125);
 halfCorrection.dispose();assert.equal(mesh.geometry,geo);
});
