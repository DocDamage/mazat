import {test} from 'node:test';
import assert from 'node:assert/strict';
import {roomPlacements} from '../../src/kinds/structure/production/architecture/custom-plan.js';
import {stackToStoreys,validatePlan,duplicateFloor,floorLevels,placementLimit} from '../../src/kinds/structure/production/architecture/floor-editing.js';
import {compositionRows} from '../../src/kinds/structure/production/architecture/kit.js';
const room=(rise=2.8,y=0)=>roomPlacements([-3,-3],[3,3],y,'modern','brick',true,rise);

test('V58 duplicate to 10, 12 and 20 storeys preserves deck and roof supports at 2.8 m',()=>{
 const source=room();
 source[1].supports=[0];source[5].supports=[1,3];
 const before=structuredClone(source);
 for(const n of [10,12,20]){
  const {entries,elevation}=stackToStoreys(source,n);
  assert.deepEqual(source,before);
  assert.equal(entries.length,5*n+1);
  assert.equal(elevation,28*(n-1)/10);
  assert.deepEqual(floorLevels(entries),Array.from({length:n},(_,i)=>i*28/10));
  assert.deepEqual(entries.filter(e=>e.type==='roof_panel').map(e=>e.position[1]),[28*n/10]);
  assert.deepEqual(entries.at(-1).supports,[(n-1)*5+1,(n-1)*5+3]);
  for(let j=0;j<n;j++)assert.deepEqual(entries[j*5+1].supports,[j*5]);
  const rows=compositionRows(JSON.parse(JSON.stringify(entries)),{regional:true});
  assert.ok(rows.length>96);
  for(const row of rows.filter(r=>r.id.endsWith('_panel')&&r.center[1]>1)){
    assert.ok(row.supports.length>0);
    assert.ok(row.supports.every(id=>rows.find(s=>s.id===id).center[1]<row.center[1]));
  }
 }
});

test('V58 prevents occupied levels, duplicate roofs, invalid supports and unsafe heights atomically',()=>{
 const full=stackToStoreys(room(),20),snapshot=structuredClone(full);
 assert.throws(()=>duplicateFloor(full.entries,full.elevation),/20 storeys/);
 assert.throws(()=>duplicateFloor(full.entries,0),/occupied/);
 assert.throws(()=>stackToStoreys(room(),21),/up to 20/);
 assert.throws(()=>stackToStoreys(room(2.8,10),20),/64 m/);
 assert.deepEqual(full,snapshot);
 const first=room();
 first.push({...first.at(-1),position:[0,5.6,0]});
 assert.throws(()=>duplicateFloor(first,0),/roof elevation is occupied/);
 first[1].supports=[3];
 assert.throws(()=>validatePlan(first),/earlier placements/);
});

test('V58 caps new drawings at 120 placements and preserves 24-placement legacy files',()=>{
 const modern=room(),legacy=room(3);
 assert.equal(placementLimit(modern),120);
 assert.equal(placementLimit(legacy),24);
 delete legacy[0].options.rise;
 assert.equal(placementLimit(legacy),24);
 assert.throws(()=>stackToStoreys(legacy,5),/24-placement limit/);
 const dense=Array.from({length:120},(_,i)=>({...modern[1],position:[i%12-6,0,Math.floor(i/12)]}));
 assert.equal(validatePlan(dense).length,120);
 assert.throws(()=>validatePlan(dense.concat([modern[1]])),/120-placement limit/);
});

test('V58 stacked 20-room regional export retains each original inter-region support exactly once',async()=>{
 const {buildRegionalKit,mergedGLB}=await import('../../src/kinds/structure/production/architecture/regions.js');
 const composition=stackToStoreys(room(),20).entries;
 const original=compositionRows(composition,{regional:true});
 const k=await buildRegionalKit({type:'house',style:'modern'},{composition,legacy:false});
 assert.ok(k.sections.length>1&&k.sections.length<=24);
 assert.ok(k.sections.every(s=>s.kit.rows.length<=96));
 assert.ok(k.regionIndex.regions.some(r=>r.links.length));
 assert.equal(k.allRows.length,original.length);
 const all=new Map(k.allRows.map(r=>[r.id,[...r.supports]]));
 for(const region of k.regionIndex.regions)for(const link of region.links)
  all.get(link.id).push(link.source);
 for(const r of original)assert.deepEqual(all.get(r.id).sort(),[...r.supports].sort());
 assert.ok(k.files.has('regions.json'));
 assert.ok(mergedGLB(k).length>1000);
});
