// Use the actual full-district exports, retaining terrain, surrounding roads, walk lines and buildings.
import {cp,writeFile,readFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
const [project,district]=process.argv.slice(2).map(p=>resolve(p));
const json=async p=>JSON.parse(await readFile(p,'utf8'));
assert.equal((await json(join(project,'identity.json'))).length,33);
const tiles=[];
for(const [i,j] of [[3,11],[14,10],[16,12],[24,15],[29,18]]){
 const id='t_'+i+'_'+j;
 const src=join(district,j<=12?'strip-7':'strip-13','town','tiles',id);
 const data=await json(join(src,'tile.json'));
 assert.equal(data.id,id);
 const {regions}=await json(join(src,'regions.json'));
 const pieces=regions.reduce((total,x)=>total+x.modules,0);
 assert.ok(pieces>0&&regions.length<=24);
 if([16,24,29].includes(i))assert.ok(data.walk.length>0);
 await cp(src,join(project,'models',id),{recursive:true,force:false,errorOnExist:true});
 tiles.push({id,regions:regions.length,pieces,walkSegments:data.walk.length});
}
await writeFile(join(project,'tiles.json'),JSON.stringify(tiles,null,2)+'\n',{flag:'wx'});
console.table(tiles);
