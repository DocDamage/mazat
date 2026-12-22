// Gate for a baked town dataset. Run it on every new place before listing it:
// node tools/kinds/town-data.mjs PLACE
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {TOWN_PLACES,TOWN_TILE as T,TOWN_ATTRIBUTION} from '../../src/kinds/structure/production/architecture/town-places.js';
import {loadTown,townModel} from '../../src/kinds/structure/production/architecture/town.js';
const pairs=a=>Array.from({length:a.length/2},(_,i)=>[a[2*i]/10,a[2*i+1]/10]);
const area=p=>Math.abs(p.reduce((s,q,i)=>{const r=p[(i+1)%p.length];return s+q[0]*r[1]-r[0]*q[1]},0)/2);
const middle=a=>a.slice().sort((p,q)=>p-q)[Math.floor(a.length/2)];
// Data alone: who it belongs to, whether it is the size its latitude and
// longitude say, and whether its parts cover the same ground.
export function checkTownData(id,place,data){
 assert(data?.id===id&&data.name===place.name,'Dataset belongs to another place');
 assert.equal(data.attribution,TOWN_ATTRIBUTION,'Attribution is missing or changed');
 assert.match(data.attribution,/OpenStreetMap contributors \(ODbL\)/,'Map rights are not stated');
 assert.match(data.baked??'',/^\d{4}-\d\d-\d\d$/,'Bake date is missing');
 assert.equal(data.tile,T,'Tile size differs');
 const [S,W,N,E]=place.bbox;assert(S<N&&W<E&&N-S<.2&&E-W<.3&&Math.abs(N)<70,'Bounds are not a town');
 const size=[(E-W)*Math.cos((S+N)/2*Math.PI/180)*111320,(N-S)*110540].map(v=>Math.ceil(v/T)*T);
 assert.deepEqual(data.size,size,'Size does not match the projected bounds');
 const {elevation:e,water:w}=data;
 assert(e.cols===size[0]/e.step+1&&e.rows===size[1]/e.step+1&&e.dm.length===e.cols*e.rows&&e.dm.every(Number.isInteger),'Elevation does not cover the town');
 assert(w.runs.length===size[1]/w.step&&w.runs.every(r=>r.length%2===0&&r.every((v,i)=>i%2?v>0&&r[i-1]+v<=size[0]/w.step:v>=0)),'Water does not cover the town');
 // Features may cross the edge, but most of each layer has to be inside.
 for(const [name,list] of [['Roads',data.roads.map(r=>r.p)],['Buildings',data.buildings.map(b=>b.p)]]){
  assert(list.length>0&&list.every(p=>p.length%2===0&&p.every(Number.isInteger)),name+' are malformed');
  const inside=list.filter(p=>pairs(p).some(([x,z])=>x>=0&&z>=0&&x<=size[0]&&z<=size[1])).length;
  assert(inside/list.length>.95,name+' lie outside the bounds');
 }
 // A wrong scale or swapped axes shows in house sizes long before it looks wrong.
 const house=middle(data.buildings.filter(b=>b.k==='house').map(b=>area(pairs(b.p))));
 assert(house>40&&house<400,'The usual house covers '+house.toFixed(0)+' m². Check the projection');
 const names=[...data.roads.map(r=>r.n).filter(n=>n>=0),...data.buildings.map(b=>b.n).filter(n=>n!==undefined)];
 assert(names.every(n=>typeof data.names[n]==='string'),'A name is missing');
 for(const s of place.mainStreets)assert(data.roads.some(r=>data.names[r.n]===s),'Main street not found: '+s);
 return {size,roads:data.roads.length,buildings:data.buildings.length,house:Math.round(house)};
}
// The same seed always gives the same town, and no seed moves the real layout.
export function checkTownSeeds(id,data,seeds=[1,2,3,4,5]){
 const layout=m=>JSON.stringify([m.roads.map(r=>[r.k,r.type,r.path]),m.crossings,m.houses.map(h=>[h.c,h.outline,h.y])]),whole=m=>JSON.stringify([layout(m),m.houses,m.trees,m.lights]);
 // More models than the generator keeps, so the first one is really rebuilt.
 const first=townModel(id,data,seeds[0]),print=whole(first),ground=layout(first);
 for(const s of seeds.slice(1)){const m=townModel(id,data,s);assert.equal(layout(m),ground,'Seed '+s+' moves the map');assert.notEqual(whole(m),print,'Seed '+s+' changes nothing')}
 const again=townModel(id,data,seeds[0]);assert.notEqual(again,first,'The model was not rebuilt');assert.equal(whole(again),print,'Seed '+seeds[0]+' is not repeatable');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const id=process.argv[2];if(!TOWN_PLACES[id])throw Error('Usage: town-data.mjs '+Object.keys(TOWN_PLACES).join('|'));
 const data=await loadTown(id),found=checkTownData(id,TOWN_PLACES[id],data);checkTownSeeds(id,data);
 console.log('MAZAT TOWN DATA VERIFIED',JSON.stringify(found));
}
