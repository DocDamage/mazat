import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {ProductionSession} from '../../src/kinds/structure/production/session.js';
import {loadWallPreview} from '../../src/kinds/structure/production/wall-preview.js';
import {buildArchitectureKit} from '../../src/kinds/structure/production/architecture/kit.js';
import {MOTION_GROUPS,motionParts} from '../../src/kinds/structure/production/architecture/extra-motion.js';
import {planner} from '../../src/kinds/structure/production/architecture/plan.js';
import {selection} from '../../src/kinds/structure/production/architecture/catalog.js';
import {ArchitectureMechanisms,transformMotion} from '../../src/kinds/structure/production/architecture/mechanisms.js';

const types={...MOTION_GROUPS.transport,...MOTION_GROUPS.entrances};
function parts(type,stops=3,size='standard'){
 const s={type,stops,size,style:'modern',material:types[type]};
 return motionParts(s,planner(s));
}
async function room(t,type,stops=3,transform=null){
 const rows=parts(type,stops);
 if(transform)transform(rows);
 const kit=await buildArchitectureKit(selection(type),{legacy:false,sectionRows:rows});
 const world=new ProductionSession(new T.Scene());
 t.after(()=>world.dispose());
 const entry=await world.addRoom('unit',[1,0,0],await loadWallPreview(kit));
 function step(n){
  for(let i=0;i<n;i++){
   const used=world.advanceMechanisms(1/60,3);
   assert.ok(used<=10);
   world.gameplay.tick(1/60);
   const lift=entry.mechanisms.order.find(g=>g.deck?.lift);
   if(lift)for(const gate of lift.gates)if(gate.value>0)assert.equal(lift.value,gate.stop);
  }
 }
 return {world,entry,drive:entry.mechanisms,step};
}
test('V49/V53 moving assets have addressable actuators and remain under all quality caps',()=>{
 for(const type of Object.keys(types))for(const size of ['compact','standard','large']){
  const rows=parts(type,3,size),meshes=new Map(),health=new Map();
  assert.ok(rows.length<=96&&rows.length>=2);
  for(const r of rows){
   assert.ok(r.supports.every(id=>meshes.has(id)));assert.ok(!meshes.has(r.id));
   meshes.set(r.id,{position:new T.Vector3(...r.center),quaternion:new T.Quaternion(...r.rotation)});
   health.set(r.id,100);
  }
  const drive=new ArchitectureMechanisms(rows.filter(r=>r.motion).map(r=>({id:r.id,...r.motion})),meshes);
  for(const g of drive.order)if(!g.car)assert.ok(drive.toggle(g.members[0].id));
  for(let i=0;i<80;i++)assert.ok(drive.tick(1/60,health,(id,pose)=>assert.ok(pose.position.toArray().every(Number.isFinite)),10)<=10);
 }
});
test('V49 four-storey elevator carries passengers after gates close, counterweight travels oppositely and restored call panels work',async t=>{
 const {world,entry,drive,step}=await room(t,'lift_tower',4);
 const g=drive.groups.get('lift');
 assert.equal(g.top,3);step(40);assert.equal(g.gates[0].value,1);
 assert.ok(world.gameplay.addActor('guest',[1,.93,0]));step(3);
 const actor=world.gameplay.actors.get('guest');
 assert.ok(actor.ride);assert.ok(drive.toggle('call3'));
 step(8);assert.equal(g.value,0);assert.equal(entry.transport.exit('guest'),false);
 step(66);assert.ok(g.value>0);
 assert.ok(entry.meshes.get('counterweight').position.y<9.63);
 const data=JSON.parse(JSON.stringify(world.save()));
 const copy=await room(t,'lift_tower',4);
 copy.drive.restore(data.rooms[0][6],(id,pose)=>copy.world.applyMechanism(copy.entry,id,pose),copy.entry.rt.health);
 assert.deepEqual(copy.drive.save(),drive.save());
 step(350);assert.equal(g.value,3);assert.equal(g.gates[3].value,1);
 assert.ok(Math.abs(actor.mesh.position.y-9.33)<.001);
 assert.ok(entry.transport.exit('guest'));step(20);
 assert.ok(Math.abs(actor.mesh.position.y-9.33)<.01);assert.ok(actor.mesh.position.z>1.6);
 assert.ok(drive.toggle('call0'));step(35);
 entry.rt.health.set('cable0',0);const v=g.value;step(12);
 assert.equal(v,g.value);assert.equal(g.reason,'Broken linkage');
 entry.rt.health.set('cable0',80);entry.rt.health.set('landing0',0);step(12);assert.equal(g.value,v);
});
test('V49 rotated and prefixed two-stop car preserves ride axis and panel IDs',async t=>{
 const q=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.PI/2);
 const {world,entry,drive,step}=await room(t,'lift_tower',2,rows=>{
  for(const row of rows){
   row.center=new T.Vector3(...row.center).applyQuaternion(q).toArray();
   row.rotation=q.clone().multiply(new T.Quaternion(...row.rotation)).toArray();
   row.id='p0_'+row.id;row.supports=row.supports.map(k=>'p0_'+k);
   if(row.motion)row.motion=transformMotion(row.motion,q,[0,0,0],'p0_');
  }
 });
 step(32);assert.ok(world.gameplay.addActor('guest',[1,.93,0]));step(4);
 assert.ok(drive.toggle('p0_call1'));step(210);assert.ok(entry.transport.exit('guest'));
 const a=world.gameplay.actors.get('guest');assert.ok(a.mesh.position.x>2.8&&Math.abs(a.mesh.position.y-3.73)<.001);
});
test('V53 Automatic doors admit a nearby actor, then close when clear',async t=>{
 const {world,drive,step}=await room(t,'automatic_door');
 const g=drive.groups.get('automatic');assert.ok(world.gameplay.addActor('passerby',[1,.75,1]));
 step(40);assert.equal(g.value,1);world.gameplay.removeActor('passerby');step(40);assert.equal(g.value,0);
});
test('V49 powered escalator disembarks on its authored landing and stops with motor damage',async t=>{
 const {world,entry,drive,step}=await room(t,'escalator_drive');
 assert.ok(world.gameplay.addActor('guest',[1,.96,0]));
 assert.ok(drive.toggle('step0'));step(290);
 const actor=world.gameplay.actors.get('guest');assert.equal(actor.ride,null);
 assert.ok(actor.mesh.position.z>3&&Math.abs(actor.mesh.position.y-2.96)<.01);
 const g=drive.groups.get('escalator'),v=g.value;entry.rt.health.set('motor',0);step(20);assert.equal(v,g.value);
});
