import test from 'node:test';
import assert from 'node:assert/strict';
import {SaveVault} from '../../src/kinds/structure/production/save-vault.js';
import {Authority,IntentPrediction} from '../../src/kinds/structure/production/replication.js';
import {FrameGovernor} from '../../src/kinds/structure/production/render-budget.js';
import {RigidPhysics} from '../../src/kinds/structure/production/rigid-physics.js';
import * as T from 'three';
const storage=()=>{const m=new Map();return {m,getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)}};
test('journal serializes writes, detects corrupted generation, retains prior state on failed write',async()=>{
 const s=storage(),v=new SaveVault(s,'world',{validate:x=>Number.isInteger(x?.revision)});
 assert.deepEqual(await Promise.all([v.save({revision:1}),v.save({revision:2})]),[1,2]);
 assert.deepEqual(await v.load(),{revision:2});s.m.set('world.1','corrupt');assert.deepEqual(await v.load(),{revision:1});
 s.setItem=()=>{throw Error('quota')};await assert.rejects(v.save({revision:3}),/quota/);assert.deepEqual(await v.load(),{revision:1});
});
test('authority denies unauthorized intents, replays latest acknowledgement and supports catchup or snapshot',async()=>{
 let health=5;const a=new Authority(()=>({health:--health}),()=>({health}),{historyLimit:2,authorize:(_p,_a,t)=>t==='wall'});a.connect('peer');
 const m={seq:1,action:'interact',target:'wall'},p=await a.receive('peer',m);assert.deepEqual(await a.receive('peer',m),p);assert.equal(health,4);
 await assert.rejects(a.receive('peer',{...m,seq:2,target:'forbidden'}));await a.receive('peer',{...m,seq:2});await a.receive('peer',{...m,seq:3});assert.equal(a.since(0).snapshot.state.health,2);assert.equal(a.since(1).packets.length,2);
 let visual;const prediction=new IntentPrediction({render:x=>visual=x,predict:(x,i)=>({...x,door:i.open})});prediction.sync({health:2,door:false});prediction.enqueue({seq:1,open:true});assert.equal(visual.door,true);prediction.reject(1);assert.equal(visual.door,false);assert.equal(visual.health,2)
});
test('frame telemetry includes long hitch and over-budget samples without per-frame sorting',()=>{
 const g=new FrameGovernor();for(let i=0;i<180;i++)g.sample(i===179?99:16);assert.equal(g.timing.max,99);assert.equal(g.timing.p95,16);assert.equal(g.timing.overBudget,1);
});
test('static collider shape is reused, malformed geometry cannot allocate a collider',async()=>{
 const p=new RigidPhysics({cap:2});await p.ready;const m=new T.Mesh(new T.BoxGeometry(1,1,1));const row=p.setCollider('a','wall',m),shape=row.collider.shape;
 for(let i=0;i<50;i++)p.setCollider('a','wall',m);assert.equal(row.collider.shape,shape);assert.equal(p.colliders.size,1);
 const bad=new T.Mesh(new T.BufferGeometry());assert.throws(()=>p.setCollider('a','bad',bad));assert.equal(p.colliders.size,1);p.removeWorld('a');assert.equal(p.colliders.size,0);p.dispose();m.geometry.dispose();m.material.dispose();bad.geometry.dispose();bad.material.dispose()
});
test('actual humanoid bones are animated and enter MAZAT joint ragdoll on debris reaction',async()=>{
 const {AvatarReaction}=await import('../../src/kinds/structure/production/avatar.js'),{RIG_DATA}=await import('../../src/creatures/rider/rig-data.js');
 const root=new T.Group(),bones={};for(const [name,parent,offset] of RIG_DATA){const b=new T.Bone();b.name=name;b.position.fromArray(offset);(parent?bones[parent]:root).add(b);bones[name]=b}root.updateMatrixWorld(true);
 const actor=new AvatarReaction({id:'avatar',rig:{root,bones,standHeight:1},world:{groundHeight:()=>0}});
 const p=new T.Vector3(0,.75,0),before=bones.leftUpperLeg.quaternion.clone();actor.tick(1/30,p,true);assert.ok(before.angleTo(bones.leftUpperLeg.quaternion)>0.001);
 actor.react({normal:[1,0,0],strength:1,animation:'ragdoll'});assert.ok(actor.blocked);actor.tick(1/60,p,false);assert.ok(actor.binding.bodies.length>=5);actor.dispose()
});
test('V34 avatar collision uses real wall triangle contact and CCD; removed wall is ignored',async()=>{
 const {AvatarWorld}=await import('../../src/kinds/structure/production/avatar-world.js');
 const p=new RigidPhysics({cap:1});await p.ready;
 const wall=new T.Mesh(new T.BoxGeometry(.2,3,3));wall.position.x=1;p.setCollider('room','wall',wall);
 const world=new AvatarWorld(p,()=>-2);
 const hit=world.ragdollSweep([0,0,0],[2,0,0],.2);
 assert.ok(hit&&hit.t<.6&&hit.normal[0]<-.9,JSON.stringify(hit));
 const contacts=world.ragdollContacts([.8,0,0],.2);assert.ok(contacts.some(c=>c.depth>0&&c.normal[0]<-.9),JSON.stringify(contacts));
 p.removeWorld('room');assert.equal(world.ragdollSweep([0,0,0],[2,0,0],.2),null);assert.equal(world.metrics.rebuilds,2);p.dispose();wall.geometry.dispose();wall.material.dispose()
});
