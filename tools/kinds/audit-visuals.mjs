import {outlinePlan} from '../../src/kinds/structure/production/architecture/outline-building.js';
import {writeFile} from 'node:fs/promises';
import {stockSelections,selection} from '../../src/kinds/structure/production/architecture/catalog.js';
import {wallSelections,wallPlan} from '../../src/kinds/structure/production/wall-catalog.js';
import {buildWallKit} from '../../src/kinds/structure/production/wall-kit.js';
import {buildRegionalKit} from '../../src/kinds/structure/production/architecture/regions.js';
import {loadAuthoredRoom} from '../../src/kinds/structure/production/authored-room.js';
import {ROADS,ROAD_SIDES,CROSSING_ROADS,CROSSING_KINDS} from '../../src/kinds/structure/production/architecture/roads.js';
import {PLANTS,PLANT_SEASONS} from '../../src/kinds/structure/production/architecture/plants.js';
import {TERRAIN,TERRAIN_SIZES,TERRAIN_SURFACES,WATER,SHORES} from '../../src/kinds/structure/production/architecture/landscape.js';
import {profileIds,profile} from '../../src/kinds/structure/production/architecture/skin/profiles.js';
import {loadTown,townModel,townTile} from '../../src/kinds/structure/production/architecture/town.js';
import {coatDistrict} from '../../src/kinds/structure/production/architecture/skin/finish/district.js';
function* matrix(){
 for(const s of stockSelections())yield {s};
 for(const w of wallSelections())yield {s:{...w,category:'walls',type:w.family}};
 const path=[[-20,-5],[0,-5],[12,4],[20,20]];
 function test(type,building){return {s:{...selection(type),building}}}
 for(const type of Object.keys(ROADS)){
  if(type==='intersection'){
   for(const road of CROSSING_ROADS)for(const kind of CROSSING_KINDS)for(const crosswalks of [true,false])
    yield test(type,{road,kind,crosswalks});
  }else for(const sides of ['street','main_street'].includes(type)?ROAD_SIDES:['both'])yield test(type,{path,sides});
 }
 for(const type of Object.keys(PLANTS))for(const season of PLANT_SEASONS)yield test(type,{season,seed:43});
 for(const type of Object.keys(TERRAIN))for(const size of TERRAIN_SIZES)
  for(const surface of Object.keys(TERRAIN_SURFACES))yield test(type,{surface,size,seed:43});
 for(const type of Object.keys(WATER))for(const shore of type==='lake'?SHORES:[null])yield test(type,shore?{shore}:{});
 for(const opening of ['none','door','window'])yield test('wall_segment',{opening});
 for(const t of ['floor_panel','roof_panel'])yield test(t,{length:4,height:.2,thickness:3});
 for(const skin of profileIds){
  const p=profile(skin),s=selection('outline_building',p.style,'standard',p.material);
  const o={outline:[[-4,-3.5],[4,-3.5],[4,3.5],[-4,3.5]],front:2,floors:2,seed:2078048532,skin,
   roof:p.roof,porch:p.porch,chimney:p.chimney,widowsWalk:p.widowsWalk};
  for(const painted of ['colonial','craftsman','medieval_european'].includes(skin)?[false,true]:[false]){
   const options=painted?{...o,artPass:'painted-v1'}:o;
   yield {s:{...s,building:options},composition:[{...s,options,uid:'house_93',position:[0,0,0],rotation:0}]};
  }
 }
}
const rows=[],totals={},failures=[],tiles=[],town={placements:{},drops:{},peak:0},out=process.argv[2]||'visual-audit.json';
for(const {s,composition} of matrix()){
 const row={category:s.category,type:s.type,id:s.id,options:s.building,sections:0,pieces:0,triangles:[0,0,0],
  peakNear:0,baseImages:0,finishTriangles:0,finishOwners:0,finishImages:0};
 try{
  const k=s.category==='walls'?await buildWallKit(s,{legacy:false}):await buildRegionalKit(s,{legacy:false,composition});
  if(s.category==='walls')k.rows=wallPlan(s);
  coatDistrict(k);
  row.regionalMaps=[...k.files.keys()].filter(f=>f.startsWith('district/'));
  if(!row.regionalMaps.length)throw Error('No surface recipes');
  for(const {kit} of k.sections??[{kit:k}]){
   const ids=new Set(kit.manifest.pieces.map(p=>p.pieceId));
   if(Object.keys(kit.district.pieces).length!==ids.size||[...ids].some(id=>!kit.district.pieces[id]))throw Error('Surface ownership mismatch');
   const glb=kit.files.get('current.glb');
   const images=b=>JSON.parse(new TextDecoder().decode(b.subarray(20,20+b.readUInt32LE(12)))).images?.length??0;
   row.baseImages+=images(Buffer.from(glb));
   const {room}=await loadAuthoredRoom(kit.manifest,kit.profile,glb);
   room.dispose();
   row.sections++;
   row.pieces+=kit.manifest.pieces.length;
   row.triangles=row.triangles.map((n,i)=>n+kit.triangles[i]);
   const f=kit.finish?.info;
   row.peakNear=Math.max(row.peakNear,f?.totalNear??kit.triangles[0]);
   if(f){
    row.finishTriangles+=f.triangles;row.finishOwners+=f.owners.length;
    row.finishImages+=images(Buffer.from(kit.files.get('finish.glb')));
   }
   if(row.peakNear>20000)throw Error('Section exceeds 20000 triangles');
  }
  if(!row.pieces||!row.triangles.every(n=>Number.isFinite(n)&&n>0))throw Error('Empty piece or LOD');
 }catch(e){row.error=e.message;failures.push(row);if(failures.length<6)console.error(s.id,e.stack)}
 rows.push(row);
 const group=totals[s.category]??={tested:0,errors:0,finished:0,peak:0};
 group.tested++;group.peak=Math.max(group.peak,row.peakNear);
 if(row.error)group.errors++;
 if(row.finishTriangles)group.finished++;
 if(rows.length%250===0)console.log(rows.length,'checked',failures.length,'failures');
}
const m=townModel('niagara_on_the_lake',await loadTown('niagara_on_the_lake'),1);
town.mappedUses={};town.repairs={};town.unresolved=0;town.integratedHeaders=0;
for(let j=0;j<m.rows;j++)for(let i=0;i<m.cols;i++){
 const diagnostics=[];
 const {entries,stats}=townTile(m,i,j,{season:'summer',diagnostics,repairBends:!process.argv.includes('--original-bends')});
 for(const e of entries){
  town.placements[e.type]=(town.placements[e.type]??0)+1;
  if(e.type==='outline_building'){
   const use=e.options.mappedUse??(e.options.parcel==='courtyard_house'?'house':e.options.parcel?'shop':'reviewed');
   town.mappedUses[use]=(town.mappedUses[use]??0)+1;
   if(e.options.mappedUse&&!outlinePlan(e,e.options).some(r=>r.id.startsWith('town_')))town.integratedHeaders++;
  }
 }
 for(const d of diagnostics){
  if(['invalid-path','rejected'].includes(d.action))town.unresolved++;
  else town.repairs[d.repair??d.action]=(town.repairs[d.repair??d.action]??0)+1;
 }
 for(const [name,count] of Object.entries(stats.dropped))town.drops[name]=(town.drops[name]??0)+count;
 town.peak=Math.max(town.peak,stats.sections);
 tiles.push({i,j,...stats,diagnostics});
}
await writeFile(out,JSON.stringify({totals,rows,town,tiles},null,2)+'\n',{flag:'wx'});
console.table(totals);
console.log(rows.length,'checked',failures.length,'errors',tiles.length,'town plans',town);
if(failures.length)process.exitCode=1;
if(!process.argv.includes('--original-bends')&&(town.unresolved||
 Object.values(town.drops).some(Boolean)||town.placements.outline_building!==m.houses.length||
 ['queen','court','landing','retail_wing','courtyard_house','retail_strip'].some(k=>town.repairs[k]!==1)))
 throw Error('Incomplete town coverage');
