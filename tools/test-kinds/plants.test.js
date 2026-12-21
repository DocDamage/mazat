import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {selection,selections} from '../../src/kinds/structure/production/architecture/catalog.js';
import {buildArchitectureKit,compositionRows} from '../../src/kinds/structure/production/architecture/kit.js';
import {splitPlacements} from '../../src/kinds/structure/production/architecture/regions.js';
import {plantPlan,PLANTS,PLANT_SEASONS} from '../../src/kinds/structure/production/architecture/plants.js';
import {blobGeometry} from '../../src/kinds/structure/production/architecture/mesh.js';
import {loadAuthoredRoom} from '../../src/kinds/structure/production/authored-room.js';
import {closed,facesFrom,volume} from '../../src/kinds/structure/advanced/live-cut.js';
import {fractureGeometry} from '../../src/kinds/structure/advanced/live-fracture.js';

const plant=(type,size='standard')=>selection(type,'modern',size,null);

test('plants are their own category and stay out of the stock library',()=>{
 assert.equal(plant('maple').category,'plants');
 assert.ok(![...selections()].some(s=>s.category==='plants'));
});

test('crown and cone shapes are sealed solids that live fracture can cut',()=>{
 for(const g of [blobGeometry(3,2.4,3,0),blobGeometry(.2,.15,.2,0),new T.CylinderGeometry(0,1.8,2.5,10,1,false)]){
  const f=facesFrom(g);assert.ok(closed(f)&&volume(f)>1e-4);
  g.computeBoundingBox();const hit=g.boundingBox.getCenter(new T.Vector3());
  const r=fractureGeometry(g,{hit,normal:new T.Vector3(1,0,0),kind:'wood',count:4,budget:1500,seed:3});
  assert.ok(r?.fragments.length>1);
 }
});

test('every plant in every season builds a sealed, grounded kit',async()=>{
 for(const type of Object.keys(PLANTS))for(const season of PLANT_SEASONS){
  const k=await buildArchitectureKit({...plant(type),building:{seed:7,season,length:6}},{legacy:false});
  assert.ok(k.rows.length>=2&&k.rows.length<=96,type+' '+season);
  assert.ok(k.rows.some(r=>!r.supports.length),type+' stands on the ground');
  assert.ok(k.rows.every(r=>r.colors),type+' paints every piece');
  const {room}=await loadAuthoredRoom(k.manifest,k.profile,k.files.get('current.glb'));
  assert.equal(room.triangleCount,k.triangles[0]);
  const ground=Math.min(...k.rows.map(r=>r.center[1]-r.size[1]/2));
  assert.ok(ground>-.3&&ground<.3,type+' sits at ground level');
 }
});

test('seeds repeat exactly and vary the plant',()=>{
 assert.deepEqual(plantPlan(plant('oak'),{seed:4}),plantPlan(plant('oak'),{seed:4}));
 const crowns=new Set(Array.from({length:10},(_,i)=>JSON.stringify(plantPlan(plant('oak'),{seed:i}).find(r=>r.id==='crown').size)));
 assert.ok(crowns.size>5);
 const autumn=new Set(Array.from({length:10},(_,i)=>plantPlan(plant('maple'),{seed:i,season:'autumn'}).find(r=>r.id==='crown').colors.mat_ext));
 assert.ok([...autumn].every(c=>!['#4f7d3a','#5a8a3f','#466f33'].includes(c)),'autumn maples change colour');
});

test('size scales the plant and rows follow their length',()=>{
 const top=s=>Math.max(...plantPlan(plant('spruce',s),{seed:2}).map(r=>r.center[1]+r.size[1]/2));
 assert.ok(top('large')>top('standard')&&top('standard')>top('compact'));
 for(const type of ['hedge','flower_bed','vine_row']){
  const rows=plantPlan(plant(type),{length:9});
  const span=Math.max(...rows.map(r=>r.center[0]+r.size[0]/2))-Math.min(...rows.map(r=>r.center[0]-r.size[0]/2));
  assert.ok(Math.abs(span-9)<.4,type+' spans its length');
  assert.throws(()=>plantPlan(plant(type),{length:20}));
 }
 assert.throws(()=>plantPlan(plant('maple'),{season:'winter'}));
 assert.throws(()=>plantPlan(plant('maple'),{seed:-1}));
});

test('palm fronds reach out from the crown and lie close to flat',()=>{
 for(const type of ['palm','date_palm']){
  const rows=plantPlan(plant(type),{seed:9}),crown=new T.Vector3(...rows.find(r=>r.id==='crown').center);
  for(const r of rows.filter(r=>/^(frond|tip)\d+$/.test(r.id))){
   const q=new T.Quaternion(...r.rotation),c=new T.Vector3(...r.center);
   const outer=new T.Vector3(0,r.size[1]/2,0).applyQuaternion(q).add(c),inner=new T.Vector3(0,-r.size[1]/2,0).applyQuaternion(q).add(c);
   const flat=p=>Math.hypot(p.x-crown.x,p.z-crown.z);
   assert.ok(flat(outer)>flat(inner),type+' '+r.id+' points outward');
   const normal=new T.Vector3(0,0,1).applyQuaternion(q);
   assert.ok(Math.abs(normal.y)>.3,type+' '+r.id+' lies close to flat');
  }
 }
});

test('a planted street splits into live sections at any angle',()=>{
 const trees=Array.from({length:24},(_,i)=>({...plant(['maple','oak','spruce','palm'][i%4]),position:[-30+i*2.5,0,i%2?6:-6],rotation:(i*37)%360,options:{seed:i,season:'summer'}}));
 const rows=compositionRows(trees,{regional:true});
 assert.ok(rows.length>150);
 const sections=splitPlacements(trees);
 assert.ok(sections.length>1&&sections.every(s=>s.rows.length<=96));
});
