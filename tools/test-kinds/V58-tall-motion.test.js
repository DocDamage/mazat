import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {tallLift} from '../../src/kinds/structure/production/architecture/extra-motion.js';
import {selection,SIZES} from '../../src/kinds/structure/production/architecture/catalog.js';
import {planner} from '../../src/kinds/structure/production/architecture/plan.js';
import {buildArchitectureKit} from '../../src/kinds/structure/production/architecture/kit.js';
import {loadWallPreview} from '../../src/kinds/structure/production/wall-preview.js';
import {ProductionSession} from '../../src/kinds/structure/production/session.js';
import {fractureGeometry} from '../../src/kinds/structure/advanced/live-fracture.js';

const rowsFor=(stops,size='standard')=>{
 const s=selection('lift_tower','modern',size);
 return tallLift(s,planner(s),stops);
};
const near=(a,b)=>assert.ok(Math.abs(a-b)<.002,String(a)+' expected '+String(b));

test('V58 tall tower heights from 5 to 20 stay in one region and align at every landing',()=>{
 for(const bad of [4,5.5,21,NaN])assert.throws(()=>rowsFor(bad));
 for(const [size,scale] of Object.entries(SIZES))for(let n=5;n<=20;n++){
  const rows=rowsFor(n,size);
  assert.equal(rows.length,15+4*n);
  assert.ok(rows.length<=95);
  const indexed=new Map();
  for(const r of rows){
   assert.ok(!indexed.has(r.id)&&r.supports.every(id=>indexed.has(id)));
   indexed.set(r.id,r);
  }
  const floor=indexed.get('floor');
  assert.equal(floor.motion.stops,n);
  for(let i=0;i<n;i++){
   const deck=indexed.get('landing'+i);
   near(deck.center[1]+deck.size[1]/2,scale*(.18+2.8*i));
   near(deck.center[1],floor.center[1]+floor.motion.amount*i);
   assert.ok(indexed.has('call'+i));
   for(const k of [0,2])assert.equal(indexed.get('gate'+i+'_'+k).motion.landing,i);
  }
 }
});
async function makeRoom(t,stops=20){
 const s=selection('lift_tower'),k=await buildArchitectureKit(s,{legacy:false,sectionRows:rowsFor(stops)});
 const world=new ProductionSession(new T.Scene());
 t.after(()=>world.dispose());
 const room=await world.addRoom('shaft',[0,0,0],await loadWallPreview(k));
 const mech=room.mechanisms,car=mech.groups.get('lift');
 function advance(n){
  for(let i=0;i<n;i++){
   const changed=world.advanceMechanisms(1/60,3);
   assert.ok(changed<=10);
   world.gameplay.tick(1/60);
   for(const gate of car.gates)if(gate.value>0)assert.equal(car.value,gate.stop,'Car cannot pass an open gate');
  }
 }
 return {world,room,car,mech,advance,k};
}
test('V58 express ride, gate sequencing, emergency stop, return and midflight persistence',async t=>{
 const {world,room,car,mech,advance}=await makeRoom(t);
 assert.equal(car.top,19);
 assert.equal(mech.call('floor',20),false);
 advance(40);
 assert.ok(world.gameplay.addActor('rider',[0,.93,0]));
 advance(4);
 const rider=world.gameplay.actors.get('rider');
 assert.ok(rider.ride);assert.ok(mech.toggle('call19'));
 advance(300);
 assert.ok(car.value>5&&car.value<19);near(rider.mesh.position.y,.93+car.value*2.8);
 assert.equal(room.transport.exit('rider'),false);
 const midway=car.value;
 assert.ok(mech.emergency('floor',true));advance(50);assert.equal(car.value,midway);
 const save=JSON.parse(JSON.stringify(world.save()));
 const other=await makeRoom(t);
 other.mech.restore(save.rooms[0][6],(id,pose)=>other.world.applyMechanism(other.room,id,pose),other.room.rt.health);
 assert.deepEqual(other.mech.save(),mech.save());
 assert.ok(mech.emergency('floor',false));advance(600);
 assert.equal(car.value,19);assert.equal(car.gates[19].value,1);
 near(room.meshes.get('counterweight').position.y,1.23);
 near(rider.mesh.position.y,54.13);
 assert.ok(room.transport.exit('rider'));advance(12);near(rider.mesh.position.y,54.13);
 assert.ok(mech.toggle('call0'));advance(920);assert.equal(car.value,0);
 near(rider.mesh.position.y,54.13);
});
test('V58 all 20 calls fit, duplicate requests coalesce and destroyed guide halts service',async t=>{
 const {room,mech,car,advance}=await makeRoom(t);
 advance(50);
 for(let i=19;i>=0;i--)assert.ok(mech.toggle('call'+i));
 assert.equal(car.queue.length,19);
 assert.ok(mech.call('floor',8));assert.equal(car.queue.length,19);
 advance(110);assert.ok(car.value>0);
 const before=car.value;room.rt.health.set('jambL',0);
 advance(40);assert.equal(before,car.value);
 assert.equal(car.reason,'Broken linkage');
 const saved=JSON.parse(JSON.stringify(mech.save()));
 assert.doesNotThrow(()=>mech.restore(saved,()=>{},room.rt.health));
});
test('V58 full-height guide walls, cables and landing surfaces can be cut at runtime',async t=>{
 const {room,k}=await makeRoom(t);
 assert.ok(k.triangles[0]<20000&&k.triangles[0]>=k.triangles[1]&&k.triangles[1]>=k.triangles[2]);
 for(const name of ['cable0','guide0','jambR','rear_panel','gate19_2','landing19','counterweight','call19']){
  const geometry=room.meshes.get(name).geometry;
  const box=geometry.boundingBox,hit=box.getCenter(new T.Vector3()),size=box.getSize(new T.Vector3()).toArray();
  const axis=size.indexOf(Math.min(...size)),normal=new T.Vector3().setComponent(axis,1);
  hit.setComponent(axis,box.max.getComponent(axis));
  const cut=fractureGeometry(geometry,{hit,normal,kind:room.rt.kinds.get(name),count:3,budget:1500,seed:42});
  assert.ok(cut?.fragments.length>=2,name);
  assert.ok(cut.triangles<=1500);
  for(const fragment of cut.fragments)fragment.geometry.dispose();
 }
});
test('V58 complete 20-storey building admits all colliders, boards in a live lift and disembarks on floor 20',async t=>{
 const {buildRegionalKit}=await import('../../src/kinds/structure/production/architecture/regions.js');
 const {regionalLoader}=await import('../../src/kinds/structure/production/architecture/region-runtime.js');
 const kit=await buildRegionalKit({...selection('tower'),building:{floors:20}},{legacy:false});
 const world=new ProductionSession(new T.Scene());
 t.after(()=>world.dispose());
 await world.addAuthored(regionalLoader(kit));
 assert.equal(world.rooms.size,21);
 assert.ok(world.physics.colliders.size>512);
 const entry=world.rooms.get('region_lift');
 const car=entry.mechanisms.groups.get('lift');
 function advance(n){
  for(let i=0;i<n;i++){
   assert.ok(world.advanceMechanisms(1/60,3)<=10);
   world.gameplay.tick(1/60);
  }
 }
 advance(40);
 assert.ok(world.gameplay.addActor('guest',[0,.75,0]));
 assert.ok(entry.transport.board('guest','floor',true));
 const a=world.gameplay.actors.get('guest');near(a.mesh.position.y,1.05);
 assert.ok(entry.mechanisms.toggle('call19'));advance(860);
 assert.equal(car.value,19);assert.ok(entry.transport.exit('guest'));advance(20);
 near(a.mesh.position.y,54.25);assert.equal(a.ride,null);
 console.log('20 storeys,',kit.allRows.length,'destructible modules,',world.physics.colliders.size,'colliders including the passenger');
});
