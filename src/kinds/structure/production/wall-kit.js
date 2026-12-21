import {wallSelection,wallPlan} from './wall-catalog.js';
import {wallMesh} from './wall-mesh.js';
import {StaticBuilder,linearColor} from '../glb.js';
import {architectureGlb} from '../advanced/architecture-mesh.js';
import {readGlb,packGlb} from '../static-container.js';
import {sha256} from '../hash.js';
import {material} from './materials.js';
import {validateSupport,collapse,initialHealth} from '../advanced/support-graph.js';
const encode=x=>new TextEncoder().encode(JSON.stringify(x,null,2));
const metadata={author:'Original MAZAT procedural wall geometry',license:'CC0-1.0',source:'wall-catalog.js + wall-mesh.js'};
const info=(r,s,health)=>({kind:'structure',pieceId:r.id,piece:r.id,state:s,maxHealth:health});
const transform=r=>({translation:r.center,rotation:[0,0,0,1]});
function legacyFragments(row,palette){
 const [w,h,d]=row.size,slot=row.material==='glass'?'mat_glass':row.pattern==='plain'?'mat_trim':'mat_ext';
 const parts=[[-1,-1],[1,-1],[-1,1],[1,1]].map(([x,y],i)=>({id:'chunk_'+i,center:[x*w*.25,y*h*.25,0],size:[w*.493,h*.493,d*.98],material:slot,mat:slot,role:'chunk'}));
 const {doc,binary}=readGlb(architectureGlb(row.id,'fractured',parts));
 for(const m of doc.materials){m.pbrMetallicRoughness.baseColorFactor=[...linearColor(palette[m.name]),m.name==='mat_glass'?.32:1];if(row.material==='steel'){m.pbrMetallicRoughness.metallicFactor=.72;m.pbrMetallicRoughness.roughnessFactor=.38}}
 return {bytes:packGlb(doc,[binary],binary.length),parts};
}
export async function buildWallKit(options,{legacy=true,lods=true}={}){
 const s=wallSelection(options.family,options.style,options.size,options.form),rows=wallPlan(s),files=new Map();
 const kitRevision=await sha256(encode({version:1,s,rows}));
 const manifest={version:1,kind:'structure',name:s.label,kit:'production_walls',kitRevision,palette:s.palette,damagedAt:.5,pieces:[],assets:{},wall:{id:s.id,dimensions:[s.width,s.height,s.depth],family:s.family,style:s.style,size:s.size,form:s.form}};
 const builders=Array.from({length:lods?3:1},()=>new StaticBuilder(s.palette,{kind:'structure',schemaVersion:1,name:s.label}));
 const nodes=[],triangles=[0,0,0],moduleStats=[];
 async function state(bytes,colliders,chunks,solver){const digest=await sha256(bytes),path='states/'+digest+'.glb';files.set(path,bytes);return {path,sha256:digest,sourceSha256:digest,bytes:bytes.length,colliders,chunks,solverMaterial:solver}}
 for(const row of rows){
  const p=material(row.material),area=row.size[0]*row.size[1],health=Math.round((row.material==='steel'&&s.family==='glass'?100:s.health)*Math.max(.45,Math.min(1.35,area/2.5)));
  const states={},near=wallMesh(row,s.palette),bounds=near.bounds,collider={id:'solid',center:[0,0,0],size:bounds,material:p.solver};
  const weight=Math.max(.1,s.weight*area/3),capacity=weight*6+12;
  states.intact=await state(near.bytes,[collider],[],p.solver);
  if(legacy){
   const damaged=wallMesh(row,s.palette,{state:'damaged'});states.damaged=await state(damaged.bytes,[collider],[],p.solver);
   const f=legacyFragments(row,s.palette);states.fractured=await state(f.bytes,[],f.parts.map(({id,size,center})=>({id,size,center,material:p.solver})),p.solver);
  }
  manifest.assets[row.id]={license:metadata,states};
  manifest.pieces.push({...info(row,'intact',health),...transform(row)});
  nodes.push({id:row.id,gameMaterial:row.material,material:p.solver,weight,capacity,foundation:row.supports.length===0,supports:row.supports.map(id=>({id,share:1})),fireLinks:row.fireLinks});
  const counts=[];
  for(let i=0;i<builders.length;i++){
   const mesh=i===0?near:wallMesh(row,s.palette,{lod:i});const digest=i===0?states.intact.sha256:await sha256(mesh.bytes);
   builders[i].add(digest,mesh.bytes,transform(row),info(row,'intact',health));triangles[i]+=mesh.triangles;counts.push(mesh.triangles);
  }
  if(near.triangles>900)throw Error('Wall module exceeds triangle cap: '+row.id);
  moduleStats.push({id:row.id,material:row.material,solver:p.solver,triangles:counts,collision:bounds,center:row.center});
 }
 const lodRows=[];
 for(let i=0;i<builders.length;i++){
  const bytes=builders[i].finish(),path=i===0?'current.glb':'lod'+i+'.glb',digest=await sha256(bytes);files.set(path,bytes);
  lodRows.push({path,sha256:digest,bytes:bytes.length,triangles:triangles[i],minDistance:[0,18,42][i]});
 }
 manifest.current=lodRows[0];manifest.lods=lodRows;
 const profile={version:1,kind:'structure-support',kitRevision,manifestSha256:manifest.current.sha256,damagedCapacity:.55,nodes};
 const graph=validateSupport(manifest,profile);if(collapse(graph,initialHealth(graph,.5),.5).broken.length)throw Error('Invalid initial support');
 if(triangles[0]>5000||lods&&(triangles[1]>triangles[0]||triangles[2]>triangles[1]))throw Error('Wall assembly triangle cap');
 const asset={id:s.id,license:metadata,dimensions:manifest.wall.dimensions,modules:moduleStats,lods:lodRows,scope:'LOD1/LOD2 are render-only; full closed LOD0 is the fracture source. Colliders are per-module bounding boxes; runtime fragments use existing adaptive convex debris.'};
 for(const [name,obj] of [['manifest.json',manifest],['support.json',profile],['asset.json',asset]])files.set(name,encode(obj));
 return {manifest,profile,asset,files,triangles};
}
