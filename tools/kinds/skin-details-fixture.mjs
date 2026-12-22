// Add one detailed kit per region to a skin-fixture project, for
// verify-details.gd. Usage: skin-details-fixture.mjs LAB [region ...]
import {writeFile,mkdir,cp} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {analyze} from '../../src/kinds/structure/production/architecture/skin/analyze.js';
import {proposal,detailing} from '../../src/kinds/structure/production/architecture/skin/generator.js';
import {profileIds} from '../../src/kinds/structure/production/architecture/skin/profiles.js';
import {SURFACES,paintSurface} from '../../src/kinds/structure/production/architecture/surfaces/library.js';
import {png} from './paint-surfaces.mjs';
import {readSource} from './skin-input.mjs';
import {batch} from './skin-buildings.mjs';
if(!process.argv[2])throw Error('Name a project made by skin-fixture.mjs');
const lab=resolve(process.argv[2]),models=join(lab,'models'),work=join(models,'details-work'),regions=process.argv.length>3?process.argv.slice(3):profileIds;
await mkdir(work);await cp(join(models,'house.glb'),join(work,'house.glb'));
const {bytes,dependencies}=await readSource(join(work,'house.glb')),scan=await analyze(bytes);
const jobs=regions.map(region=>({source:'house.glb',dependencies,review:{...detailing(scan,proposal(scan,'house_93',region)).review,
 owner:'Original MAZAT procedural architecture',license:'CC0-1.0',approved:true,replaceOpenings:true}}));
const plan=join(work,'plan.json');await writeFile(plan,JSON.stringify({version:1,jobs},null,2));
for(const r of await batch(plan,join(work,'result'))){
 if(r.status!=='built')throw Error(r.region+': '+r.message);
 await cp(join(work,'result',r.key),join(models,'detail_'+r.region),{recursive:true});
}
// The pictures the kits name, once per project. Godot loads them at run time.
const pictures=join(lab,'addons/mazat_structures/surfaces');await mkdir(pictures,{recursive:true});await writeFile(join(pictures,'.gdignore'),'');
for(const id of Object.keys(SURFACES)){const s=paintSurface(id,512);await writeFile(join(pictures,id+'.png'),png(512,s.albedo));await writeFile(join(pictures,id+'_n.png'),png(512,s.normal))}
await cp(fileURLToPath(new URL('verify-details.gd',import.meta.url)),join(lab,'verify-details.gd'));
