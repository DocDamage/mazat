import {optimizeBuilding} from '../../../src/kinds/structure/advanced/triangle-budget.js';
import {readFile,writeFile,mkdir,cp} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {generateBuilding} from '../../../src/kinds/structure/advanced/generate-building.js';
import {buildStructureKit} from '../../../src/kinds/structure/build.js';
const [out,style='arcade',width='4',depth='3',levels='2',seed='42',plan='solid',lib='generated-architecture/library']=process.argv.slice(2);
if(!out||!['solid','court'].includes(plan))throw Error('NEW_DIRECTORY [style width depth levels seed solid|court library]');
const index=JSON.parse(await readFile(join(lib,'index.json')));
const {project,profile}=generateBuilding(index,{style,width:+width,depth:+depth,levels:+levels,seed:+seed,courtyard:plan==='court'});
const load=name=>readFile(join(lib,name));
const {manifest,files}=await optimizeBuilding(await buildStructureKit(project,index,load),project,index,buildStructureKit,load,Number(process.env.MAZAT_TRIANGLES??150000));
files.set('support.json',JSON.stringify(profile(manifest),null,2));
files.set('building.structure.json',JSON.stringify(project,null,2));
await mkdir(out);
for(const [name,data] of files){
  const file=join(out,name);await mkdir(dirname(file),{recursive:true});await writeFile(file,data,{flag:'wx'});
}
await cp(new URL('../../../src/integration/godot-structures/',import.meta.url),join(out,'addons/mazat_structures'),{recursive:true});
console.log(project.name,project.pieces.length,'instances');
