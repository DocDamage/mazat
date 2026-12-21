import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';
import {wallSelections} from '../../../src/kinds/structure/production/wall-catalog.js';
import {buildWallKit} from '../../../src/kinds/structure/production/wall-kit.js';
const [output,filter]=process.argv.slice(2);if(!output)throw Error('Usage: node build-walls.mjs NEW_DIRECTORY [family/style/size/form substring]');
const root=resolve(output),catalog=[];await mkdir(root,{recursive:false});
for(const s of wallSelections()){
 if(filter&&!s.id.includes(filter))continue;
 const k=await buildWallKit(s),dir=join(root,s.id);
 for(const [path,bytes] of k.files){const target=join(dir,path);await mkdir(dirname(target),{recursive:true});await writeFile(target,bytes,{flag:'wx'})}
 catalog.push({id:s.id,label:s.label,family:s.family,style:s.style,size:s.size,form:s.form,dimensions:k.asset.dimensions,modules:k.asset.modules.length,lods:k.asset.lods,manifest:s.id+'/manifest.json',support:s.id+'/support.json'});
}
if(!catalog.length)throw Error('No matching wall selections');
await writeFile(join(root,'index.json'),JSON.stringify({version:1,kind:'mazat-wall-library',assets:catalog},null,2),{flag:'wx'});
console.log(JSON.stringify({variants:catalog.length,modules:catalog.reduce((n,r)=>n+r.modules,0),maxNearTriangles:Math.max(...catalog.map(r=>r.lods[0].triangles)),maxLODs:[0,1,2].map(i=>Math.max(...catalog.map(r=>r.lods[i].triangles)))},null,2));
