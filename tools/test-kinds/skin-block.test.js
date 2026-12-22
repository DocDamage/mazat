import test from 'node:test';
import assert from 'node:assert/strict';
import {selection} from '../../src/kinds/structure/production/architecture/catalog.js';
import {outlinePlan,squaredPlan} from '../../src/kinds/structure/production/architecture/outline-building.js';
import {loadTown,townModel,townTile} from '../../src/kinds/structure/production/architecture/town.js';
import {TOWN_PLACES} from '../../src/kinds/structure/production/architecture/town-places.js';
import {assignLots,lotKey} from '../../src/kinds/structure/production/architecture/skin/lots.js';
import {frontages} from '../../src/kinds/structure/production/architecture/skin/frontage.js';
import {reviewBlock,changedNeighbours,approveBlock} from '../../src/kinds/structure/production/architecture/skin/block.js';
import {exportTown} from '../../src/kinds/structure/production/architecture/town-export.js';
import {roomPlan} from '../../src/kinds/structure/production/architecture/skin/rooms.js';
import {profile} from '../../src/kinds/structure/production/architecture/skin/profiles.js';
import {checkTownData,checkTownSeeds} from '../kinds/town-data.mjs';
const ID='niagara_on_the_lake',data=await loadTown(ID),model=townModel(ID,data,1);
const at=key=>model.houses.find(h=>lotKey(h)===key);
const job=(key,region='colonial',more={})=>{const h=at(key);return {key,outline:h.outline,uid:'lot_'+key.replace(/\D/g,'_'),region,seed:h.options.seed,front:frontages(model,h)[0].edge,approved:true,...more}};
const STREET=[job('1059.150,1181.400'),job('1032.500,1164.550','english_cottage'),job('1020.100,1156.200','alpine'),job('1049.600,1220.950','craftsman'),job('1037.250,1213.900','victorian')];
test('adjacent lots face their street, keep a way in and leave the block alone',()=>{
 const list=reviewBlock(model,STREET);
 assert.equal(list.length,STREET.length);
 for(const l of list){
  assert.deepEqual(l.problems,[],l.uid);assert(l.facing>.9&&l.street&&l.setback>3,l.uid);
  assert(l.approach.length===5&&l.approach.every(p=>p.every(Number.isFinite)),l.uid);
 }
 assert.deepEqual(new Set(list.map(l=>l.street)),new Set(['Castlereagh Street','Nelles Street']));
 // The lot tiles and every tile around them, unchanged house in between included.
 const around=[];for(let i=14;i<=17;i++)for(let j=16;j<=20;j++)around.push([i,j]);
 assert.deepEqual(changedNeighbours(model,STREET,around),[]);
 const between=at('1045.100,1173.150'),tile=townTile(assignLots(model,STREET),16,18).entries;
 assert(tile.some(e=>!e.uid&&JSON.stringify(e.options.outline)===JSON.stringify(between.outline)));
 assert.equal(tile.filter(e=>e.uid).length,3);
});
test('a front on the short side works on two floors, for every wall',()=>{
 for(const [w,d] of [[7,11],[11,7]])for(const turn of [0,.4,1.2])for(let front=0;front<4;front++){
  const c=Math.cos(turn),s=Math.sin(turn),outline=[[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]].map(([x,z])=>[x*c-z*s,x*s+z*c]);
  const p=profile('craftsman'),o={outline,floors:2,front,skin:'craftsman',seed:3,roof:p.roof,porch:'none',chimney:false,widowsWalk:false};
  const rows=outlinePlan(selection('outline_building',p.style,'standard',p.material),o),door=rows.find(r=>r.motion);
  const a=outline[front],b=outline[(front+1)%4],l=Math.hypot(b[0]-a[0],b[1]-a[1]);
  const off=Math.abs((door.center[0]-a[0])*(b[1]-a[1])-(door.center[2]-a[1])*(b[0]-a[0]))/l;
  assert(off<.6,`${w}x${d} front ${front}: door ${off.toFixed(2)} m from its wall`);
  assert.equal(squaredPlan(o).runs[squaredPlan(o).frontRun].axis,'u');
  const {rooms}=roomPlan(rows,o);assert(new Set(rooms.map(r=>r.floor)).size===2&&rooms.every(r=>r.route?.length),'every room is reached');
 }
});
test('lots that do not fit are refused with the reason, before anything is written',async()=>{
 const path=job('1058.050,839.250','alpine');delete path.front;
 assert.match(reviewBlock(model,[path])[0].problems.join(),/stands on footpath/);
 // The plan's published lot: its ramp reaches the same path, which is a way in.
 const published={...path,region:'colonial'},seen=reviewBlock(model,[published])[0];
 assert.deepEqual(seen.problems,[]);assert.match(seen.notes.join(),/entrance_ramp meets a footpath/);
 let written=0;
 await assert.rejects(exportTown(ID,{seed:1,area:[16,13,16,13],lots:[path],write:async()=>{written++}}),/do not fit the street:\n.*footpath/);
 assert.equal(written,0);
 assert.throws(()=>assignLots(model,[job('1059.150,1181.400','colonial',{front:99})]),/front must be an outline edge/);
 // A road, a tree and a house moved in front of the same lot.
 const lot=job('1059.150,1181.400'),good=reviewBlock(model,[lot])[0],[foot]=good.approach.slice(2,3);
 const problems=m=>reviewBlock({...model,...m},[lot])[0].problems.join('; ');
 assert.match(problems({trees:[...model.trees,{x:foot[0]*.7+good.approach[3][0]*.3,z:foot[2]*.7+good.approach[3][2]*.3,type:'oak'}]}),/oak/);
 // A lane along the front, over the new ramp but clear of the original walls.
 const door=good.approach[3],l=Math.hypot(foot[0]-door[0],foot[2]-door[2]),across=[-(foot[2]-door[2])/l,(foot[0]-door[0])/l],lane=[-20,20].map(d=>[foot[0]+across[0]*d,foot[2]+across[1]*d,13]);
 const paved=reviewBlock({...model,roads:[...model.roads,{type:'gravel_lane',sides:'both',name:'',path:lane}]},[lot])[0];
 assert.match([...paved.problems,...paved.notes].join('; '),/stands on gravel lane/);
 assert.match(problems({wet:(x,z)=>Math.hypot(x-foot[0],z-foot[2])<1}),/water|clear way/);
 const ring=Array.from({length:40},(_,i)=>({x:foot[0]+Math.cos(i*Math.PI/20)*6,z:foot[2]+Math.sin(i*Math.PI/20)*6,type:'pine'}));
 assert.match(problems({trees:ring}),/no clear way on foot/);
});
test('two reviewed lots may not overlap, whatever the map says',()=>{
 const a=at('1059.150,1181.400'),moved={...a,n:-1,c:[a.c[0]+3,a.c[1]+2]},m={...model,houses:[...model.houses.filter(h=>h!==a),a]};
 const crowded={...m,houses:[...m.houses,{...moved,outline:[[-3,-3],[3,-3],[3,3],[-3,3]]}]};
 const wide=job('1059.150,1181.400'),clash=reviewBlock(crowded,[wide])[0];
 // Already overlapping in the data: a note. New because of the restyling: a problem.
 assert(clash.notes.some(n=>/overlaps .* \(already so in the map data\)/.test(n)));
 // A neighbour that cleared the original wall but not the new porch and ramp.
 const [,,foot,door]=reviewBlock(model,[wide])[0].approach,l=Math.hypot(foot[0]-door[0],foot[2]-door[2]),near={...at('1045.100,1173.150'),c:[foot[0]+(foot[0]-door[0])/l*2.2,foot[2]+(foot[2]-door[2])/l*2.2]};
 near.outline=[[-2.5,-2.5],[2.5,-2.5],[2.5,2.5],[-2.5,2.5]];near.options={...near.options,outline:near.outline};
 const back={...a,options:{...a.options,porch:'none',front:frontages(model,a).at(-1).edge}};
 assert.throws(()=>approveBlock({...model,houses:[...model.houses.filter(h=>h!==a),back,near]},[wide]),/do not fit the street:\n.*overlaps/);
});
test('the export lists its reviewed lots with a way in',async()=>{
 const files=new Map(),lots=[job('1058.050,839.250')];
 await exportTown(ID,{seed:1,area:[16,13,16,13],lots,write:async(p,b)=>{files.set(p,b)}});
 const spec=JSON.parse(Buffer.from(files.get('town/lots.json')).toString()),tile=JSON.parse(Buffer.from(files.get('town/tiles/t_16_13/tile.json')).toString());
 assert.equal(spec.kind,'mazat-town-lots');assert.equal(spec.lots[0].tile,'t_16_13');assert.equal(spec.lots[0].street,'Queen Street');
 assert(tile.bindings.every(b=>b.logical.startsWith(lots[0].uid+'/base/')));
});
test('a lot by the river leaves water, walks and every other tile file alone',async()=>{
 const files=async lots=>{const out=new Map();await exportTown(ID,{seed:1,area:[26,9,26,9],lots,write:async(p,b)=>{out.set(p,Buffer.from(b))}});return out};
 const lot=job('1715.400,625.900'),[was,now]=[await files([]),await files([lot])];
 const tile=f=>JSON.parse(f.get('town/tiles/t_26_9/tile.json').toString());
 assert(tile(was).water.length>0,'the tile has water');
 assert.deepEqual(tile(now).water,tile(was).water);assert.deepEqual(tile(now).walk,tile(was).walk);
 assert.equal(was.has('town/lots.json'),false);
 assert.deepEqual([...now.keys()].filter(k=>!k.startsWith('town/tiles/')&&k!=='town/lots.json').sort(),[...was.keys()].filter(k=>!k.startsWith('town/tiles/')).sort());
});
test('town data is refused when its rights, projection, cover or names are wrong',()=>{
 const place=TOWN_PLACES[ID];assert.equal(checkTownData(ID,place,data).buildings,data.buildings.length);checkTownSeeds(ID,data);
 for(const [change,reason] of [[{attribution:'mine'},/Attribution/],[{size:[data.size[1],data.size[0]]},/projected bounds/],[{baked:undefined},/Bake date/],
  [{elevation:{...data.elevation,cols:data.elevation.cols-1}},/Elevation/],[{water:{...data.water,runs:data.water.runs.slice(1)}},/Water/],
  [{buildings:data.buildings.map(b=>({...b,p:b.p.map(v=>Math.round(v/3))}))},/Check the projection/],[{roads:data.roads.map(r=>({...r,p:r.p.map(v=>v+90000)}))},/Roads lie outside/],[{names:data.names.slice(0,3)},/name is missing|Main street/]])
  assert.throws(()=>checkTownData(ID,place,{...data,...change}),reason);
 assert.throws(()=>checkTownData(ID,{...place,bbox:[43.2475,-79.0850,43.2625,-79.0390]},data),/projected bounds/);
});
