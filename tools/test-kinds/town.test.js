import test from 'node:test';
import assert from 'node:assert/strict';
import {selection} from '../../src/kinds/structure/production/architecture/catalog.js';
import {TOWN_PLACES,TOWN_TILE} from '../../src/kinds/structure/production/architecture/town-places.js';
import {loadTown,townModel,townTile,townSummary} from '../../src/kinds/structure/production/architecture/town.js';
import {landscapePlan} from '../../src/kinds/structure/production/architecture/landscape.js';
import {crossingReach} from '../../src/kinds/structure/production/architecture/roads.js';
import {prismGeometry} from '../../src/kinds/structure/production/architecture/mesh.js';
import {buildRegionalKit} from '../../src/kinds/structure/production/architecture/regions.js';
import {validatePlan} from '../../src/kinds/structure/production/architecture/floor-editing.js';
import {closed,facesFrom,volume} from '../../src/kinds/structure/advanced/live-cut.js';

const ID='niagara_on_the_lake',data=await loadTown(ID),model=townModel(ID,data,1);

test('the baked town covers whole tiles with elevation, water, roads and buildings',()=>{
 assert.equal(data.size[0]%TOWN_TILE,0);assert.equal(data.size[1]%TOWN_TILE,0);
 assert.equal(data.elevation.dm.length,data.elevation.cols*data.elevation.rows);
 assert.equal(data.elevation.cols,data.size[0]/data.elevation.step+1);
 assert.equal(data.water.runs.length,data.size[1]/data.water.step);
 assert.ok(data.roads.length>300&&data.buildings.length>800);
 assert.match(data.attribution,/OpenStreetMap/);
 assert.ok(TOWN_PLACES[ID].name.includes('Niagara'));
 // The lake lies north of town: the top-left corner is water, the middle is land.
 assert.ok(model.wet(10,10)&&!model.wet(data.size[0]/2,data.size[1]/2));
});

test('sloped prism slabs stay sealed with their thickness',()=>{
 const f=facesFrom(prismGeometry([[-3,-1],[3,-1],[3,1],[-3,1]],6,1.1,2,[0,1,1,0]));
 assert.ok(closed(f));assert.ok(Math.abs(volume(f)-1.2)<1e-6);
 assert.throws(()=>prismGeometry([[-3,-1],[3,-1],[3,1],[-3,1]],6,1.1,2,[0,2,2,0]),/lift/);
});

test('every tile of the town generates within live limits',()=>{
 let invalid=0,buildings=0;
 for(let j=0;j<model.rows;j++)for(let i=0;i<model.cols;i++){
  const t=townTile(model,i,j);
  validatePlan(t.entries);
  assert.ok(t.stats.rows<=2304&&t.stats.placements<=120&&t.stats.sections<=24,i+','+j);
  for(const [k,v] of Object.entries(t.stats.dropped))if(k==='invalid')invalid+=v;else assert.fail('tile '+i+','+j+' ran out of room for '+k);
  buildings+=t.stats.counts.building+t.stats.counts.shed;
 }
 assert.ok(invalid<=10,'pieces that could not be built: '+invalid);
 assert.ok(buildings>model.houses.length*.98);
});

test('the busiest tile is a valid plan that builds into live sections',async()=>{
 let best=null;
 for(let j=0;j<model.rows;j++)for(let i=0;i<model.cols;i++){const t=townTile(model,i,j);if(!best||t.stats.triangles>best.stats.triangles)best=t}
 validatePlan(best.entries);
 const e=best.entries,kit=await buildRegionalKit({...e[0],building:e[0].options},{legacy:false,composition:e});
 assert.equal(kit.sections.length,best.stats.sections);
 assert.equal(kit.triangles[0],best.stats.triangles);
 assert.ok(kit.regionIndex.regions.every(r=>r.triangles[0]<=20000));
});

test('neighbouring tiles share their ground exactly along the seam',()=>{
 const ground=(i,j)=>{
  const rows=landscapePlan(selection('flat_ground','modern','standard',null),townTile(model,i,j).entries[0].options);
  return (x,z)=>{const r=rows.find(r=>Math.abs(x-r.center[0])<=8+1e-6&&Math.abs(z-r.center[2])<=8+1e-6);return r.heights[Math.round(z-r.center[2]+8)*17+Math.round(x-r.center[0]+8)]+r.center[1]};
 };
 for(const [i,j] of [[13,10],[10,12],[16,13]]){
  const A=ground(i,j),B=ground(i+1,j),D=ground(i,j+1);
  for(let k=-32;k<=32;k++){assert.ok(Math.abs(A(32,k)-B(-32,k))<1e-3);assert.ok(Math.abs(A(k,32)-D(k,-32))<1e-3)}
 }
});

test('car roads end exactly on the arms of the intersections they meet',()=>{
 let joined=0;
 for(const c of model.crossings){
  const reach=crossingReach(c.road),a=(c.rotation)*Math.PI/180;
  const arms=(c.kind==='cross'?[0,90,180,270]:[0,180,270]).map(d=>{const t=(d*Math.PI/180)-a;return [c.at[0]+Math.cos(t)*reach,c.at[1]+Math.sin(t)*reach]});
  for(const r of model.roads)for(const p of [r.path[0],r.path.at(-1)])if(arms.some(q=>Math.hypot(q[0]-p[0],q[1]-p[1])<1e-6)){joined++;assert.ok(Math.abs(p[2]-c.y)<1e-6,'arm height')}
 }
 assert.ok(joined>=model.crossings.length*2.5);
});

test('a new seed keeps the real layout and varies the details',()=>{
 const other=townModel(ID,data,2);
 assert.deepEqual(new Set(other.roads.map(r=>r.k+r.type)),new Set(model.roads.map(r=>r.k+r.type)));
 assert.deepEqual(other.crossings.map(c=>c.at),model.crossings.map(c=>c.at));
 assert.deepEqual(other.houses.map(h=>h.c),model.houses.map(h=>h.c));
 assert.ok(other.houses.some((h,i)=>JSON.stringify(h.options)!==JSON.stringify(model.houses[i].options)));
 assert.notEqual(JSON.stringify(other.trees.slice(0,50)),JSON.stringify(model.trees.slice(0,50)));
 assert.deepEqual(townModel(ID,data,2),other);
 const cells=townSummary(model);assert.equal(cells.length,model.rows);assert.ok(cells.flat().some(c=>c.houses>5));
});
