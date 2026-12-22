import test from 'node:test';
import assert from 'node:assert/strict';
import {buildRegionalKit} from '../../src/kinds/structure/production/architecture/regions.js';
import {buildArchitectureKit} from '../../src/kinds/structure/production/architecture/kit.js';
import {selection,BUILDINGS} from '../../src/kinds/structure/production/architecture/catalog.js';
import {runStressJob} from '../../src/kinds/structure/advanced/stress-worker.js';
import {DeformationRuntime} from '../../src/kinds/structure/advanced/deformation-runtime.js';
import {DEFORMATION_MATERIALS,yieldPoint,advanceDeformation,blankDeformation,capacityFactor} from '../../src/kinds/structure/advanced/deformation-model.js';
const runtime=kit=>new DeformationRuntime(kit.manifest,kit.profile,{sharedStress:{}});
// The worker's own job, run here so ten minutes of play take a moment.
function play(rt,seconds,{resting=rt.resting}={}){
 const health=new Map(rt.health);let deformations=new Map(rt.deformations);
 for(let t=0;t<seconds;t+=.45){
  const r=runStressJob({...rt.snapshot(.45,96,health),deformations,resting});deformations=r.deformations;
  for(const {id,amount} of r.operations)health.set(id,Math.max(0,health.get(id)-amount));
 }
 return {health,deformations};
}
const bent=d=>d.plastic+d.buckle+d.crush+d.tear;
test('untouched stock buildings stand for ten minutes without bending',async()=>{
 for(const type of Object.keys(BUILDINGS)){
  const kit=await buildRegionalKit(selection(type),{legacy:false});
  for(const {id,kit:section} of kit.sections){
   const rt=runtime(section),{health,deformations}=play(rt,600);
   for(const [piece,d] of deformations)assert.ok(bent(d)===0&&health.get(piece)===rt.maximum.get(piece),`${type} ${id}/${piece} bent ${bent(d)}`);
  }
 }
});
test('the old fixed yield point really did bring the stock house down',async()=>{
 const kit=await buildRegionalKit(selection('house'),{legacy:false});
 const lost=kit.sections.reduce((n,{kit:k})=>{const rt=runtime(k);return n+[...play(rt,600,{resting:new Map()}).health.values()].filter(h=>h<=0).length},0);
 assert.ok(lost>0);
});
test('real damage still brings a stock house down, and extra load still bends its steel',async()=>{
 const {sections}=await buildRegionalKit(selection('house'),{legacy:false}),rt=runtime(sections[0].kit);
 const used=new Set([...rt.graph.nodes.values()].flatMap(n=>n.supports.map(e=>e.id)));
 const props=[...rt.maximum.keys()].filter(id=>id.startsWith('f0_')&&used.has(id)&&!rt.graph.nodes.get(id).foundation).filter((_,i)=>i%2);
 for(const id of props)rt.health.set(id,0);
 const lost=[...play(rt,60).health.values()].filter(h=>h<=0).length-props.length;
 assert.ok(lost>20,`${props.length} supports removed, ${lost} more pieces fell`);
 const loaded=runtime(sections[0].kit),column=[...loaded.kinds].find(([id,k])=>/column/.test(id)&&k==='steel')[0];
 loaded.setLiveForces(column,loaded.graph.nodes.get(column).capacity*.3,0,0);
 const d=play(loaded,30).deformations.get(column);assert.ok(d.buckle+d.plastic>.05,'loaded column bends');
});
test('yield point keeps the material limit for light members and stays below failure for loaded ones',async()=>{
 for(const [kind,m] of Object.entries(DEFORMATION_MATERIALS)){
  assert.equal(yieldPoint(kind),m.yield);assert.equal(yieldPoint(kind,.2),m.yield);
  for(const rest of [.6,.76,.95])assert.ok(yieldPoint(kind,rest)>rest&&yieldPoint(kind,rest)<1);
 }
 let s=blankDeformation();const load={ratio:.95,axial_ratio:.95};
 for(let i=0;i<600;i++)s=advanceDeformation(s,'steel',load,0,.18,.61);
 assert.ok(s.buckle>.1&&capacityFactor(s)<1);
});
test('a beam kit saves and restores with the same resting loads',async()=>{
 const kit=await buildArchitectureKit(selection('ibeam'),{legacy:false}),a=runtime(kit),b=runtime(kit);
 b.restore(JSON.parse(JSON.stringify(a.save())));assert.deepEqual([...b.resting],[...a.resting]);assert.ok(!('resting' in a.save()));
});
test('older saves lose the bending caused by resting load, but keep hits and heat',async()=>{
 const kit=await buildArchitectureKit(selection('ibeam'),{legacy:false}),a=runtime(kit),ids=[...a.maximum.keys()];assert.ok(ids.length>2);
 for(const id of ids)a.deformations.set(id,{...blankDeformation(),plastic:.4,buckle:.3});
 a.health.set(ids[0],a.maximum.get(ids[0])*.9);
 const now=JSON.parse(JSON.stringify(a.save())),old={...now,thermal:[[ids[1],{heat:0,fuel:0,wear:.2,burning:false}]]};delete old.restingYield;
 const fresh=runtime(kit);fresh.restore(now);assert.deepEqual([...fresh.deformations],[...a.deformations]);
 const migrated=runtime(kit);migrated.restore(old);
 assert.deepEqual(ids.map(id=>bent(migrated.deformations.get(id))>0),ids.map((_,i)=>i<2));
});
