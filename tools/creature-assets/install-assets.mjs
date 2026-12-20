/** Explicit, guarded runtime asset install; no .blend files, no library lock modification. */
import {readFile,writeFile,mkdir,copyFile,readdir,lstat} from 'node:fs/promises';
import {resolve,join,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {validateManifest} from '../../src/creatures/manifest.js';
import {inspectGlb} from '../../src/creatures/three/asset.js';
const kit=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const args=process.argv.slice(2).filter(x=>x!=='--apply');
if(!args.length)throw Error('Usage: node install-assets.mjs <mazat-root> [asset-source-dir] [--apply]');
const target=resolve(args[0]),source=resolve(args[1]??join(kit,'creature-assets'));
const pkg=JSON.parse(await readFile(join(target,'package.json'),'utf8'));
if(pkg.name!=='mazat')throw Error('Not the MAZAT project');
const dest=join(target,'public/library/creatures');
const ids=(await readdir(source,{withFileTypes:true})).filter(x=>x.isDirectory()).map(x=>x.name).sort();
const changes=[],records=[];
for(const id of ids){
 if(!/^[a-zA-Z0-9_-]{1,80}$/.test(id))throw Error('Invalid creature directory');
 const manifestName=id+'/'+id+'.creature.json',glbName=id+'/'+id+'.glb';
 const manifest=await readFile(join(source,manifestName)),glb=await readFile(join(source,glbName));
 const m=validateManifest(JSON.parse(manifest));if(m.id!==id)throw Error('Wrong manifest ID');
 inspectGlb(glb);
 records.push({id,name:m.name,manifest:manifestName,glb:glbName,bytes:glb.length,sha256:createHash('sha256').update(glb).digest('hex')});
 changes.push([manifestName,manifest],[glbName,glb]);
}
if(!records.length)throw Error('No creatures');
changes.push(['index.json',Buffer.from(JSON.stringify({version:1,creatures:records},null,2)+'\n')]);
const pending=[];
for(const [path,data] of changes){
 const file=join(dest,path);
 try{const s=await lstat(file);if(!s.isFile()||s.isSymbolicLink()||!(await readFile(file)).equals(data))throw Error('Refusing conflicting asset '+path)}
 catch(e){if(e.code!=='ENOENT')throw e;pending.push([file,data])}
}
console.log(JSON.stringify({apply:process.argv.includes('--apply'),destination:dest,assets:records.map(r=>r.id),newFiles:pending.map(([p])=>p)},null,2));
if(process.argv.includes('--apply')){
 for(const [f,b] of pending){await mkdir(dirname(f),{recursive:true});await writeFile(f,b,{flag:'wx'})}
 console.log('Review assets and run node tools/library-lock.mjs --update from MAZAT root, then npm run library:check.');
}
