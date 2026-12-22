import test from 'node:test';
import assert from 'node:assert/strict';
import {BufferGeometry,BufferAttribute} from 'three';
import {closed,facesFrom,volume} from '../../src/kinds/structure/advanced/live-cut.js';
import {selection} from '../../src/kinds/structure/production/architecture/catalog.js';
import {buildArchitectureKit} from '../../src/kinds/structure/production/architecture/kit.js';
import {outlinePlan} from '../../src/kinds/structure/production/architecture/outline-building.js';
import {outlineSections} from '../../src/kinds/structure/production/architecture/interior-rooms.js';
import {formMesh} from '../../src/kinds/structure/production/architecture/form-mesh.js';
import {solidOf,depth} from '../../src/kinds/structure/production/architecture/detail-clash.js';
import {analyze} from '../../src/kinds/structure/production/architecture/skin/analyze.js';
import {generate,proposal,detailing} from '../../src/kinds/structure/production/architecture/skin/generator.js';
import {profile,profileIds} from '../../src/kinds/structure/production/architecture/skin/profiles.js';
import {regionalDetails} from '../../src/kinds/structure/production/architecture/skin/detail-profiles.js';
const stock=await buildArchitectureKit(selection('house','modern'),{legacy:false}),scan=await analyze(stock.files.get('current.glb'));
const review=(region,edits=[])=>({...detailing(scan,proposal(scan,'house_93',region)).review,details:{edits},owner:'MAZAT',license:'CC0-1.0',approved:true,replaceOpenings:true});
const build=(region,edits)=>generate(scan,review(region,edits));
const plan=(id,w,d,floors,extra={})=>{const p=profile(id);return outlineSections(selection('outline_building',p.style,'standard',p.material),{outline:[[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]],floors,front:2,seed:7,skin:id,roof:p.roof,porch:p.porch,chimney:p.chimney,widowsWalk:p.widowsWalk,details:{},...extra})};
// Everything that is still held up after some pieces are gone.
function standing(sections,lost){
 const rows=sections.flatMap(s=>s.rows),refs=new Map(rows.map(r=>[r.id,[...r.supports]]));
 for(const s of sections)for(const l of s.links)refs.get(l.id).push(l.source);
 const base=new Set(rows.filter(r=>!refs.get(r.id).length).map(r=>r.id)),up=new Set([...base].filter(id=>!lost.has(id)));
 for(let more=true;more;){more=false;for(const [id,list] of refs)if(!up.has(id)&&!lost.has(id)&&list.some(q=>up.has(q))){up.add(id);more=true}}
 return up;
}
test('form shapes are sealed solids at every distance',()=>{
 const list=[];
 for(const [taper,apex] of [[1,0],[0,0],[.4,0],[0,.2]])list.push([[8,4,.2],{kind:'courses',taper,apex,n:9,lap:.05}],[[8,4,.2],{kind:'ribs',taper,apex,n:16,lap:.06}]);
 list.push([[3,2.6,.2],{kind:'courses',n:9,lap:.07,round:true}],[[1,.4,.05],{kind:'spandrel'}],[[1,.4,.05],{kind:'spandrel',pointed:true}],[[1,1.3,.05],{kind:'grid',nx:3,ny:4,bar:.03,frame:.06}]);
 for(const [size,form] of list){
  let last=Infinity;
  for(const lod of [0,1,2]){
   const m=formMesh(size,form,lod),g=new BufferGeometry(),name=form.kind+' '+form.taper+' '+lod;
   g.setAttribute('position',new BufferAttribute(new Float32Array(m.pos),3));g.setAttribute('normal',new BufferAttribute(new Float32Array(m.nor),3));g.setAttribute('uv',new BufferAttribute(new Float32Array(m.uv),2));g.setIndex(m.slots.flat());
   const f=facesFrom(g);assert(closed(f),name+' leaks');assert(volume(f)>1e-4,name+' is inside out');assert(f.length<=last,name);last=f.length;
  }
 }
 assert.throws(()=>formMesh([.2,1,.05],{kind:'grid',nx:9,ny:1,bar:.05,frame:.05}),/no panes/);
});
for(const id of profileIds)test('regional shape and ornament of '+id,async()=>{
 const {kit,audit}=await build(id),{defining}=regionalDetails(id);
 assert(kit.sections.every(s=>s.kit.rows.length<=96&&s.kit.triangles[0]<=20000));
 assert(kit.sections.some(s=>s.id==='p0_roof'));
 for(const k of defining)assert(audit.details.groups.some(g=>g.feature===k),id+' lost '+k);
 assert(Array.isArray(audit.suppressed));
 for(const [w,d,f] of [[8,7,2],[12,9,2],[12,9,1],[16,11,2]]){
  const {sections}=plan(id,w,d,f),rows=sections.flatMap(s=>s.rows),by=new Map(rows.map(r=>[r.id,r])),shapes=new Map(rows.map(r=>[r.id,solidOf(r)]));
  assert.equal(by.size,rows.length);
  // Nothing covers a window or the entrance.
  const open=rows.filter(r=>/^f\d+_w\d+_(win\d+_)?glass/.test(r.id)||r.motion);
  for(const s of sections.filter(s=>s.id.startsWith('detail')))for(const r of s.rows){
   for(const q of open)assert(depth(shapes.get(r.id),shapes.get(q.id))<.0121,id+' '+r.id+' cuts '+q.id);
   const on=[...r.supports,...s.links.filter(l=>l.id===r.id).map(l=>l.source)];
   if(!on.length){assert(Math.abs(shapes.get(r.id).lo[1])<.01,r.id+' floats');continue}
   const near=solidOf({...r,size:r.size.map(v=>v+.08)});assert(on.some(q=>depth(near,by.get(q).shape==='round'?solidOf({...by.get(q),shape:'box'}):shapes.get(q))>0),id+' '+r.id+' does not touch '+on);
  }
  // Without its roof, walls and floors stand and all roof trim comes down.
  const roof=new Set(sections.find(s=>s.id==='roof').rows.map(r=>r.id)),up=standing(sections,roof);
  assert(sections[0].rows.every(r=>up.has(r.id)));
  // Without any wall, nothing hangs in the air above the ground pieces.
  const walls=new Set(rows.filter(r=>/^f\d+_w/.test(r.id)).map(r=>r.id)),left=standing(sections,walls);
  assert([...roof].every(q=>!left.has(q)),id+' roof floats');
 }
});
test('ornament falls with the wall that carries it and only that',()=>{
 const {sections}=plan('dutch',8,7,2),all=standing(sections,new Set()),wall=new Set(sections[0].rows.filter(r=>/^f1_w1_/.test(r.id)).map(r=>r.id)),up=standing(sections,wall);
 assert.equal(all.size,sections.reduce((n,s)=>n+s.rows.length,0));
 assert(up.has('lintels_f0_w1_0_head')&&!up.has('lintels_f1_w1_0_head')&&!up.has('sashes_f1_w1_0_frame'));
});
test('a lost defining feature is refused, lesser losses are listed',()=>{
 // Three metres of frontage leave no room for a pair of shutters and a turret.
 assert.throws(()=>plan('victorian',4,9,1),/lose what defines victorian/);
 const p=profile('alpine'),one=plan('alpine',12,9,1);
 assert(one.suppressed.includes('balcony: needs an upper floor'));
 // Kits without details name what the shell gave up.
 const rows=outlinePlan(selection('outline_building',p.style,'standard',p.material),{outline:[[-8,-5.5],[8,-5.5],[8,5.5],[-8,5.5]],floors:2,front:2,seed:7,skin:'alpine',roof:p.roof,porch:p.porch,chimney:true});
 assert.deepEqual(rows.suppressed.slice(-3),['posts','chimney','porch']);
});
test('edits stay apart from the defaults and stale edits are refused',async()=>{
 const plain=await build('colonial'),ids=k=>k.kit.sections.flatMap(s=>s.kit.rows.map(r=>s.id+'/'+r.id));
 const edits=[{piece:'shutters_f0_w1_0_left',color:'#112233'},{group:'shutters_f1_w1_0',remove:true},{piece:'chimney',color:'#445566'},{piece:'window_trim_f0_w1_0_sill',move:[0,-.02,0]}];
 const made=await build('colonial',edits),gone=['p0_detail','shutters_f1_w1_0'];
 assert.deepEqual(ids(made),ids(plain).filter(id=>!id.includes(gone[1]+'_')),'other pieces keep their names');
 const row=id=>made.kit.allRows.find(r=>r.id.replace(/^p0_/,'')===id);
 assert.equal(row('shutters_f0_w1_0_left').colors.mat_ext,'#112233');assert.equal(row('chimney').colors.mat_ext,'#445566');
 assert.deepEqual(made.audit.review.details.edits,edits);assert.equal(made.audit.details.edits.length,4);
 assert(made.audit.suppressed.some(s=>/shutters f1 w1 0: removed by review/.test(s)));
 for(const [e,why] of [[{piece:'shutters_f9_w1_0_left',remove:true},/no such piece/],[{group:'dormers_0',remove:true},/no such group/],[{piece:'f0_w1_lintel',remove:true},/only be painted/],[{piece:'window_trim_f0_w1_0_sill',move:[0,0,.4]},/moved/],[{piece:'chimney'},/needs remove/],[{piece:'chimney',color:'red'},/#a1b2c3/],[{piece:'a',group:'b',remove:true},/one piece or one group/]])
  await assert.rejects(build('colonial',[e]),why,JSON.stringify(e));
 const all=plain.audit.details.groups.filter(g=>g.feature==='shutters').map(g=>({group:g.group,remove:true}));
 await assert.rejects(build('colonial',all),/remove what defines/);
 assert.throws(()=>detailing(scan,{...proposal(scan,'house_93','colonial'),details:{edits:[],extra:1}}),/only a list/);
});
test('details repeat exactly and leave other kits alone',async()=>{
 const [a,b]=[await build('victorian'),await build('victorian')];assert.equal(a.map.revision,b.map.revision);
 const plain=await generate(scan,{...proposal(scan,'house_93','victorian'),owner:'MAZAT',license:'CC0-1.0',approved:true,replaceOpenings:true});
 assert.deepEqual(plain.kit.sections.map(s=>s.id),['main']);assert.equal(plain.audit.details,undefined);
});
