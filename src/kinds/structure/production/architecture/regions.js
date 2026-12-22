import {addBuildingIdentity} from './building-identity.js';
import {fitUtilities,placeUtilityZone} from './utility-layout.js';
import {routePlacements} from './utility-catalog.js';
// Each live region has its own bounded graph, mesh collection and fracture queue.
// Cross-region edges are kept as explicit connections to named upstream roots.
import {Quaternion,Vector3} from 'three';
import {buildArchitectureKit,compositionRows} from './kit.js';
import {selection,palette,BUILDINGS,SIZES} from './catalog.js';
import {tallSections} from './tall-building.js';
import {tallLift} from './extra-motion.js';
import {planner} from './plan.js';
import {prefabExtras} from './prefab-regions.js';
import {outlineSections} from './interior-rooms.js';
import {transformMotion} from './mechanisms.js';
import {StaticBuilder} from '../../glb.js';
import {architectureMesh} from './mesh.js';
import {sha256} from '../../hash.js';
const encode=x=>new TextEncoder().encode(JSON.stringify(x));
const validName=/^[a-z][a-z0-9_]{0,28}$/;

export const MAX_REGIONS=24;
function fullPlan(s,options){
 if(!(options.floors>4)){
  const rows=localBuilding(s,options);
  return addBuildingIdentity(s,options,fitUtilities(s,options,[{id:'main',rows,links:[]},...prefabExtras(s,options,rows)]));
 }
 if(!Number.isInteger(options.floors)||options.floors>20||s.type==='city_block')throw Error('Choose 1–20 floors for a single building');
 const sections=tallSections(s,options),d=options.depth??BUILDINGS[s.type][1];
 const lift={...s,type:'lift_tower',material:'steel'},p=planner(lift);
 const rows=tallLift(lift,p,options.floors);
 const offset=new Vector3(0,.12,-d/2-2.7).multiplyScalar(SIZES[s.size]);
 const pit=p.box('pit',[0,-.06,.515],[3,.12,4.37],[],'reinforced_concrete','plain');
 for(const r of rows){
  if(r.id!==pit&&!r.supports.length)r.supports=[pit];
  r.center=new Vector3(...r.center).add(offset).toArray();
  if(r.motion)r.motion.pivot=new Vector3(...r.motion.pivot).add(offset).toArray();
 }
 sections.push({id:'lift',rows,links:[{id:pit,source:'foundation'}]});
 return addBuildingIdentity(s,options,fitUtilities(s,options,sections));
}
// Near-LOD triangles of planned rows; each live section must stay under 20 000.
export const SECTION_TRIANGLES=20000;
const triCache=new Map();
export function trianglesOf(rows){
 let t=0;
 for(const r of rows){
  const key=JSON.stringify([r.size,r.material,r.pattern,r.shape,r.style,r.taper??null,r.apex??null,r.points??null,r.cells??null,r.heights??null,r.lift??null,...(r.form||r.finish?[r.form??0,r.finish??0]:[])]);
  let n=triCache.get(key);
  if(n===undefined){n=architectureMesh(r,palette(r.style,r.material)).triangles;if(triCache.size>50000)triCache.clear();triCache.set(key,n)}
  t+=n;
 }
 return t;
}
export function splitPlacements(entries){
 const plans=new Map();
 for(const [i,entry] of entries.entries())if(Object.hasOwn(BUILDINGS,entry.type)){
  const s=selection(entry.type,entry.style,entry.size,entry.material);
  plans.set(i,fullPlan(s,entry.options??{}));
 }else if(entry.type==='outline_building'&&(entry.options?.rooms??entry.options?.details)!==undefined)plans.set(i,outlineSections(selection(entry.type,entry.style,entry.size,entry.material),entry.options).sections);

 const rows=compositionRows(entries,{regional:true,plans}),chunks=[],sources=new Map();
 for(const [i,entry] of entries.entries()){
  const prefix='p'+i+'_',parts=rows.filter(r=>r.id.startsWith(prefix));
  let chunk=chunks.at(-1);const tris=trianglesOf(parts);
  // Keep complete drives together, even when that leaves slack in an earlier room.
  // A section also stays within the live near-LOD triangle budget.
  if(!chunk||chunk.rows.length+parts.length>96||chunk.tris+tris>SECTION_TRIANGLES){
   chunk={id:chunks.length?'section_'+chunks.length:'main',rows:[],links:[],tris:0};chunks.push(chunk);
  }
  chunk.tris+=tris;
  if(plans.has(i))(chunk.utilityZones??=[]).push(...(plans.get(i)[0].utilityZones??[]).map(zone=>placeUtilityZone(zone,prefix,entry,true)));
  for(const part of parts)sources.set(part.id,chunk.id);
  for(const part of parts){
   const supports=part.supports.filter(id=>sources.get(id)===chunk.id);
   for(const source of part.supports)if(sources.get(source)!==chunk.id){
    if(!sources.has(source))throw Error('Unresolved placement support');
    chunk.links.push({id:part.id,source,region:sources.get(source)});
   }
   chunk.rows.push({...part,supports});
  }
 }
 for(const [i,entry] of entries.entries()){
  if(!plans.has(i))continue;
  const prefix='p'+i+'_',q=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),(entry.rotation??0)*Math.PI/180);
  const delta=new Vector3(...entry.position);
  // Generate in local axes and transform once into the assembled plan.
  for(const region of plans.get(i).slice(1)){
   const items=region.rows.map(r=>({...r,center:new Vector3(...r.center).applyQuaternion(q).add(delta).toArray(),
    rotation:q.clone().multiply(new Quaternion(...r.rotation)).toArray(),
    ...(r.motion?{motion:transformMotion(r.motion,q,entry.position,'')}: {})}));
   chunks.push({id:prefix+region.id,rows:items,...(region.reserve?{reserve:region.reserve}:{}),utilityZones:(region.utilityZones??[]).map(zone=>placeUtilityZone(zone,prefix,entry,false)),links:region.links.map(l=>l.region&&l.region!=='main'?{...l,region:prefix+l.region}:{...l,source:prefix+l.source,region:sources.get(prefix+l.source)})});
  }
 }
 if(chunks.length>MAX_REGIONS)throw Error('The live plan needs more than 24 sections. Save separate buildings as individual prefabs.');
 routePlacements(entries,chunks);
 return chunks;
}
import {buildingPlan as localBuilding} from './building.js';

function verifySections(sections){
 if(sections.length>MAX_REGIONS)throw Error('Building exceeds 24 live regions');
 const previous=new Map();
 for(const {id,rows,links} of sections){
  if(!validName.test(id)||previous.has(id)||!rows.length||rows.length>96)throw Error('Invalid or oversized region '+id);
  const ids=new Set(rows.map(r=>r.id));
  for(const l of links){
   if(!ids.has(l.id)||!previous.get(l.region??'main')?.has(l.source))throw Error('Invalid support link '+id+'/'+l.id+' to '+l.source);
  }
  previous.set(id,ids);
 }
}

export async function buildRegionalKit(options,{composition=null,legacy=true}={}){
 const s=selection(options.type,options.style,options.size,options.material);
 if(!composition&&s.category!=='buildings')return buildArchitectureKit(options,{legacy});
 let sections;
 if(composition)sections=splitPlacements(composition);
 else sections=fullPlan(s,options.building??{});
 verifySections(sections);
 const kits=[],files=new Map(),index={version:1,regions:[]},totals=[0,0,0];
 for(const {id,rows,links,utilityZones=[],reserve} of sections){
  const k=await buildArchitectureKit(options,{legacy,sectionRows:rows,composition,utilityZones,reserve});
  if(options.storeys){
   k.manifest.architecture.id=options.id;
   k.asset.id=options.id;
   k.files.set('manifest.json',encode(k.manifest));
   k.files.set('asset.json',encode(k.asset));
  }
  if(composition?.some(e=>e.options?.artPass)){
   const {addFinish}=await import('./skin/finish/build.js');
   await addFinish(k,composition);
  }
  const path=id==='main'?'.':'regions/'+id;
  const prefix=id==='main'?'':path+'/';
  for(const [n,b] of k.files)files.set(prefix+n,b);
  const hashes={};
  for(const name of ['manifest.json','support.json','asset.json'])hashes[name]=await sha256(k.files.get(name));
  index.regions.push({id,path,links,hashes,modules:rows.length,triangles:k.triangles});
  kits.push({id,kit:k,links});
  if(sections.length>4&&typeof document!=='undefined')await new Promise(resolve=>setTimeout(resolve,0));
  k.triangles.forEach((v,i)=>totals[i]+=v);
 }
 files.set('regions.json',encode(index));
 return {...kits[0].kit,files,sections:kits,regionIndex:index,triangles:totals,allRows:sections.flatMap(r=>r.rows)};
}

// Static visual export merges every region with distinct instance names.
// Runtime exports always retain canonical LOD0 and the per-region graphs.
export function mergedGLB(kit){
 if(!kit.sections)return kit.files.get('current.glb');
 const builder=new StaticBuilder(kit.manifest.palette,{name:kit.manifest.name,kind:'structure',schemaVersion:1});
 for(const {id,kit:k} of kit.sections)for(const row of k.rows){
  const item=k.manifest.assets[row.id].states.intact;
  builder.palette=palette(row.style,row.material);
  if(row.tint)for(const key in builder.palette)builder.palette[key]=row.tint;
  if(row.colors)Object.assign(builder.palette,row.colors);
  builder.add(item.sha256,k.files.get(item.path),{translation:row.center,rotation:row.rotation},
   {kind:'structure',pieceId:id+'_'+row.id,piece:row.id,state:'intact',region:id});
 }
 return builder.finish();
}
