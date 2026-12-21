import {stockSelections as selections,BUILDINGS} from '../../../src/kinds/structure/production/architecture/catalog.js';
import {readRegions,assetPath} from './region-files.mjs';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {sha256} from '../../../src/kinds/structure/hash.js';
import {loadAuthoredRoom} from '../../../src/kinds/structure/production/authored-room.js';
import validator from 'gltf-validator';
const dir=resolve(process.argv[2]??'generated-construction'),index=JSON.parse(await readFile(join(dir,'index.json')));
const ids=new Set([...selections()].map(s=>s.id));
if(index.kind!=='mazat-architecture-library'||index.assets.length!==ids.size||index.assets.some(x=>!ids.delete(x.id)))throw Error('Complete architecture index required');
let paths=0,modules=0,assemblies=0,max=[0,0,0];const seen=new Set();
for(const row of index.assets){
 const {regions}=await readRegions(join(dir,row.id),row);
 if(row.category==='buildings'){
  if(!regions[0].manifest.mechanisms.length||regions.length<2)throw Error('Unfitted or inactive '+row.id);
  if(BUILDINGS[row.type][2]>1&&!regions.some(r=>r.id==='lift'&&r.manifest.mechanisms.some(m=>m.id==='floor')))throw Error('Missing moving lift '+row.id);
 }
 for(const {path:root,manifest,profile,asset} of regions){
 const read=async p=>new Uint8Array(await readFile(join(root,assetPath(p))));
 const byId=new Map(profile.nodes.map(n=>[n.id,n]));for(const n of profile.nodes){if(n.fireLinks.length>12||n.fireLinks.some(id=>!byId.get(id)?.fireLinks.includes(n.id)))throw Error('Invalid thermal adjacency '+row.id+'/'+n.id)}
 const local=new Set();
 async function verify(rec){if(local.has(rec.path))return;local.add(rec.path);const bytes=await read(rec.path);paths++;if(bytes.length!==rec.bytes||await sha256(bytes)!==rec.sha256)throw Error('Hash mismatch '+row.id+'/'+rec.path);
  if(!seen.has(rec.sha256)){const result=await validator.validateBytes(bytes,{maxIssues:10});if(result.issues.numErrors)throw Error('GLTF '+row.id+'/'+rec.path+' '+JSON.stringify(result.issues.messages));seen.add(rec.sha256)}return bytes
 }
 for(const [i,l] of manifest.lods.entries()){const bytes=await verify(l);const {room}=await loadAuthoredRoom({...manifest,current:l},{...profile,manifestSha256:l.sha256},bytes);try{if(room.triangleCount!==l.triangles)throw Error('Triangle mismatch');max[i]=Math.max(max[i],l.triangles);assemblies++}finally{room.dispose()}}
 for(const p of Object.values(manifest.assets))for(const state of Object.values(p.states))await verify(state);
 modules+=manifest.pieces.length;
 }
 if(index.assets.indexOf(row)%250===249)console.log('Verified',index.assets.indexOf(row)+1);
}
console.log(JSON.stringify({variants:index.assets.length,paths,uniqueGLBs:seen.size,closedAssemblies:assemblies,modules,max,errors:0}));
