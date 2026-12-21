import {interiorPlan} from './interior.js';
import {material} from './materials.js';
import {architectureGlb} from '../advanced/architecture-mesh.js';
import {StaticBuilder} from '../glb.js';
import {sha256} from '../hash.js';
import {validateSupport,collapse,initialHealth} from '../advanced/support-graph.js';
// Runtime-generated closed box pieces; state GLBs are bounded legacy fallback only.
export async function buildInteriorKit(options={}){
 const rows=interiorPlan(options),files=new Map(),palette={mat_ext:'#b96c54',mat_int:'#e8dfd1',mat_trim:'#986743',mat_glass:'#87bece'};
 const kitRevision=await sha256(new TextEncoder().encode(JSON.stringify(rows)));
 const manifest={version:1,kind:'structure',name:'Modular interior',kit:'production_interior',kitRevision,palette,damagedAt:.5,pieces:[],assets:{}};
 const nodes=[],builder=new StaticBuilder(palette,{kind:'structure',schemaVersion:1,name:manifest.name});
 for(const row of rows){
  const slot=row.gameMaterial==='glass'?'mat_glass':row.gameMaterial==='brick'?'mat_ext':row.gameMaterial==='wood'?'mat_trim':'mat_int',shape={id:'solid_00',center:[0,0,0],size:row.size,material:slot,mat:slot,role:'static'},states={};
  for(const state of ['intact','damaged','fractured']){
   let parts=[shape];
   if(state==='damaged')parts=[{...shape,size:row.size.map(v=>v*.94)}];
   if(state==='fractured'){const axis=row.size.indexOf(Math.max(...row.size));parts=[-1,1].map((sign,i)=>({...shape,id:'chunk_0'+i,role:'chunk',center:row.size.map((v,j)=>j===axis?sign*v*.25:0),size:row.size.map((v,j)=>j===axis?v*.49:v)}))}
   const bytes=architectureGlb(row.id,state,parts),digest=await sha256(bytes),path='states/'+digest+'.glb';
   files.set(path,bytes);states[state]={path,sha256:digest,sourceSha256:digest,bytes:bytes.length,colliders:state==='fractured'?[]:parts.map(({id,size,center,material})=>({id,size,center,material})),chunks:state==='fractured'?parts.map(({id,size,center,material})=>({id,size,center,material})):[]};
   if(state==='intact')builder.add(digest,bytes,{translation:row.center,rotation:[0,0,0,1]},{kind:'structure',pieceId:row.id,piece:row.id,state,maxHealth:100});
  }
  manifest.assets[row.id]={license:{author:'Original MAZAT procedural geometry',license:'CC0-1.0',source:'interior-kit.js'},states};
  manifest.pieces.push({pieceId:row.id,piece:row.id,state:'intact',maxHealth:100,translation:row.center,rotation:[0,0,0,1]});
  nodes.push({id:row.id,material:material(row.gameMaterial).solver,gameMaterial:row.gameMaterial,weight:1,capacity:row.id==='floor'?100:20,foundation:row.supports.length===0,supports:row.supports.map(id=>({id,share:1}))});
 }
 const bytes=builder.finish();files.set('current.glb',bytes);manifest.current={path:'current.glb',sha256:await sha256(bytes),bytes:bytes.length};
 const profile={version:1,kind:'structure-support',kitRevision,manifestSha256:manifest.current.sha256,damagedCapacity:.55,nodes};
 const graph=validateSupport(manifest,profile);if(collapse(graph,initialHealth(graph,.5),.5).broken.length)throw Error('Initial interior support state invalid');
 for(const [name,data] of [['manifest.json',manifest],['support.json',profile]])files.set(name,new TextEncoder().encode(JSON.stringify(data,null,2)));
 return {manifest,profile,files,triangles:rows.length*12};
}
