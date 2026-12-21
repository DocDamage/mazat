import {join} from 'node:path';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const digest=b=>createHash('sha256').update(b).digest('hex');
const names=['manifest.json','support.json','asset.json'];
export async function readRegions(folder,row){
 const regions=[],byName=new Map();
 if(!/^[a-z0-9_-]+$/.test(row.id))throw Error('Unsafe kit ID');
 let raw=null,index={regions:[{id:'main',path:'.',links:[]}]};
 if(row.regionIndex){
  if(row.regionIndex!==row.id+'/regions.json')throw Error('Unexpected regional index');
  raw=await readFile(join(folder,'regions.json'));index=JSON.parse(raw);
  if(index.version!==1||!Array.isArray(index.regions)||index.regions.length!==row.regions||!row.regions||row.regions>24)throw Error('Invalid region count');
 }
 for(const [i,r] of index.regions.entries()){
  if(typeof r.id!=='string'||!/^[a-z][a-z0-9_]{0,28}$/.test(r.id)||byName.has(r.id)||
    (i===0?r.id!=='main'||r.path!=='.':r.path!=='regions/'+r.id))throw Error('Unsafe region path');
  const path=join(folder,r.path),source=await Promise.all(names.map(n=>readFile(join(path,n))));
  if(raw)for(const [j,n] of names.entries())if(digest(source[j])!==r.hashes[n])throw Error('Region metadata mismatch '+n);
  const [manifest,profile,asset]=source.map(b=>JSON.parse(b));
  const ids=new Set(manifest.pieces.map(p=>p.pieceId));
  if(manifest.architecture.id!==row.id||asset.id!==row.id||ids.size!==manifest.pieces.length||
    ids.size>96||ids.size!==(r.modules??row.modules))throw Error('Invalid region manifest '+row.id);
  for(const {id,source,region} of r.links)if(!ids.has(id)||!byName.get(region??'main')?.has(source))throw Error('Broken region edge');
  byName.set(r.id,ids);
  regions.push({...r,path,manifest,profile,asset,source:new Map(names.map((n,i)=>[n,source[i]]))});
 }
 if(regions.reduce((n,r)=>n+r.manifest.pieces.length,0)!==(row.totalModules??row.modules))throw Error('Assembly module mismatch');
 return {regions,raw};
}
export function assetPath(value){
 if(typeof value!=='string'||!/^(current|lod[12]|states\/[a-f0-9]{64})\.glb$/.test(value))throw Error('Invalid asset path');
 return value;
}
