// Add reviewed-opening and interior-wall kits to a skin-fixture project, for
// verify-openings.gd, verify-rooms.gd and verify-services.gd. Usage: skin-rooms-fixture.mjs LAB
import {writeFile,mkdir,cp} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {analyze} from '../../src/kinds/structure/production/architecture/skin/analyze.js';
import {proposal,preserving,furnishing} from '../../src/kinds/structure/production/architecture/skin/generator.js';
import {openingOverlay} from '../../src/kinds/structure/production/architecture/skin/openings.js';
import {readSource} from './skin-input.mjs';
import {batch} from './skin-buildings.mjs';
if(!process.argv[2])throw Error('Name a project made by skin-fixture.mjs');
const lab=resolve(process.argv[2]),models=join(lab,'models'),work=join(models,'rooms-work');
await mkdir(work);await cp(join(models,'house.glb'),join(work,'house.glb'));
const {bytes,dependencies}=await readSource(join(work,'house.glb')),scan=await analyze(bytes);
const base=region=>({...proposal(scan,'house_93',region),owner:'Original MAZAT procedural architecture',license:'CC0-1.0',approved:true});
const walls=(a,b)=>[{id:'study',edge:1,floor:0,offset:a,door:{from:3,to:4}},{id:'bedroom',edge:1,floor:1,offset:b,door:{from:3,to:4}}];
async function run(name,reviews){
 const plan=join(work,name+'.json');
 await writeFile(plan,JSON.stringify({version:1,jobs:reviews.map(review=>({source:'house.glb',dependencies,review}))},null,2));
 for(const r of await batch(plan,join(work,name))){
  if(r.status!=='built')throw Error(r.region+': '+r.message);
  await cp(join(work,name,r.key),join(models,name+'_'+r.region),{recursive:true});
 }
}
const kept=[];
for(const region of ['colonial','craftsman','medieval_european']){
 const r=preserving(scan,base(region));
 // The rear passage reaches the ceiling, so it is corrected to leave a lintel.
 r.openings=r.openings.map(o=>o.top>2.4?{...o,top:2.4}:o);r.partitions=walls(2.8,2.2);
 kept.push({...r,approved:true,preserveOpenings:true,openingOverlay:(await openingOverlay(scan,r)).revision});
}
await run('open',kept);
await run('rooms',['colonial','craftsman','alpine'].map(region=>({...base(region),replaceOpenings:true,partitions:walls(3.1,3.1)})));
// Furnished homes. The upper doorway gets a real door.
const leaf=walls(3.1,3.1);leaf[1].door={...leaf[1].door,hinge:'from',swing:'toward'};
await run('home',['colonial','craftsman','english_cottage'].map(region=>({...furnishing(scan,{...base(region),replaceOpenings:true,partitions:leaf}),approved:true})));
for(const name of ['verify-openings.gd','verify-rooms.gd','verify-services.gd'])await cp(fileURLToPath(new URL(name,import.meta.url)),join(lab,name));
