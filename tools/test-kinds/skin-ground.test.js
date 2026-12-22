import test from 'node:test';
import assert from 'node:assert/strict';
import {landscapePlan} from '../../src/kinds/structure/production/architecture/landscape.js';
import {selection} from '../../src/kinds/structure/production/architecture/catalog.js';
import {loadTown,townModel,townTile} from '../../src/kinds/structure/production/architecture/town.js';
import {assignLots,lotKey} from '../../src/kinds/structure/production/architecture/skin/lots.js';
import {frontages} from '../../src/kinds/structure/production/architecture/skin/frontage.js';
import {pieces,within} from '../../src/kinds/structure/production/architecture/skin/footing.js';
import {groundOf,standing,seams} from '../../src/kinds/structure/production/architecture/skin/ground.js';
import {reviewBlock,openSeams,approveBlock,changedNeighbours} from '../../src/kinds/structure/production/architecture/skin/block.js';
const ID='niagara_on_the_lake',model=townModel(ID,await loadTown(ID),1);
const at=key=>model.houses.find(h=>lotKey(h)===key);
const job=(key,region)=>{const h=at(key);return {key,outline:h.outline,uid:'lot_'+key.replace(/\D/g,'_'),region,seed:h.options.seed,front:frontages(model,h)[0].edge,approved:true}};
const SLOPE=[job('1457.600,676.700','craftsman'),job('1444.850,660.900','alpine'),job('1469.900,607.850','craftsman')];
const ground=o=>{const rows=landscapePlan(selection('hills'),{size:32,seed:5,relief:1,...o});return (x,z)=>{const r=rows.find(r=>Math.abs(x-r.center[0])<=8&&Math.abs(z-r.center[2])<=8);return r.center[1]+r.heights[Math.round(z-r.center[2]+8)*17+Math.round(x-r.center[0]+8)]}};
const road={kind:'line',points:[[-16,-8],[16,-8]],water:[0,0],banks:[-3,3],level:6,bank:-.03,floor:5.97};
const lake={kind:'area',points:[[8,4],[14,4],[14,12],[8,12]],width:0,level:2,bank:.1,floor:-.5};
const house={kind:'area',points:[[-8,2],[-2,2],[-2,8],[-8,8]],width:1.2,level:7,bank:-.03,floor:6.97};
const pad={kind:'area',points:[[-12,-4],[7,-4],[7,2],[-12,2]],width:1.2,level:4,bank:-.03,floor:3.97,pad:true,owner:'x'};
test('a pad levels its own ground and leaves roads, beds and other houses alone',()=>{
 const basins=[road,lake,house],was=ground({basins}),now=ground({basins:[...basins,pad]});let moved=0;
 for(let x=-16;x<=16;x++)for(let z=-16;z<=16;z++){
  const kept=Math.abs(z+8)<=4||x>=7&&x<=15&&z>=3&&z<=13||x>=-9.2&&x<=-.8&&z>=.8&&z<=9.2;
  // Stored heights are rounded around each tile's own centre.
  if(kept)assert(Math.abs(now(x,z)-was(x,z))<.002,`${x},${z} moved`);
  else if(Math.abs(now(x,z)-was(x,z))>.01){moved++;assert(x>=-18&&z>=-10&&z<=8,`${x},${z} is out of the pad's reach`)}
 }
 assert(moved>40);assert(Math.abs(now(3,-2)-3.97)<.01,'level under the pad');
 // The order of basins does not matter, and overlapping pads do not add up.
 const mixed=ground({basins:[pad,house,lake,road]}),twice=ground({basins:[...basins,pad,pad]});
 for(let x=-16;x<=16;x++)for(let z=-16;z<=16;z++){
  assert(Math.abs(mixed(x,z)-now(x,z))<.002);
  const [a,b,t]=[was(x,z),3.97,twice(x,z)];assert(t>=Math.min(a,b)-.002&&t<=Math.max(a,b)+.002,`${x},${z} overshoots`);
 }
});
test('reviewed lots on a slope stand on their ground, and only their ground moves',()=>{
 const list=approveBlock(model,SLOPE),town=assignLots(model,SLOPE),natural=groundOf(model),after=groundOf(town,model);
 assert(Math.max(...list.map(l=>l.ground.levelled))>.5,'the slope is real');
 for(const l of list){
  assert(l.ground.over<=.1&&l.ground.under<=.2&&Math.abs(l.step)<=.1,l.uid);
  assert(l.footing.length>=4);for(const [x,y,z] of l.footing)assert(Math.abs(y-after(x,z))<.2,`${l.uid} at ${x},${z}`);
 }
 // Without the pads, the same building fails the same check.
 const h=town.houses.find(h=>h.skinEntry?.uid===SLOPE[0].uid),bare=standing(pieces(h,model.place.style),h,natural,natural);
 assert(bare.problems.length>0,'the pad is what makes it fit');
 // Reusing unchanged tiles gives the same ground as building every tile.
 const full=groundOf({...town});
 for(let x=1400;x<1530;x+=6.5)for(let z=580;z<700;z+=6.5)assert.equal(after(x,z),full(x,z));
 assert.deepEqual(changedNeighbours(model,SLOPE,[[21,9],[21,10],[22,9],[22,10],[22,11],[23,10]]),[]);
 assert.deepEqual(townTile(town,24,10).entries,townTile(model,24,10).entries);
});
test('a lot that cannot get level ground is refused with the measurement',()=>{
 // This porch stands beside a footpath on other ground, which must not move.
 const [l]=reviewBlock(model,[job('1838.550,42.800','alpine')]);
 assert.match(l.problems.join('; '),/porch hangs 0\.\d+ m over the ground/);
 const h=at('1059.150,1181.400'),list=pieces(h,model.place.style),flat=d=>()=>h.y+d;
 assert.deepEqual(standing(list,h,flat(-.03),flat(-.03)).problems,[]);
 assert.match(standing(list,h,flat(-.5),flat(-.5)).problems.join(),/hangs 0.5 m over/);
 assert.match(standing(list,h,flat(.4),flat(.4)).problems.join(),/sinks 0.4 m into/);
});
test('moving ground under a neighbour or a road is refused',()=>{
 // A neighbour's porch on the slope beside the pad, with its walls out of the way.
 const lot=SLOPE[0],[l]=reviewBlock(model,[lot]),[,,foot,door]=l.approach,n=Math.hypot(foot[0]-door[0],foot[2]-door[2]),out=[(foot[0]-door[0])/n,(foot[2]-door[2])/n];
 let refused=0;
 for(const d of [5,6,7]){
  const c=[foot[0]+out[0]*d,foot[2]+out[1]*d],outline=[[-2.5,-2.5],[2.5,-2.5],[2.5,2.5],[-2.5,2.5]],near={...at(lot.key),c,y:model.height(...c),outline,skinEntry:undefined,options:{...at(lot.key).options,outline,porch:'front',floors:1}};
  if(/moves the ground under/.test(reviewBlock({...model,houses:[...model.houses,near]},[lot])[0].problems.join()))refused++;
 }
 assert(refused>0);
});
test('steps between tiles are found, unless the map already has them',()=>{
 const step=(x,z,i)=>i>=5&&z>70&&z<80?.3:0,flat=()=>0,m={cols:20,rows:20};
 const found=seams(m,[[4,1]],step);
 assert.equal(found.length,1);assert.deepEqual(found[0].tiles,[[4,1],[5,1]]);assert.equal(found[0].step,.3);
 assert.deepEqual(seams(m,[[4,1]],step,step),[]);assert.equal(seams(m,[[4,1]],step,flat).length,1);
 assert.deepEqual(openSeams(model,SLOPE),[]);
 assert(within([0,0],[[-1,-1],[1,-1],[1,1],[-1,1]]));
});
