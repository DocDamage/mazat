import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';
import {stockSelections as selections,materialLibrary} from '../../../src/kinds/structure/production/architecture/catalog.js';
import {buildRegionalKit} from '../../../src/kinds/structure/production/architecture/regions.js';
const [output,filter]=process.argv.slice(2);
if(!output)throw Error('Usage: node build-architecture.mjs NEW_DIRECTORY [id substring]');
const root=resolve(output),assets=[],catalog=[...selections()].filter(s=>!filter||s.id.includes(filter));
if(!catalog.length||new Set(catalog.map(r=>r.id)).size!==catalog.length)throw Error('Empty or duplicate architecture inventory');
await mkdir(root);
for(const s of catalog){
 const k=await buildRegionalKit(s);
 const dir=join(root,s.id),dirs=new Set();
 for(const path of k.files.keys())dirs.add(dirname(join(dir,path)));
 await Promise.all([...dirs].map(d=>mkdir(d,{recursive:true})));
 const files=[...k.files];
 for(let i=0;i<files.length;i+=12){
  await Promise.all(files.slice(i,i+12).map(([path,bytes])=>writeFile(join(dir,path),bytes,{flag:'wx'})));
 }
 assets.push({...s,modules:k.rows.length,lods:k.asset.lods,manifest:s.id+'/manifest.json',support:s.id+'/support.json',
  totalModules:k.allRows?.length??k.rows.length,totalTriangles:k.triangles,
  drives:(k.sections??[{kit:k}]).reduce((n,{kit})=>n+new Set(kit.manifest.mechanisms.map(x=>x.group)).size,0),
  ...(k.sections?{regionIndex:s.id+'/regions.json',regions:k.sections.length}:{})});
 if(assets.length%100===0)console.log('Generated',assets.length);
}
await writeFile(join(root,'index.json'),JSON.stringify({version:1,kind:'mazat-architecture-library',assets},null,2),{flag:'wx'});
await writeFile(join(root,'materials.json'),JSON.stringify(materialLibrary(),null,2),{flag:'wx'});
const buildings=assets.filter(a=>a.category==='buildings');
console.log(JSON.stringify({variants:assets.length,types:new Set(assets.map(a=>a.type)).size,buildings:buildings.length,
 withDrives:buildings.filter(a=>a.drives).length,modules:assets.reduce((n,a)=>n+a.totalModules,0),
 maximum:[0,1,2].map(i=>Math.max(...assets.map(a=>a.totalTriangles[i]))),materialPresets:materialLibrary().length}));
