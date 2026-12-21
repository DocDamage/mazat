import {readRegions,assetPath} from './region-files.mjs';
// Copies verified asset kits to a NEW folder; source is immutable and no user project files overwritten.
// Usage: node install-construction.mjs GENERATED_CONSTRUCTION NEW_DEST [id substring]
import {mkdir,readFile,writeFile,rm,rename,lstat} from 'node:fs/promises';
import {join,resolve,dirname} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
const [source,destination,filter='']=process.argv.slice(2);if(!source||!destination)throw Error('Source and new destination required');
const src=resolve(source),dest=resolve(destination),stage=dest+'.partial-'+randomUUID(),index=JSON.parse(await readFile(join(src,'index.json')));
if(index.kind!=='mazat-architecture-library')throw Error('Expected generated construction library');
try{await lstat(dest);throw Error('Destination exists; choose a new folder')}catch(e){if(e.code!=='ENOENT')throw e}
const rows=index.assets.filter(r=>r.id.includes(filter));if(!rows.length)throw Error('No matching assets');await mkdir(stage,{recursive:false});
try{
 for(const r of rows){
  if(!/^[a-z0-9_-]+$/.test(r.id))throw Error('Unsafe asset id');
  const folder=join(src,r.id),output=join(stage,r.id),{regions,raw}=await readRegions(folder,r);
  for(const region of regions){
   const {manifest}=region;
   const dest=join(output,region.id==='main'?'.':'regions/'+region.id);
  const refs=[...manifest.lods,...Object.values(manifest.assets).flatMap(a=>Object.values(a.states))],seen=new Set();
  for(const ref of refs){
   if(seen.has(ref.path))continue;seen.add(ref.path);
   if(!/^(current|lod[12]|states\/[a-f0-9]{64})\.glb$/.test(ref.path))throw Error('Unsafe GLB path');
   const data=await readFile(join(region.path,assetPath(ref.path)));if(data.length!==ref.bytes||createHash('sha256').update(data).digest('hex')!==ref.sha256)throw Error('Invalid model '+r.id+'/'+ref.path);
   const to=join(dest,ref.path);await mkdir(dirname(to),{recursive:true});await writeFile(to,data,{flag:'wx'});
  }
   for(const [p,b] of region.source)await writeFile(join(dest,p),b,{flag:'wx'});
  }
  if(raw)await writeFile(join(output,'regions.json'),raw,{flag:'wx'});
 }
 await writeFile(join(stage,'index.json'),JSON.stringify({...index,assets:rows},null,2));await writeFile(join(stage,'materials.json'),await readFile(join(src,'materials.json')));await rename(stage,dest);
 console.log('Installed',rows.length,'verified construction kits into',dest);
}catch(e){await rm(stage,{recursive:true,force:true});throw e}
