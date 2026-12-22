import {mkdir,writeFile,cp} from 'node:fs/promises';
import {resolve,join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {selection,GROUPS,BUILDINGS,tallSelections} from '../../src/kinds/structure/production/architecture/catalog.js';
import {ROADS} from '../../src/kinds/structure/production/architecture/roads.js';
import {PLANTS} from '../../src/kinds/structure/production/architecture/plants.js';
import {TERRAIN,WATER} from '../../src/kinds/structure/production/architecture/landscape.js';
import {buildRegionalKit} from '../../src/kinds/structure/production/architecture/regions.js';
import {coatDistrict} from '../../src/kinds/structure/production/architecture/skin/finish/district.js';
import {reviewGLB} from '../../src/kinds/structure/production/architecture/skin/finish/review.js';
import {validateBytes} from 'gltf-validator';
import {godotRuntimeFiles} from './godot-runtime-files.mjs';
const root=resolve(process.argv[2]||'district-review'),out=join(root,'models'),report=[];
await mkdir(root);await mkdir(out);await writeFile(join(out,'.gdignore'),'');
const cases=Object.keys({...BUILDINGS,...ROADS,...PLANTS,...TERRAIN,...WATER,...Object.assign({},...Object.values(GROUPS))});
const types=cases.map(t=>selection(t)).concat([...tallSelections()]);
for(const s of types){
 const name=s.type+(s.storeys?'-'+s.storeys:'');
 if(s.type==='intersection')s.building={kind:'cross',road:'main_street',crosswalks:true};
 if(s.type==='main_street')s.building={path:[[-13,0],[0,0],[12,5]],sides:'both'};
 const k=coatDistrict(await buildRegionalKit(s,{legacy:false}));
 const bytes=await reviewGLB(k);
 const {issues}=await validateBytes(bytes,{maxIssues:24});
 if(issues.numErrors)throw Error(name+': '+JSON.stringify(issues.messages));
 await writeFile(join(out,name+'.glb'),bytes);
 report.push({name,category:s.category,triangles:k.triangles[0],bytes:bytes.length,
  errors:issues.numErrors,warnings:issues.numWarnings,maps:[...k.files.keys()].filter(f=>f.startsWith('district/'))});
}
const entries=[
 {...selection('main_street'),position:[0,0,0],rotation:0,options:{path:[[-10,0],[10,0]],sides:'both'}},
 {...selection('streetlight'),position:[-3,.24,6.4],rotation:0,options:{}},
 {...selection('maple'),position:[5,.24,7],rotation:0,options:{seed:101,season:'summer'}}
];
const live=coatDistrict(await buildRegionalKit(entries[0],{composition:entries,legacy:true}));
for(const [name,b] of live.files){
 const file=join(out,'live',name);await mkdir(dirname(file),{recursive:true});await writeFile(file,b);
}
const rt=await godotRuntimeFiles(fileURLToPath(new URL('../../src/integration/godot-structures/',import.meta.url)));
for(const [name,b] of rt){
 const file=join(root,name);await mkdir(dirname(file),{recursive:true});await writeFile(file,b);
}
await cp(fileURLToPath(new URL('verify-district.gd',import.meta.url)),join(root,'verify-district.gd'));
await writeFile(join(root,'project.godot'),'config_version=5\n[application]\nconfig/name="MAZAT district"\n');
await writeFile(join(root,'gallery.json'),JSON.stringify(report,null,2)+'\n');
console.log(report.length,'validated visual GLBs,',report.reduce((v,r)=>v+r.warnings,0),'warnings');
