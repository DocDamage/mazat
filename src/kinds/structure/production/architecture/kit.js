import {standaloneZones} from './utility-catalog.js';
import {Vector3,Quaternion,Box3,Matrix4} from 'three';
import {StaticBuilder} from '../../glb.js';
import {sha256} from '../../hash.js';
import {validateSupport,collapse,initialHealth} from '../../advanced/support-graph.js';
import {architectureGlb} from '../../advanced/architecture-mesh.js';
import {material} from '../materials.js';
import {palette,selection} from './catalog.js';
import {EXTENDED,extensionParts} from './extensions.js';
import {componentPlan,planner} from './plan.js';
import {customPlan} from './custom-plan.js';
import {plantPlan} from './plants.js';
import {roadPlan} from './roads.js';
import {landscapePlan} from './landscape.js';
import {buildingPlan} from './building.js';
import {mechanismRows,transformMotion} from './mechanisms.js';
import {architectureMesh} from './mesh.js';
import {checkFinish,origin} from './surfaces/finish.js';
const encode=x=>new TextEncoder().encode(JSON.stringify(x));
const generatedLicense={author:'Original MAZAT procedural architecture',license:'CC0-1.0',source:'architecture plan + mesh'};
const getRows=(s,options)=>s.category==='custom'?customPlan(s,options):s.category==='plants'?plantPlan(s,options):s.category==='roads'?roadPlan(s,options):s.category==='terrain'||s.category==='water'?landscapePlan(s,options):s.category==='buildings'?buildingPlan(s,options):Object.hasOwn(EXTENDED,s.category)?extensionParts(s,planner):mechanismRows(s,componentPlan(s));
export function compositionRows(entries,{regional=false,plans=null}={}){
 if(!Array.isArray(entries)||!entries.length||entries.length>(regional?120:24))throw Error(regional?'Use 1–120 placements per regional kit':'Use 1–24 placements per live section');
 const rows=[];
 for(const [i,entry] of entries.entries()){
  const s=selection(entry.type,entry.style,entry.size,entry.material),offset=entry.position,Q=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),(entry.rotation??0)*Math.PI/180);
  if(!Array.isArray(offset)||offset.length!==3||offset.some(v=>!Number.isFinite(v)||Math.abs(v)>64)||!(['custom','plants','roads','terrain','water'].includes(s.category)?Number.isFinite(entry.rotation??0)&&(entry.rotation??0)>=0&&(entry.rotation??0)<360:[0,90,180,270].includes(entry.rotation??0)))throw Error('Invalid placement');
  const parts=plans?.get(i)?.[0]?.rows??getRows(s,entry.options??{});
  for(const r of parts){
   const center=new Vector3(...r.center).applyQuaternion(Q).add(new Vector3(...offset)).toArray();
   rows.push({...r,id:'p'+i+'_'+r.id,center,rotation:Q.clone().multiply(new Quaternion(...r.rotation)).toArray(),supports:r.supports.map(id=>'p'+i+'_'+id),...(r.motion?{motion:transformMotion(r.motion,Q,offset,'p'+i+'_')}: {})});
  }
 }
 if(rows.length>(regional?2304:96))throw Error('Live composition exceeds regional module budget');
 // Transform local module bounds before checking contact, including right-angle
 // placement and angled members. Prior placements only, preventing graph cycles.
 const boxes=rows.map(r=>{const half=new Vector3(...r.size).multiplyScalar(.5),q=new Quaternion(...r.rotation),m=new Matrix4().compose(new Vector3(...r.center),q,new Vector3(1,1,1));return new Box3(half.clone().negate(),half).applyMatrix4(m)});
 for(let i=0;i<rows.length;i++){
  const r=rows[i],box=boxes[i];if(r.supports.length)continue;
  const index=Number(r.id.split('_')[0].slice(1)),explicit=entries[index].supports??[];if(!Array.isArray(explicit)||explicit.some(v=>!Number.isInteger(v)||v<0||v>=index))throw Error('Explicit supports must reference earlier placements');
  const prior=rows.slice(0,i).filter((q,j)=>{const b=boxes[j];return q.id.split('_')[0]!==r.id.split('_')[0]&&Math.abs(b.max.y-box.min.y)<.055&&Math.min(b.max.x,box.max.x)-Math.max(b.min.x,box.min.x)>.001&&Math.min(b.max.z,box.max.z)-Math.max(b.min.z,box.min.z)>.001});
  r.supports=explicit.length?rows.filter(q=>explicit.includes(Number(q.id.split('_')[0].slice(1)))).slice(-8).map(q=>q.id):prior.slice(-8).map(q=>q.id);
 }
 return rows;
}
export function applyFireLinks(rows,nodes){
 const links=new Map(nodes.map(n=>[n.id,new Set()])),pairs=[];
 const connect=(a,b)=>{const x=links.get(a),y=links.get(b);if(x.size<12&&y.size<12){x.add(b);y.add(a)}};
 for(const r of rows)for(const id of r.supports)connect(r.id,id);
 for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
  const a=rows[i],b=rows[j];if(a.center.every((v,k)=>Math.abs(v-b.center[k])<=(a.size[k]+b.size[k])*.5+.06))pairs.push([a.id,b.id,a.center.reduce((sum,v,k)=>sum+(v-b.center[k])**2,0)]);
 }
 pairs.sort((a,b)=>a[2]-b[2]);for(const [a,b] of pairs)connect(a,b);
 for(const n of nodes)n.fireLinks=[...links.get(n.id)];
}
export async function buildArchitectureKit(options,{legacy=true,lods=true,composition=null,sectionRows=null,utilityZones=null,reserve=1.65}={}){
 const s=selection(options.type,options.style,options.size,options.material),rows=sectionRows??(composition?compositionRows(composition):getRows(s,options.building??{}));
 if(!rows.length||rows.length>96)throw Error('Live kit limited to 96 modules');
 const sources=composition?.filter(e=>e.provenance).map(e=>e.provenance)??[];
 const license=sources.length?{author:'MAZAT + credited sources',source:'Reconstructed outline',license:'LicenseRef-ReviewInputs',sources}:generatedLicense;
 const files=new Map(),kitRevision=await sha256(encode({version:2,s,rows})),basePalette=palette(s.style,s.material),manifest={version:1,kind:'structure',name:composition?'Custom architecture':s.label,kit:'production_architecture',kitRevision,palette:basePalette,damagedAt:.5,pieces:[],assets:{},architecture:{...s,composition:!!composition}},builders=Array.from({length:lods?3:1},()=>new StaticBuilder(basePalette,{kind:'structure',schemaVersion:1,name:s.label})),nodes=[],moduleStats=[],triangles=[0,0,0],cache=new Map();
 async function store(bytes,colliders,chunks,solver,surfaceCollision=false){const digest=await sha256(bytes),path='states/'+digest+'.glb';files.set(path,bytes);return {path,sha256:digest,sourceSha256:digest,bytes:bytes.length,colliders,chunks,solverMaterial:solver,...(surfaceCollision?{surfaceCollision:true}:{})}}
 for(const row of rows){
  const p=material(row.material),pal=palette(row.style,row.material),key=JSON.stringify([...(row.finish?[row.finish,origin(row)]:[]),row.size,row.material,row.pattern,row.shape,row.style,row.tint??null,row.colors??null,row.taper??null,row.apex??null,row.points??null,row.cells??null,row.heights??null,row.lift??null,...(row.form?[row.form]:[])]),volume=row.size.reduce((a,b)=>a*b,1),health=Math.round(Math.max(28,Math.min(220,({steel:180,concrete:140,stone:115,glass:44,wood:85}[p.solver])*Math.max(.45,Math.min(1.4,volume**(1/3))))));
  if(row.tint!==undefined){
   if(!/^#[0-9a-f]{6}$/i.test(row.tint))throw Error('Invalid module tint');
   for(const k of Object.keys(pal))pal[k]=row.tint;
  }
  // Per-slot colours keep pattern lines (clapboard grooves, mortar) visible.
  if(row.colors!==undefined){
   if(!row.colors||typeof row.colors!=='object'||Object.entries(row.colors).some(([k,v])=>!Object.hasOwn(pal,k)||!/^#[0-9a-f]{6}$/i.test(v)))throw Error('Invalid module colours');
   Object.assign(pal,row.colors);
  }
  if(row.finish)checkFinish(row.finish);
  let cached=cache.get(key);
  if(!cached){
   const near=architectureMesh(row,pal),bounds=near.bounds,collider={id:'solid',center:[0,0,0],size:bounds,material:p.solver},states={intact:await store(near.bytes,[collider],[],p.solver,(row.shape??'box')!=='box')};
   if(legacy){
    states.damaged=await store(architectureMesh(row,pal,0,'damaged').bytes,[collider],[],p.solver,(row.shape??'box')!=='box');
    const axis=row.size.indexOf(Math.max(...row.size)),parts=[-1,1].map((sign,i)=>{const size=row.size.slice(),center=[0,0,0];size[axis]*=.49;center[axis]=sign*row.size[axis]*.25;return {id:'chunk_'+i,size,center,material:'mat_trim',mat:'mat_trim',role:'chunk'}});
    const raw=architectureGlb('module','fractured',parts);states.fractured=await store(raw,[],parts.map(({id,size,center})=>({id,size,center,material:p.solver})),p.solver);
   }
   const meshes=[near];if(lods)for(let i=1;i<3;i++)meshes.push(architectureMesh(row,pal,i));
   const hashes=await Promise.all(meshes.map(m=>sha256(m.bytes)));cached={states,meshes,hashes};cache.set(key,cached);
  }
  const {states,meshes,hashes}=cached;
  manifest.assets[row.id]={license,states};const info={kind:'structure',pieceId:row.id,piece:row.id,state:'intact',maxHealth:health},transform={translation:row.center,rotation:row.rotation};manifest.pieces.push({...info,...transform,...(row.surface?{surface:row.surface}:{})});
  const weight=Math.max(.05,volume*({steel:3,concrete:2.4,stone:2.5,wood:.8,glass:1.5}[p.solver]));
  nodes.push({id:row.id,gameMaterial:row.material,material:p.solver,weight,capacity:Math.max(100,weight*16),foundation:!row.supports.length,supports:row.supports.map(id=>({id,share:1})),fireLinks:[]});
  for(let i=0;i<builders.length;i++){builders[i].palette=pal;builders[i].add(hashes[i],meshes[i].bytes,transform,info);triangles[i]+=meshes[i].triangles}
  moduleStats.push({id:row.id,material:row.material,solver:p.solver,triangles:meshes.map(m=>m.triangles),collision:meshes[0].bounds,collider:(row.shape??'box')!=='box'?'mesh':'box',center:row.center,rotation:row.rotation});
 }
 // Symmetric bounded adjacency is required by both thermal runtimes.
 applyFireLinks(rows,nodes);
 const lodRows=[];for(let i=0;i<builders.length;i++){const bytes=builders[i].finish(),path=i?'lod'+i+'.glb':'current.glb',sha=await sha256(bytes);files.set(path,bytes);lodRows.push({path,sha256:sha,bytes:bytes.length,triangles:triangles[i],minDistance:[0,18,42][i]})}
 const zones=utilityZones??(sectionRows||composition?[]:standaloneZones(s.type,rows));
 if(zones.length)manifest.utilityZones=zones;
 manifest.mechanisms=rows.filter(r=>r.motion).map(r=>({id:r.id,...r.motion}));
 manifest.current=lodRows[0];manifest.lods=lodRows;
 const profile={version:1,kind:'structure-support',kitRevision,manifestSha256:manifest.current.sha256,damagedCapacity:.55,nodes};
 // Tune fictional support capacity to the authored intact load; damage still removes capacity and paths.
 const graph=validateSupport(manifest,profile),loads=collapse(graph,initialHealth(graph,.5),.5);
 if(loads.broken.length){for(const n of nodes)n.capacity=Math.max(n.capacity,nodes.reduce((a,b)=>a+b.weight,0)*2)}
 const finalGraph=validateSupport(manifest,profile),intact=collapse(finalGraph,initialHealth(finalGraph,.5),.5);
 if(intact.broken.length)throw Error('Unstable authored assembly');
 for(const n of nodes)n.capacity=Math.max(n.weight*2,(intact.loads[n.id]??n.weight)*reserve);
 const asset={id:s.id,license,category:s.category,modules:moduleStats,lods:lodRows,scope:'Live fracture source is current GLB; legacy fallback states are approximate, not the production fracture path. Round modules use surface collisions; all LODs are render only.'};
 if(triangles[0]>20000||lods&&!(triangles[0]>=triangles[1]&&triangles[1]>=triangles[2]))throw Error('Assembly triangle budget '+triangles.join('/'));
 for(const [name,obj] of [['manifest.json',manifest],['support.json',profile],['asset.json',asset]])files.set(name,encode(obj));
 return {manifest,profile,asset,files,triangles,rows};
}
