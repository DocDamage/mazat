// Optional explicit upgrade of V5 creature assets. Refuse any custom or missing
// library files, no extra dependency and no library-lock modification.
import {readFile,writeFile,lstat,rename,unlink} from 'node:fs/promises';
import {resolve,join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash,randomUUID} from 'node:crypto';
import {inspectGlb} from '../../src/creatures/three/asset.js';
const args=process.argv.slice(2).filter(x=>x!=='--apply'),apply=process.argv.includes('--apply');
if(!args[0])throw Error('Usage: node install-proxy-assets.mjs <mazat> [kitRoot] [--apply]');
const kit=resolve(args[1]??resolve(dirname(fileURLToPath(import.meta.url)),'../..')),root=resolve(args[0]),dest=join(root,'public/library/creatures');
if(JSON.parse(await readFile(join(root,'package.json'),'utf8')).name!=='mazat')throw Error('Not MAZAT');
const file=join(dest,'index.json'),index=JSON.parse(await readFile(file,'utf8'));
if(index.version!==1||!Array.isArray(index.creatures))throw Error('Unsupported index');
const sha=x=>createHash('sha256').update(x).digest('hex'),changes=[];
for(const id of ['horse','dragon','griffin','riverdrake','wolf']){
 const rel=id+'/'+id+'.glb',mf=id+'/'+id+'.creature.json',record=index.creatures.find(x=>x.id===id);
 if(!record||record.glb!==rel||record.manifest!==mf)throw Error(id+': missing or custom catalog record');
 const original=await readFile(join(kit,'creature-assets',rel)),candidate=await readFile(join(kit,'proxy-creatures',rel)),actual=await readFile(join(dest,rel));
 const manifest=await readFile(join(dest,mf)),sourceManifest=await readFile(join(kit,'creature-assets',mf));
 if(!manifest.equals(sourceManifest)||record.sha256!==sha(actual)||record.bytes!==actual.length)throw Error(id+': custom manifest or invalid catalog hash');
 if(!actual.equals(original)&&!actual.equals(candidate))throw Error(id+': refusing modified source GLB');
 const j=inspectGlb(candidate);if(!j.nodes.some(n=>n.extras?.mazatCollision?.colliderOnly))throw Error(id+': missing proxy tag');
 if(!actual.equals(candidate))changes.push({path:join(dest,rel),data:candidate});
 record.sha256=sha(candidate);record.bytes=candidate.length;
}
const updated=Buffer.from(JSON.stringify(index,null,2)+'\n'),old=await readFile(file);
if(!updated.equals(old))changes.push({path:file,data:updated});
console.log(JSON.stringify({apply,changes:changes.map(x=>x.path),warning:'Review proxy coverage first; update library lock and run project tests after applying'},null,2));
if(apply){
 const staged=[];
 try{
  for(const {path,data} of changes){
   const stat=await lstat(path);if(!stat.isFile()||stat.isSymbolicLink())throw Error('Not a regular file: '+path);
   const temp=path+'.'+randomUUID()+'.tmp';await writeFile(temp,data,{flag:'wx'});staged.push({path,temp});
  }
  for(const {path,temp} of staged)await rename(temp,path);
 }finally{for(const {temp} of staged)await unlink(temp).catch(()=>{})}
}
