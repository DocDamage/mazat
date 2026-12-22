import test from 'node:test';
import assert from 'node:assert/strict';
import {BUILDINGS,selection,tallSelections} from '../../src/kinds/structure/production/architecture/catalog.js';
import {outlinePlan} from '../../src/kinds/structure/production/architecture/outline-building.js';
import {splitPlacements,trianglesOf} from '../../src/kinds/structure/production/architecture/regions.js';
const models=Object.keys(BUILDINGS);
const key=rows=>JSON.stringify(rows.map(({shape,size,center,rotation,taper,points})=>
 JSON.stringify([shape,size,center,rotation,taper,points],(_,v)=>typeof v==='number'?Math.round(v*1000):v)).sort());
const placed=(type,options)=>splitPlacements([{...selection(type),options,position:[0,0,0],rotation:0}]);
test('architecture identity survives identical width, depth, storey count and roof',()=>{
 const stock=new Set(),comparable=new Set();
 assert.equal(models.length,18);
 for(const type of models){
  const plan=placed(type,{}),part=plan.find(s=>s.id==='p0_identity');
  assert.ok(part&&part.rows.length>=6&&part.links.length,type);
  const host=new Set(plan[0].rows.map(r=>r.id));
  for(const l of part.links)assert.ok(host.has(l.source)&&l.region==='main',l.source);
  stock.add(key(part.rows));
  if(type==='city_block'){
   for(let i=0;i<4;i++)assert.ok(part.rows.some(r=>r.id==='arch_corner'+i));
   continue;
  }
  const equal=placed(type,{width:12,depth:10,floors:2,roof:'flat'}).find(s=>s.id==='p0_identity');
  // Compare only projections from the host. Ignore materials, identifiers and internal furnishings.
  comparable.add(key(equal.rows));
  if(['gable','hip'].includes(BUILDINGS[type][3]))assert.equal(part.rows.filter(r=>r.id.startsWith('arch_gable_end')).length,2);
 }
 assert.equal(stock.size,18);assert.equal(comparable.size,17);
});
test('20-storey and roofless buildings preserve regional bounds, roots and unique exterior geometry',()=>{
 const seen=new Set();
 for(const type of models.filter(t=>t!=='city_block')){
  const plan=placed(type,{floors:20,roof:'none'}),prior=new Map(),outside=[];
  assert.ok(plan.length<=24);
  for(const {id,rows,links} of plan){
   assert.ok(rows.length<=96&&trianglesOf(rows)<=20000);
   assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
   assert.ok(!rows.some(r=>r.id.startsWith('arch_gable_end')));
   for(const l of links)assert.ok(prior.get(l.region)?.has(l.source),type+' '+l.source);
   prior.set(id,new Set(rows.map(r=>r.id)));
   outside.push(...rows.filter(r=>r.id.includes('arch_')));
  }
  assert.ok(outside.length>0);seen.add(key(outside));
 }
 assert.equal(seen.size,17);
 assert.equal([...tallSelections()].length,4);
});
test('five mapped uses yield five structural designs on the same ring',()=>{
 const geometry=new Set();
 for(const mappedUse of ['house','shop','shed','church','other']){
  const rows=outlinePlan(selection('outline_building'),{outline:[[-5,-4],[5,-4],[5,4],[-5,4]],roof:'gable',floors:1,front:2,mappedUse});
  assert.ok(rows.some(r=>r.motion?.kind==='hinge'));
  assert.ok(rows.some(r=>r.id.startsWith('town_')));
  geometry.add(key(rows));
 }
 assert.equal(geometry.size,5);
});
