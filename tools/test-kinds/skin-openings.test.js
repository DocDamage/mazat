import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {Vector3,Quaternion} from 'three';
import {readGlb,packGlb} from '../../src/kinds/structure/static-container.js';
import {selection} from '../../src/kinds/structure/production/architecture/catalog.js';
import {buildArchitectureKit} from '../../src/kinds/structure/production/architecture/kit.js';
import {motionPose} from '../../src/kinds/structure/production/architecture/mechanisms.js';
import {analyze} from '../../src/kinds/structure/production/architecture/skin/analyze.js';
import {generate,proposal,preserving} from '../../src/kinds/structure/production/architecture/skin/generator.js';
import {openingOverlay,validateOpenings,draftOpenings} from '../../src/kinds/structure/production/architecture/skin/openings.js';
import {overlaySVG} from '../../src/kinds/structure/production/architecture/skin/elevation.js';
import {profileIds} from '../../src/kinds/structure/production/architecture/skin/profiles.js';
import {readSource} from '../kinds/skin-input.mjs';
import {batch,overlays} from '../kinds/skin-buildings.mjs';
const stock=await buildArchitectureKit(selection('house','modern'),{legacy:false});
const bytes=stock.files.get('current.glb'),scan=await analyze(bytes);
const rights={owner:'Original MAZAT procedural architecture',license:'CC0-1.0'};
// The source has a full-height rear passage. A lintel is the only correction.
const draft=(region='colonial',s=scan)=>{
 const r={...preserving(s,proposal(s,'house_93',region)),...rights};
 return {...r,openings:r.openings.map(o=>o.top>2.4?{...o,top:2.4}:o)};
};
const sign=async(r,s=scan)=>({...r,approved:true,preserveOpenings:true,openingOverlay:(await openingOverlay(s,r)).revision});
const edit=(r,id,change)=>({...r,openings:r.openings.map(o=>o.id===id?{...o,...change}:o)});
test('tracing finds the real source openings and matches its glass',()=>{
 const {openings,unplaced}=draftOpenings(scan,scan.suggestion);
 assert.equal(unplaced.length,0);
 assert.deepEqual(openings.map(o=>[o.id,o.kind,o.from,o.to,o.bottom,o.top]),[
  ['e0_f0_0','door',3.3,4.7,0,2.64],['e1_f0_0','window',2.087,4.913,.85,2.18],['e2_f0_0','door',3.04,4.96,0,2.18],
  ['e1_f1_0','window',2.087,4.913,.85,2.15],['e2_f1_0','window',2.5,5.5,.8,2.15]]);
 const glass=stock.rows.find(r=>r.id==='f0_side2glass'),side=openings[1];
 assert(Math.abs(glass.size[0]-(side.to-side.from))<.005);
});
test('tracing survives translation, mirroring and rotation of the source',async()=>{
 const turned=(extra)=>{const {doc,binary}=readGlb(bytes),scene=doc.scenes[0];scene.nodes=[doc.nodes.push({children:scene.nodes,...extra})-1];return packGlb(doc,[binary],binary.length)};
 const size=o=>[o.kind,o.floor,+(o.to-o.from).toFixed(2),+o.bottom.toFixed(2),+o.top.toFixed(2)].join();
 const want=draftOpenings(scan,scan.suggestion).openings.map(size).sort();
 for(const extra of [{translation:[8,2,1],scale:[-1,1,1]},{rotation:[0,Math.sin(.3),0,Math.cos(.3)],translation:[-3,0,40]}]){
  const s=await analyze(turned(extra));
  assert.deepEqual(draftOpenings(s,s.suggestion).openings.map(size).sort(),want);
 }
});
test('approved openings are built where they were approved, in every profile',async()=>{
 for(const region of profileIds){
  const r=await sign(draft(region)),{kit,map,audit}=await generate(scan,r);
  assert(kit.rows.length<=96&&kit.triangles[0]<=20000,region);
  for(const o of r.openings){
   const rows=kit.rows.filter(x=>x.id.includes('_'+o.id+'_')&&/_(glass|door\d?)$/.test(x.id));
   assert.equal(rows.length,o.kind==='door'&&o.to-o.from>1.2?2:1,region+' '+o.id);
   const a=r.outline[o.edge],b=r.outline[(o.edge+1)%4],l=Math.hypot(b[0]-a[0],b[1]-a[1]),d=[(b[0]-a[0])/l,(b[1]-a[1])/l];
   const t=rows.map(x=>(x.center[0]-a[0])*d[0]+(x.center[2]-a[1])*d[1]);
   const mid=t.reduce((x,y)=>x+y)/t.length,y=.3+2.8*o.floor;
   assert(Math.abs(mid-(o.from+o.to)/2)<.001,region+' '+o.id+' moved along its wall');
   if(o.kind==='window'){
    assert(Math.abs(rows[0].size[0]-(o.to-o.from))<.001&&Math.abs(rows[0].center[1]-rows[0].size[1]/2-y-o.bottom)<.001);
   }
  }
  // Nothing solid may stand in an approved opening.
  for(const o of r.openings){
   const a=r.outline[o.edge],b=r.outline[(o.edge+1)%4],l=Math.hypot(b[0]-a[0],b[1]-a[1]),k=(o.from+o.to)/2/l;
   const p=new Vector3(a[0]+(b[0]-a[0])*k,.3+2.8*o.floor+(o.bottom+o.top)/2,a[1]+(b[1]-a[1])*k);
   for(const row of kit.rows.filter(x=>/_(pier|lintel|solid|sill|head)/.test(x.id))){
    const q=p.clone().sub(new Vector3(...row.center)).applyQuaternion(new Quaternion(...row.rotation).invert());
    assert(!q.toArray().every((v,i)=>Math.abs(v)<row.size[i]/2+(i===2?.15:0)),region+' '+row.id+' fills '+o.id);
   }
  }
  assert.equal(new Set(map.actions.map(x=>x.group)).size,2,region);
  assert.equal(kit.rows.filter(x=>/_(entrance_ramp|ramp_)/.test(x.id)).length,2,region);
  assert.equal(audit.openings.revision,r.openingOverlay);
 }
});
test('leaves swing inward from the approved hinge and pairs part in the middle',async()=>{
 let r=edit(draft(),'e2_f0_0',{from:3,to:4,hinge:'from'});
 const at=async review=>{
  const {kit}=await generate(scan,await sign(review));
  return kit.rows.filter(x=>x.motion).map(x=>({id:x.id,closed:x.center,...motionPose(x.motion,x.center,x.rotation,1)}));
 };
 const front=list=>list.find(x=>x.id.endsWith('_e2_f0_0_door'));
 // Edge 2 runs from x=4 to x=-4 with the interior towards negative z.
 const from=front(await at(r)),to=front(await at(edit(r,'e2_f0_0',{hinge:'to'})));
 for(const leaf of [from,to])assert(leaf.position.z<leaf.closed[2]-.3);
 assert(from.position.x>from.closed[0]+.3);assert(to.position.x<to.closed[0]-.3);
 const pair=(await at(draft())).filter(x=>x.id.includes('_e2_f0_0_'));
 assert.equal(pair.length,2);
 assert(pair.every(x=>x.position.z<x.closed[2]-.2&&Math.abs(x.position.x)>Math.abs(x.closed[0])+.2));
});
test('unsafe openings are refused with the reason',async()=>{
 const base=draft(),bad=async(change,why)=>{const r=change(base);await assert.rejects(generate(scan,{...r,approved:true,preserveOpenings:true}),why)};
 await bad(()=>preserving(scan,base),/lintel/);
 await bad(r=>edit(r,'e1_f0_0',{from:.1,to:3}),/corner/);
 await bad(r=>edit(r,'e1_f0_0',{from:3,to:NaN}),/finite/);
 await bad(r=>({...r,openings:[...r.openings,{id:'extra',edge:1,floor:0,kind:'window',from:5,to:6,bottom:.9,top:2}]}),/overlap/);
 await bad(r=>({...r,openings:r.openings.filter(o=>o.id!=='e2_f0_0')}),/front edge needs a door/);
 await bad(r=>edit(r,'e2_f1_0',{kind:'door',bottom:0,from:3,to:4,hinge:'to'}),/balcony/);
 await bad(r=>edit(r,'e2_f0_0',{hinge:'from'}),/paired/);
 await bad(r=>edit(r,'e2_f0_0',{to:4}),/hinge/);
 // The generated stair runs along the west wall.
 await bad(r=>({...r,openings:[...r.openings,{id:'west',edge:3,floor:0,kind:'door',from:3,to:4,bottom:0,top:2.1,hinge:'to'}]}),/blocked by flight0/);
 await bad(r=>({...r,openings:[...edit(r,'e1_f0_0',{from:1,to:2}).openings,{id:'c1',edge:1,floor:0,kind:'door',from:5.7,to:6.7,bottom:0,top:2.1,hinge:'to'},{id:'c2',edge:2,floor:0,kind:'door',from:.3,to:1.3,bottom:0,top:2.1,hinge:'to'}]}),/swing into each other/);
 assert.throws(()=>validateOpenings([],base.outline,2,2),/reviewed openings/);
});
test('sign-off is explicit and goes stale with any change',async()=>{
 const base=draft(),signed=await sign(base);
 await assert.rejects(generate(scan,{...base,approved:true}),/authorize preserved/);
 await assert.rejects(generate(scan,{...signed,replaceOpenings:true}),/authorize preserved/);
 await assert.rejects(generate(scan,{...signed,openingOverlay:''}),/approve revision/);
 await assert.rejects(generate(scan,edit(signed,'e1_f0_0',{to:4.5})),/approve revision/);
 const {openings,...plain}=signed;
 await assert.rejects(generate(scan,plain),/authorize replanned/);
 const moved=await openingOverlay(scan,edit({...base,openings:base.openings.filter(o=>o.id!=='e1_f1_0')},'e1_f0_0',{to:4.5}));
 assert.deepEqual(Object.fromEntries(moved.rows.map(r=>[r.id,r.status])),{e0_f0_0:'moved',e1_f0_0:'moved',e2_f0_0:'kept',e2_f1_0:'kept'});
 assert.equal(moved.removed.length,1);
 const svg=overlaySVG({...base},moved);
 assert.match(svg,/^<svg/);assert.equal(svg.match(/Edge \d/g).length,4);
});
test('CLI draws the overlay, refuses unsigned work and builds the signed plan',async t=>{
 const d=await mkdtemp(join(tmpdir(),'mazat-openings-'));t.after(()=>rm(d,{recursive:true,force:true}));
 const path=join(d,'house.glb'),plan=join(d,'plan.json');await writeFile(path,bytes);
 const {dependencies}=await readSource(path),review={...draft(),approved:true,preserveOpenings:true};
 const save=r=>writeFile(plan,JSON.stringify({version:1,jobs:[{source:'house.glb',dependencies,review:r}]}));
 await save(review);
 const [row]=await overlays(plan,join(d,'overlay'));
 assert.equal(row.signed,false);assert.match(await readFile(join(d,'overlay','house_93-colonial.svg'),'utf8'),/traced|Edge/i);
 assert.match((await batch(plan,join(d,'out')))[0].message,/approve revision/);
 await save({...review,openingOverlay:row.revision});
 assert.equal((await batch(plan,join(d,'out')))[0].status,'built');
});
