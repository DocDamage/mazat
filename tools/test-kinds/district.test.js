import test from 'node:test';
import assert from 'node:assert/strict';
import {validateBytes} from 'gltf-validator';
import {selection} from '../../src/kinds/structure/production/architecture/catalog.js';
import {buildRegionalKit} from '../../src/kinds/structure/production/architecture/regions.js';
import {loadTown,townModel,townTile} from '../../src/kinds/structure/production/architecture/town.js';
import {regionalLoader} from '../../src/kinds/structure/production/architecture/region-runtime.js';
import {coatDistrict,pigment,recipes} from '../../src/kinds/structure/production/architecture/skin/finish/district.js';
import {reviewGLB} from '../../src/kinds/structure/production/architecture/skin/finish/review.js';
test('district assigns metre-scale pigments without rewriting support, collision or state',async()=>{
 for(const name of recipes)assert.equal(pigment(name).data.length,256*256*4);
 assert.throws(()=>pigment('unknown'));
 const street=await buildRegionalKit(selection('main_street'),{legacy:false});
 const before=[...street.files].map(([p,b])=>[p,b.slice()]);
 coatDistrict(street);
 for(const [p,b] of before)assert.deepEqual(street.files.get(p),b);
 assert.equal(street.district.pieces.s0_walkL,'pavers');
 assert.equal(street.district.pieces.s0_curbL,'granite');
 assert.equal(street.district.pieces.s0_road,'asphalt');
 const {room}=await regionalLoader(street)();
 try{
  const road=room.group.getObjectByName('s0_road');
  assert.equal(road.geometry,road.userData.wallCanonicalGeometry);
  assert.ok(road.material[0].map.isDataTexture);
 }finally{room.dispose()}
 const {issues}=await validateBytes(await reviewGLB(street));
 assert.equal(issues.numErrors+issues.numWarnings,0);
});
import {outlinePlan} from '../../src/kinds/structure/production/architecture/outline-building.js';
import {roadPlan,validatePath} from '../../src/kinds/structure/production/architecture/roads.js';
const area=p=>Math.abs(p.reduce((a,[x,z],i)=>a+x*p[(i+1)%p.length][1]-z*p[(i+1)%p.length][0],0)/2);
test('town bends keep endpoints, grade, movement cap and rejection diagnostics',async()=>{
 const id='niagara_on_the_lake',model=townModel(id,await loadTown(id),1);
 const tally={bend:0,parcel:0,route:0},prior={rejected:0,'invalid-path':0},repaired=[];
 for(const pair of [[10,1],[14,10],[3,11],[16,12],[18,12],[24,15],[29,18]]){
  const diagnostics=[],before=[];
  const t=townTile(model,...pair,{diagnostics});
  townTile(model,...pair,{diagnostics:before,repairBends:false});
  for(const d of before)prior[d.action]++;
  assert.deepEqual(t.stats.dropped,{});
  for(const d of diagnostics){
   tally[d.action]++;
   if(d.action!=='bend'){
    assert.ok(['parcel','route'].includes(d.action));
    const e=t.entries.find(v=>(v.options?.repair??v.options?.parcel)===d.repair);
    assert.ok(e,d.repair);repaired.push(d.repair);
    if(d.action==='parcel'){
     assert.deepEqual(e.options.outline,d.options.outline);
     const rows=outlinePlan(e,e.options);
     const base=rows.filter(r=>r.id.startsWith('parcel_base'));
     assert.ok(Math.abs(base.reduce((n,r)=>n+area(r.points),0)-area(d.options.outline))<1e-6);
     assert.equal(rows.find(r=>r.id==='parcel_leaf').motion.kind,'hinge');
     assert.equal(rows.some(r=>r.id==='loft_ramp'),d.repair!=='courtyard_house');
     assert.ok(rows.length<=96);
    }else{
     validatePath(d.fitted);assert.deepEqual(e.options.path,d.fitted);
     const rows=roadPlan(e,e.options);
     assert.ok(rows.length>0&&rows.length<=96);
     if(d.repair==='court')assert.deepEqual(d.fitted[0],d.fitted.at(-1));
     else for(const k of [0,-1]){
      const end=d.path.at(d.repair==='queen'?-1-k:k);
      assert.ok(end.every((v,i)=>Math.abs(v-d.fitted.at(k)[i])<1e-5));
     }
    }
    continue;
   }
   assert.deepEqual(d.path.at(-1),d.fitted.at(-1));assert.deepEqual(d.path[0],d.fitted[0]);
   assert.ok(before.some(o=>o.type===d.type&&JSON.stringify(o.path??o.options?.path)===JSON.stringify(d.path)));
   assert.ok(t.entries.some(e=>JSON.stringify(e.options?.path)===JSON.stringify(d.fitted)));
   for(const [i,p] of d.path.entries()){
    const q=d.fitted[i];assert.equal(p[2],q[2]);assert.ok(Math.hypot(p[0]-q[0],p[1]-q[1])<=1.25);
   }
  }
 }
 assert.deepEqual(prior,{rejected:4,'invalid-path':6});
 assert.deepEqual(tally,{bend:4,parcel:3,route:3});
 assert.deepEqual(repaired.sort(),['court','courtyard_house','landing','queen','retail_strip','retail_wing']);
});
