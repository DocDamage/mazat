import {mkdir,writeFile,cp} from 'node:fs/promises';
import {resolve,join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildArchitectureKit} from '../../src/kinds/structure/production/architecture/kit.js';
import {selection} from '../../src/kinds/structure/production/architecture/catalog.js';
import {analyze} from '../../src/kinds/structure/production/architecture/skin/analyze.js';
import {proposal} from '../../src/kinds/structure/production/architecture/skin/generator.js';
import {readSource} from './skin-input.mjs';
import {batch} from './skin-buildings.mjs';
import {godotRuntimeFiles} from './godot-runtime-files.mjs';
const path=resolve(process.argv[2]||'skin-fixture'),models=join(path,'models');
await mkdir(path);await mkdir(models);
const source='house.glb',file=join(models,source);
const k=await buildArchitectureKit(selection('house','modern'),{legacy:false});
await writeFile(file,k.files.get('current.glb'));
const {bytes,dependencies}=await readSource(file),scan=await analyze(bytes);
if(scan.triangles!==4916||scan.suggestion.front!==2||scan.suggestion.floors!==2||
 JSON.stringify(scan.suggestion.outline)!=='[[-4,-3.5],[4,-3.5],[4,3.5],[-4,3.5]]')throw Error('Review changed fixture');
const jobs=['colonial','craftsman','medieval_european'].map(region=>({source,dependencies,
 review:{...proposal(scan,'house_93',region),owner:'Original MAZAT procedural architecture',license:'CC0-1.0',
  ...(process.argv.includes('--paint')?{artPass:'painted-v1'}:{}),approved:true,replaceOpenings:true}}));
const plan=join(models,'plan.json'),out=join(models,'result');
await writeFile(plan,JSON.stringify({version:1,jobs},null,2));
const rows=await batch(plan,out);
if(rows.some(r=>r.status!=='built'))throw Error('Fixture generation failed');
for(const r of rows)await cp(join(out,r.key),join(models,r.region),{recursive:true});
await writeFile(join(models,'.gdignore'),'');
await writeFile(join(path,'project.godot'),'config_version=5\n[application]\nconfig/name="MAZAT skin checks"\n');
const runtime=await godotRuntimeFiles(fileURLToPath(new URL('../../src/integration/godot-structures/',import.meta.url)));
for(const [name,data] of runtime){
 const dest=join(path,name);await mkdir(dirname(dest),{recursive:true});await writeFile(dest,data);
}
await cp(fileURLToPath(new URL('verify-skin.gd',import.meta.url)),join(path,'verify-skin.gd'));
if(process.argv.includes('--paint'))await cp(fileURLToPath(new URL('verify-finish.gd',import.meta.url)),join(path,'verify-finish.gd'));
