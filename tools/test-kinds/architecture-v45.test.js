import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Quaternion,Object3D} from 'three';
import {selection} from '../../src/kinds/structure/production/architecture/catalog.js';
import {buildArchitectureKit,compositionRows} from '../../src/kinds/structure/production/architecture/kit.js';
import {wallPlacement,roomPlacements} from '../../src/kinds/structure/production/architecture/custom-plan.js';
import {ArchitectureMechanisms,motionPose} from '../../src/kinds/structure/production/architecture/mechanisms.js';
test('all eight mechanism families author moving intact members and survive composition',async()=>{
 for(const type of ['door','double_door','garage_door','shutters','elevator','platform','escalator','vent','roof_hvac']){
  const s=selection(type),k=await buildArchitectureKit(s,{legacy:false});assert.ok(k.manifest.mechanisms.length,type);
  const rows=compositionRows([{...s,position:[2,1,4],rotation:90}]);
  assert.ok(rows.some(r=>r.motion?.group.startsWith('p0_')));
  for(const r of rows.filter(r=>r.motion)){const p=motionPose(r.motion,r.center,r.rotation,.4);assert.ok(p.position.toArray().every(Number.isFinite))}
 }
});
test('mechanism state, lock, trajectory and broken part stop',async()=>{
 const k=await buildArchitectureKit(selection('door'),{legacy:false}),meshes=new Map(k.rows.map(r=>{const o=new Object3D();o.position.fromArray(r.center);o.quaternion.fromArray(r.rotation);return [r.id,o]}));
 const controller=new ArchitectureMechanisms(k.manifest.mechanisms,meshes),health=new Map(k.rows.map(r=>[r.id,100])),poses=new Map(),apply=(id,p)=>poses.set(id,p);
 assert.ok(controller.toggle('leaf0'));for(let i=0;i<60;i++)controller.tick(1/30,health,apply);
 assert.ok(poses.get('leaf0').position.distanceTo(meshes.get('leaf0').position)>.1);const state=controller.save();assert.equal(state[0][1],1);
 assert.ok(controller.toggle('leaf0',true));assert.equal(controller.toggle('leaf0'),false);assert.ok(controller.toggle('leaf0',true));assert.ok(controller.toggle('leaf0'));
 health.set('handle0',0);controller.tick(.1,health,apply);assert.equal(controller.save()[0][1],1);
 const copy=new ArchitectureMechanisms(k.manifest.mechanisms,meshes);copy.restore(state,apply,health);assert.deepEqual(copy.save(),state);
 assert.throws(()=>copy.restore([['door',NaN,1,false]],apply,health));
});
test('drawn diagonal wall, doorway, windows, floors and explicit support connections',async()=>{
 const diagonal=wallPlacement([0,0],[3,4],0);assert.equal(diagonal.options.length,5);assert.ok(diagonal.rotation>300);
 const entries=roomPlacements([-3,-3],[3,3],0,'modern','brick');assert.equal(entries.length,6);const k=await buildArchitectureKit(selection('house'),{composition:entries,legacy:false});
 assert.ok(k.rows.some(r=>r.id.endsWith('glass')));assert.ok(k.rows.some(r=>r.id.endsWith('lintel')));assert.ok(k.rows.find(r=>r.id==='p5_panel').supports.length>0);
 const connected=compositionRows([entries[0],{...diagonal,supports:[0]}]);assert.deepEqual(connected.find(r=>r.id==='p1_wall').supports,['p0_panel']);
 assert.throws(()=>compositionRows([entries[0],{...diagonal,supports:[1]}]));
});
test('every standard building has purpose-specific destructible furnishing modules',async()=>{
 for(const type of ['house','mansion','apartment','tower','castle','shop','mall','hospital','school','factory','warehouse','hotel','temple','outpost','bunker','station','village_hall','city_block']){
  const k=await buildArchitectureKit(selection(type),{legacy:false,lods:false});assert.ok(k.rows.some(r=>/_(bed|desk|table|counter|altar|machine|rack|bench|shelf|cabinet|sofa)_/.test(r.id)),type);assert.ok(k.rows.length<=96);
 }
});
