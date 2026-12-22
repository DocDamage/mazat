// List a town's lots for review, or check a reviewed list where it stands.
// node tools/kinds/skin-lots.mjs PLACE NEW_LIST.json [seed] [--near x,z,radius]
// node tools/kinds/skin-lots.mjs check PLACE LOTS.json [seed]
import {readFile,writeFile} from 'node:fs/promises';
import {loadTown,townModel} from '../../src/kinds/structure/production/architecture/town.js';
import {lotKey} from '../../src/kinds/structure/production/architecture/skin/lots.js';
import {frontages} from '../../src/kinds/structure/production/architecture/skin/frontage.js';
import {reviewBlock,changedNeighbours,openSeams} from '../../src/kinds/structure/production/architecture/skin/block.js';
const args=process.argv.slice(2),checking=args[0]==='check';if(checking)args.shift();
const n=args.indexOf('--near'),near=n<0?null:args.splice(n,2)[1]?.split(',').map(Number);
const [place,filename,seed='1']=args;
if(!place||!filename||near!==null&&!(near?.length===3&&near.every(Number.isFinite)))throw Error('Usage: skin-lots.mjs PLACE NEW_LIST.json [seed] [--near x,z,radius] | skin-lots.mjs check PLACE LOTS.json [seed]');
const model=townModel(place,await loadTown(place),Number(seed));
if(checking){
 const lots=JSON.parse(await readFile(filename,'utf8')),list=reviewBlock(model,lots),changed=changedNeighbours(model,lots),steps=openSeams(model,lots);
 for(const l of list){
  console.log(l.uid+' ('+l.region+', tile '+l.tile+'): '+(l.problems.length?'REFUSED':'fits')+(l.street!==undefined?', '+l.setback+' m from '+(l.street??'an unnamed street'):''));
  for(const p of l.problems)console.log('  problem: '+p);
  for(const p of l.notes)console.log('  note: '+p);
 }
 for(const c of changed)console.log('tile '+c.tile+' would lose '+c.lost.join(', '));
 for(const s of steps)console.log('tiles '+s.tiles.join(' and ')+' would meet with a step of '+s.step+' m');
 if(changed.length||steps.length||list.some(l=>l.problems.length))process.exitCode=1;
 else console.log('MAZAT LOTS FIT '+list.length);
}else{
 const houses=near?model.houses.filter(h=>Math.hypot(h.c[0]-near[0],h.c[1]-near[1])<=near[2]):model.houses;
 const list=houses.map(h=>{
  // The wall that looks at the nearest street, for the reviewer to confirm.
  const f=frontages(model,h)[0];
  return {key:lotKey(h),outline:h.outline,uid:'lot_'+lotKey(h).replace(/[^0-9]/g,'_'),
   region:'colonial',seed:h.options.seed,front:f.edge,street:f.street?.name??null,approved:false,tile:h.c.map(n=>Math.floor(n/64))};
 });
 await writeFile(filename,JSON.stringify(list,null,2),{flag:'wx'});
}
