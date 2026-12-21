import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {sha256} from '../../../src/kinds/structure/hash.js';
import {readStatic} from '../../../src/kinds/structure/glb.js';
import {loadAuthoredRoom} from '../../../src/kinds/structure/production/authored-room.js';
import validator from 'gltf-validator';
const dir=resolve(process.argv[2]??'generated-walls'),index=JSON.parse(await readFile(join(dir,'index.json')));
if(index.kind!=='mazat-wall-library'||index.assets.length!==216)throw Error('Expected full 216 wall variants');
let files=0,modules=0,validated=0,max=[0,0,0],total=[0,0,0];
for(const row of index.assets){
 const root=join(dir,row.id),read=async p=>new Uint8Array(await readFile(join(root,p))),parse=async p=>JSON.parse(await readFile(join(root,p)));
 const manifest=await parse('manifest.json'),support=await parse('support.json'),asset=await parse('asset.json');
 if(manifest.wall.id!==row.id||asset.id!==row.id||manifest.pieces.length!==row.modules)throw Error('Catalog mismatch '+row.id);
 const checked=new Set();
 async function verify(rec,standard=false){
  if(checked.has(rec.path))return;checked.add(rec.path);const bytes=await read(rec.path);
  if(bytes.length!==rec.bytes||await sha256(bytes)!==rec.sha256)throw Error('Hash mismatch '+row.id+'/'+rec.path);
  readStatic(bytes);files++;
  if(standard){const result=await validator.validateBytes(bytes,{maxIssues:30});if(result.issues.numErrors)throw Error('glTF validation failed '+row.id+'/'+rec.path+' '+JSON.stringify(result.issues.messages));validated++}
  return bytes;
 }
 for(let i=0;i<3;i++){
  const l=manifest.lods[i],bytes=await verify(l,true),source={...manifest,current:l},profile={...support,manifestSha256:l.sha256};
  const {room}=await loadAuthoredRoom(source,profile,bytes);try{if(room.triangleCount!==l.triangles)throw Error('LOD count mismatch '+row.id);max[i]=Math.max(max[i],l.triangles);total[i]+=l.triangles}finally{room.dispose()}
 }
 for(const p of Object.values(manifest.assets))for(const state of Object.values(p.states))await verify(state,true);
 modules+=manifest.pieces.length;
}
console.log(JSON.stringify({variants:index.assets.length,modules,glbFiles:files,strictGltfValidated:validated,maxTriangles:max,totalTriangles:total,errors:0},null,2));
