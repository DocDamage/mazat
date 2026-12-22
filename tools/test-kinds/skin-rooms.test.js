import test from 'node:test';
import assert from 'node:assert/strict';
import {selection} from '../../src/kinds/structure/production/architecture/catalog.js';
import {buildArchitectureKit} from '../../src/kinds/structure/production/architecture/kit.js';
import {analyze} from '../../src/kinds/structure/production/architecture/skin/analyze.js';
import {generate,proposal,preserving} from '../../src/kinds/structure/production/architecture/skin/generator.js';
import {openingOverlay} from '../../src/kinds/structure/production/architecture/skin/openings.js';
import {roomPlan,roomsAfterLoss} from '../../src/kinds/structure/production/architecture/skin/rooms.js';
import {profileIds} from '../../src/kinds/structure/production/architecture/skin/profiles.js';
import {NavigationGrid} from '../../src/kinds/structure/production/navigation.js';
import {motionPose} from '../../src/kinds/structure/production/architecture/mechanisms.js';
import {corpus,house,scene,DOOR} from '../kinds/skin-corpus.mjs';
import {packGlb} from '../../src/kinds/structure/static-container.js';
const stock=await buildArchitectureKit(selection('house','modern'),{legacy:false}),scan=await analyze(stock.files.get('current.glb'));
const review=(region='colonial',extra={})=>({...proposal(scan,'house_93',region),owner:'MAZAT',license:'CC0-1.0',approved:true,replaceOpenings:true,...extra});
const read=kit=>JSON.parse(new TextDecoder().decode(kit.files.get('skin-rooms.json')));
// Edge 1 is the east wall, measured from the rear. These split off a study and,
// upstairs, a bedroom, leaving the stair on the west side open.
const PARTITIONS=[{id:'study',edge:1,floor:0,offset:3.1,door:{from:3,to:4}},{id:'bedroom',edge:1,floor:1,offset:3.1,door:{from:3,to:4}}];
test('grid regions separate, honour skipped cells and leave routing usable',()=>{
 const g=new NavigationGrid(5,3);for(let z=0;z<3;z++)g.set(2,z,z!==1);
 assert.equal(g.regions().length,1);
 assert.deepEqual(g.regions(k=>k===7).map(r=>r.length),[6,6]);
 assert.equal(g.route([0,0],[4,0]).length,7);
});
test('every profile gives every storey a room with a walkable way out',async()=>{
 for(const id of profileIds){
  const {kit}=await generate(scan,review(id)),plan=read(kit);
  assert.deepEqual(plan.problems,[],id);assert.deepEqual([...new Set(plan.rooms.map(r=>r.floor))],[0,1],id);
  assert(plan.rooms.every(r=>r.reachable&&r.route.length>4&&r.route[0][1]===0),id);
  assert(plan.portals.every(p=>p.pieces.every(Boolean))&&plan.stairs.every(s=>s.piece),id);
 }
});
test('interior walls make rooms joined by doorways',async()=>{
 const {kit,audit}=await generate(scan,review('colonial',{partitions:PARTITIONS})),plan=read(kit);
 assert.equal(plan.rooms.filter(r=>r.floor===0).length,2);assert.equal(plan.rooms.filter(r=>r.floor===1).length,2);
 for(const id of ['way_study','way_bedroom']){
  const way=plan.portals.find(p=>p.id===id);assert.equal(way.kind,'doorway');assert.equal(way.connects.length,2);
 }
 assert(plan.rooms.some(r=>r.floor===1&&r.through.includes('way_bedroom')));
 assert.equal(audit.rooms.length,4);assert(kit.rows.length<=96);
});
test('bad interior walls are refused with the reason',async()=>{
 const bad=(change,why)=>assert.rejects(generate(scan,review('colonial',{partitions:[{...PARTITIONS[0],...change}]})),why);
 await bad({door:{from:3,to:3.5}},/doorway width/);await bad({offset:9},/outside the building/);
 await bad({edge:7},/unknown outline edge/);await bad({floor:2},/unknown floor/);await bad({door:{from:.1,to:1.1}},/wall at each side/);
 await bad({edge:0,offset:3.5,door:{from:4,to:5}},/cuts through the stair/);
 await assert.rejects(generate(scan,review('colonial',{partitions:[]})),/List 1/);
 await bad({offset:2.2},/meets a window/);
 // A wall across the stair foot leaves the stair or the room behind it unusable.
 await bad({edge:0,offset:1.1,door:{from:6,to:7}},/Unusable interior|stair/);
});
test('rooms lose their way out when what holds it up is lost',async()=>{
 const r=review('colonial',{partitions:PARTITIONS}),{kit,entry}=await generate(scan,r);
 const id=s=>kit.rows.find(x=>x.id.endsWith('_'+s)).id,open=p=>p.rooms.filter(q=>q.reachable).map(q=>q.floor);
 assert.deepEqual(open(roomsAfterLoss(kit,entry.options,[]).plan),[0,0,1,1]);
 const flight=roomsAfterLoss(kit,entry.options,[id('flight0')]).plan;
 assert.deepEqual(open(flight),[0,0]);assert(flight.problems.some(p=>/room_1_.* no way out/.test(p)));
 // Losing every wall under the upper floor takes the floor and stair with it.
 const walls=kit.rows.filter(x=>/_f0_w\d+_/.test(x.id)).map(x=>x.id),fall=roomsAfterLoss(kit,entry.options,walls);
 assert(fall.collapsed.includes(id('deck1_0')));assert(!open(fall.plan).includes(1));
 const ramp=roomsAfterLoss(kit,entry.options,[id('entrance_ramp')]).plan;
 assert.deepEqual(open(ramp),[]);
 assert.throws(()=>roomsAfterLoss(kit,entry.options,['nothing']),/Unknown piece/);
 // Something placed on the stair is reported as the cause.
 const at=kit.rows.find(x=>x.id===id('flight0'));
 const crate={id:'p0_crate',center:[at.center[0],2.2,at.center[2]],size:[1.4,.8,.8],rotation:[0,0,0,1]};
 assert(roomPlan([...kit.rows,crate],entry.options).problems.some(p=>/flight0 is blocked by crate/.test(p)));
});
test('separate buildings are counted and need an explicit choice',async()=>{
 const pack=boxes=>{const {doc,chunks,size}=scene([boxes]);return packGlb(doc,chunks,size)};
 for(const c of corpus().filter(c=>c.bytes))assert.equal((await analyze(c.bytes)).buildings.length,c.id==='annex'?2:1,c.id);
 // A shed small enough to pass as a dominant-base exclusion is still reported.
 const cuts={front:[DOOR]},main=house({w:14,d:14,cuts}),shed=house({w:4,d:4,x:12});
 const {doc,chunks,size}=scene([main,shed]),two=await analyze(packGlb(doc,chunks,size));
 assert(two.suggestion.outline);assert.equal(two.buildings.length,2);
 const r={...proposal(two,'main','colonial'),owner:'MAZAT',license:'CC0-1.0',approved:true,replaceOpenings:true};
 await assert.rejects(generate(two,r),/2 separate buildings/);
 assert((await generate(two,{...r,isolated:true})).kit);
 // Low paving between two houses does not join them.
 assert.equal((await analyze(pack([...house({}),...house({x:14}),{material:0,quads:[[[4,.1,-1],[10,.1,-1],[10,.1,1],[4,.1,1]]]}]))).buildings.length,2);
});
test('kept openings and interior walls work together',async()=>{
 const base={...preserving(scan,proposal(scan,'house_93','craftsman')),owner:'MAZAT',license:'CC0-1.0',partitions:[{...PARTITIONS[0],offset:2.8},{...PARTITIONS[1],offset:2.2}]};
 base.openings=base.openings.map(o=>o.top>2.4?{...o,top:2.4}:o);
 const {kit}=await generate(scan,{...base,approved:true,preserveOpenings:true,openingOverlay:(await openingOverlay(scan,base)).revision}),plan=read(kit);
 assert.equal(plan.portals.filter(p=>p.kind==='door').length,2);assert.equal(plan.rooms.length,4);
 // Routes pass beside the open leaves, not through where they stand.
 for(const row of kit.rows.filter(x=>x.motion)){
  const at=motionPose(row.motion,row.center,row.rotation,1).position;
  for(const room of plan.rooms)for(const [i,b] of room.route.entries()){
   if(!i||b[1]>1||room.route[i-1][1]>1)continue;
   const a=room.route[i-1];
   for(let k=0;k<=20;k++){const x=a[0]+(b[0]-a[0])*k/20,z=a[2]+(b[2]-a[2])*k/20;assert(Math.hypot(Math.max(0,Math.abs(x-at.x)-.035),Math.max(0,Math.abs(z-at.z)-row.size[0]/2))>.27,row.id+' '+room.id)}
  }
 }
});
