import test from 'node:test';
import assert from 'node:assert/strict';
import {selection,selections,BUILDINGS,SIZES} from '../../src/kinds/structure/production/architecture/catalog.js';
import {buildingPlan} from '../../src/kinds/structure/production/architecture/building.js';
import {buildArchitectureKit} from '../../src/kinds/structure/production/architecture/kit.js';
import {validateSupport,initialHealth,collapse} from '../../src/kinds/structure/advanced/support-graph.js';

const fixtures=rows=>rows.filter(r=>r.id.includes('_bay'));
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`);
const top=r=>r.center[1]+r.size[1]/2;
const low=r=>r.center[1]-r.size[1]/2;
function checkFurniture(rows){
 const items=fixtures(rows),all=new Set(rows.map(r=>r.id));
 for(const a of items){
  assert.ok(a.supports.length>0&&a.supports.every(id=>all.has(id)),a.id+' needs support');
  for(const b of items){
   if(a===b)continue;
   const overlap=a.center.every((v,k)=>Math.abs(v-b.center[k])<(a.size[k]+b.size[k])*.5-1e-6);
   assert.equal(overlap,false,a.id+' overlaps '+b.id);
  }
 }
}

test('all 162 authored building variants have supported, separated and accessible furniture bays',()=>{
 const buildings=[...selections()].filter(s=>s.category==='buildings');assert.equal(buildings.length,162);
 for(const s of buildings){
  const rows=buildingPlan(s);assert.ok(rows.length<=96,s.id);
  const items=fixtures(rows);assert.ok(items.length>=21,s.id);assert.ok(new Set(items.map(r=>r.material)).size>=3,s.id);
  checkFurniture(rows);
  if(s.type==='city_block')continue;
  const [width,,floors]=BUILDINGS[s.type];
  for(let i=0;i<floors;i++){
   const subset=items.filter(r=>r.id.startsWith('f'+i+'_'));
   assert.ok(new Set(subset.map(r=>r.id.split('_')[1])).size>=2,s.id+' storey '+i);
   close(Math.min(...subset.map(low)),.3+2.8*i);
   for(const a of subset){
    assert.ok(Math.abs(a.center[0])-a.size[0]*.5>=.8,'central aisle at '+a.id);
    if(floors>1)assert.ok(a.center[0]-a.size[0]*.5>=-width/2+1.9,'stairwell at '+a.id);
   }
  }
 }
});

test('stacked flights clear partitions and meet lower and upper landings on the 2.8 m pitch',()=>{
 for(const floors of [2,3,4])for(const width of [6,11,18])for(const depth of [6,18]){
  const rows=buildingPlan(selection('mansion'),{width,depth,floors});
  assert.ok(rows.length<=96);checkFurniture(rows);
  for(let i=0;i<floors-1;i++){
   const tag='f'+i+'_',steps=rows.filter(r=>r.id.startsWith(tag+'step'));
   const end=rows.find(r=>r.id===tag+'landing'),start=rows.find(r=>r.id===tag+'start'),deck=rows.find(r=>r.id===tag+'deck');
   const zMin=r=>r.center[2]-r.size[2]/2,zMax=r=>r.center[2]+r.size[2]/2;
   assert.ok(steps.length>=12);close(low(steps[0]),.3+i*2.8);close(top(steps.at(-1)),top(end));
   close(top(deck),top(end));close(top(start),top(end));close(zMax(start),zMin(steps[0]));close(zMax(steps.at(-1)),zMin(end));
   for(let k=1;k<steps.length;k++){
    close(top(steps[k-1]),low(steps[k]));close(zMax(steps[k-1]),zMin(steps[k]));
   }
  }
 }
});

test('removing a desk pedestal drops the terminal while adjacent furniture survives',async()=>{
 const k=await buildArchitectureKit(selection('school'),{legacy:false});
 const graph=validateSupport(k.manifest,k.profile),hp=initialHealth(graph,.5);
 assert.equal(collapse(graph,new Map(hp),.5).broken.length,0);
 const tag='f0_bay0_desk_';hp.set(tag+'pedestal',0);
 const failed=new Set(collapse(graph,hp,.5).broken.map(f=>f.id));
 for(const part of ['top','stand','terminal'])assert.ok(failed.has(tag+part));
 assert.ok(hp.get('f0_bay1_desk_pedestal')>0);
});

test('city block scaled entrances face the common street and every lot has furniture',()=>{
 for(const [size,scale] of Object.entries(SIZES)){
  const rows=buildingPlan(selection('city_block','modern',size));
  for(let i=0;i<4;i++){
   const tag='lot'+i+'_',lot=rows.filter(r=>r.id.startsWith(tag));
   const base=lot.find(r=>r.id===tag+'foundation'),door=lot.find(r=>r.id===tag+'f0_frontlintel');
   close(Math.abs(door.center[2]),1.1*scale);
   assert.ok(Math.abs(door.center[2])<Math.abs(base.center[2]));
   assert.ok(fixtures(lot).length>=7);
  }
 }
});
