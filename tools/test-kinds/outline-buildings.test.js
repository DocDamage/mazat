import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {selection,selections,BUILDINGS,ALL_STYLES,STYLES} from '../../src/kinds/structure/production/architecture/catalog.js';
import {buildArchitectureKit,compositionRows} from '../../src/kinds/structure/production/architecture/kit.js';
import {splitPlacements} from '../../src/kinds/structure/production/architecture/regions.js';
import {footprint,outlinePlan,OUTLINE_ROOFS} from '../../src/kinds/structure/production/architecture/outline-building.js';
import {taperGeometry} from '../../src/kinds/structure/production/architecture/mesh.js';
import {loadAuthoredRoom} from '../../src/kinds/structure/production/authored-room.js';
import {closed,facesFrom,volume} from '../../src/kinds/structure/advanced/live-cut.js';
import {fractureGeometry} from '../../src/kinds/structure/advanced/live-fracture.js';

const rect=[[-5,-4],[5,-4],[5,4],[-5,4]];
const ell=[[-6,-4],[6,-4],[6,1],[1,1],[1,5],[-6,5]];
const turn=(p,a)=>p.map(([x,z])=>[x*Math.cos(a)-z*Math.sin(a),x*Math.sin(a)+z*Math.cos(a)]);
const colonial=selection('outline_building','colonial','standard',null);

test('regional styles stay out of the prebuilt stock library',()=>{
 assert.ok(ALL_STYLES.colonial&&!STYLES.colonial);
 assert.equal([...selections()].filter(s=>s.category==='buildings').length,Object.keys(BUILDINGS).length*9);
 assert.equal(colonial.category,'custom');
});

test('outlines are squared to their main direction and split into wings',()=>{
 const one=footprint(turn(rect,.4));
 assert.equal(one.rects.length,1);
 assert.ok(Math.abs(Math.abs(one.angle)-.4)<1e-9||Math.abs(Math.abs(one.angle)-(Math.PI/2-.4))<1e-9);
 const [w,d]=[one.rects[0].u[1]-one.rects[0].u[0],one.rects[0].v[1]-one.rects[0].v[0]].sort((a,b)=>b-a);
 assert.ok(Math.abs(w-10)<.6&&Math.abs(d-8)<.6,'rotated rectangle keeps its size');
 const l=footprint(ell);
 assert.equal(l.rects.length,2);
 const covered=l.rects.reduce((a,r)=>a+(r.u[1]-r.u[0])*(r.v[1]-r.v[0]),0);
 assert.ok(Math.abs(covered-(12*5+7*4))<2,'L-shape area is kept');
});

test('bad outlines and options are refused',()=>{
 for(const outline of [[[0,0],[5,0]],[[0,0],[6,0],[0,6],[6,6]],[[0,0],[2,0],[2,2],[0,2]],[[0,0],[30,0],[30,5],[0,5]]])
  assert.throws(()=>outlinePlan(colonial,{outline}));
 assert.throws(()=>outlinePlan(colonial,{outline:rect,roof:'dome'}));
 assert.throws(()=>outlinePlan(colonial,{outline:rect,floors:5}));
 assert.throws(()=>outlinePlan(colonial,{outline:rect,front:9}));
});

test('tapered modules are sealed solids that live fracture can cut',()=>{
 for(const [taper,apex] of [[0,0],[0,.3],[.4,0],[.5,-.2]]){
  const g=taperGeometry(4,2,.2,taper,apex),f=facesFrom(g);
  assert.ok(closed(f)&&Math.abs(volume(f))>1e-6,'taper '+taper+' apex '+apex);
  g.computeBoundingBox();
  const hit=g.boundingBox.getCenter(new T.Vector3());hit.z=.1;
  const pieces=fractureGeometry(g,{hit,normal:new T.Vector3(0,0,1),kind:'wood',count:6,budget:1500,seed:7});
  assert.ok(pieces?.fragments.length>1,'fractures');
 }
 assert.throws(()=>taperGeometry(4,2,.2,1,0));
 assert.throws(()=>taperGeometry(4,2,.2,.6,.4));
});

test('every roof builds a stable, sealed house with a working door',async()=>{
 for(const [name,outline] of [['rectangle',rect],['L-shape',ell],['turned',turn(rect,.4)]])for(const roof of OUTLINE_ROOFS){
  const k=await buildArchitectureKit({...colonial,building:{outline,floors:2,roof,porch:'front',chimney:true,widowsWalk:roof==='hip',seed:3}},{legacy:false});
  assert.ok(k.rows.length<=96,name+' '+roof);
  const {room}=await loadAuthoredRoom(k.manifest,k.profile,k.files.get('current.glb'));
  assert.equal(room.triangleCount,k.triangles[0]);
  assert.ok(k.manifest.mechanisms.some(m=>m.kind==='hinge'),name+' '+roof+' has a door');
  assert.ok(k.rows.some(r=>r.id.includes('glass')),name+' '+roof+' has windows');
  if(!['flat','parapet'].includes(roof))assert.ok(k.rows.some(r=>r.shape==='taper')||roof==='mansard',name+' '+roof+' uses tapered faces');
  const top=Math.max(...k.rows.filter(r=>/^r\d/.test(r.id)).map(r=>r.center[1]));
  assert.ok(top>5.6,name+' '+roof+' roof sits on the second storey');
 }
});

test('seeds vary the house and repeat exactly',()=>{
 const a=outlinePlan(colonial,{outline:rect,seed:11}),b=outlinePlan(colonial,{outline:rect,seed:11});
 assert.deepEqual(a,b);
 const colours=new Set(Array.from({length:12},(_,i)=>outlinePlan(colonial,{outline:rect,seed:i}).find(r=>r.id.includes('lintel')).colors.mat_ext));
 assert.ok(colours.size>2,'siding colour changes with the seed');
});

test('outline buildings fit the editor plan and regional sections',()=>{
 const entry={...colonial,position:[3,0,-2],rotation:0,options:{outline:ell,floors:2,roof:'gable',porch:'front',chimney:true,widowsWalk:false,seed:1}};
 const rows=compositionRows([entry],{regional:true});
 assert.ok(rows.length>20&&rows.every(r=>r.id.startsWith('p0_')));
 const sections=splitPlacements([entry,{...entry,position:[-12,0,8],options:{...entry.options,roof:'hip',seed:2}}]);
 assert.ok(sections.length>=2&&sections.every(s=>s.rows.length<=96));
});

test('a big outline drops detail to stay within one live section',async()=>{
 const outline=[[-10,-6],[10,-6],[10,6],[-10,6]];
 const rows=outlinePlan(colonial,{outline,floors:4,roof:'gable',porch:'front',chimney:true,widowsWalk:true});
 assert.ok(rows.length<=96);
 const k=await buildArchitectureKit({...colonial,building:{outline,floors:4,roof:'gable',porch:'front',chimney:true,widowsWalk:true}},{legacy:false,lods:false});
 assert.ok(k.rows.length<=96);
});

// Bounding boxes cannot tell a slope that leans in from one that leans out,
// so check the faces themselves in world space.
test('roof slopes lean inward and end walls peak under the ridge',()=>{
 const shapes=[rect,turn(rect,Math.PI/2),[[-4,-4],[4,-4],[4,4],[-4,4]],[[-6,-4.5],[6,-4.5],[6,.5],[1,.5],[1,4.5],[-6,4.5]],turn(ell,.3)];
 for(const outline of shapes)for(const roof of OUTLINE_ROOFS){
  const plan=footprint(outline),c=Math.cos(plan.angle),s=Math.sin(plan.angle);
  const centre=plan.rects.map(r=>{const u=(r.u[0]+r.u[1])/2,v=(r.v[0]+r.v[1])/2;return [u*c-v*s,u*s+v*c]});
  const rows=outlinePlan(colonial,{outline,roof,seed:1});
  for(const r of rows.filter(r=>/^r\d+_/.test(r.id))){
   const w=Number(r.id.match(/^r(\d+)_/)[1]),q=new T.Quaternion(...r.rotation),C=new T.Vector3(...r.center);
   const at=v=>v.applyQuaternion(q).add(C);
   const flat=p=>Math.hypot(p.x-centre[w][0],p.z-centre[w][1]);
   if(r.shape==='taper'&&/(side|end|face)\d$/.test(r.id)){
    const top=at(new T.Vector3(0,r.size[1]/2,0)),bottom=at(new T.Vector3(0,-r.size[1]/2,0));
    assert.ok(top.y>bottom.y&&flat(top)<flat(bottom)-.05,roof+' '+r.id+' leans inward');
   }
   if(/(gable)\d$/.test(r.id)){
    const peak=at(new T.Vector3((r.apex??0)*r.size[0],r.size[1]/2,0)),ridge=rows.find(x=>x.id==='r'+w+'_ridge');
    const d=new T.Vector3(...ridge.center).sub(peak);d.y=0;
    const along=new T.Vector3(1,0,0).applyQuaternion(new T.Quaternion(...ridge.rotation));
    assert.ok(Math.abs(d.dot(new T.Vector3(-along.z,0,along.x)))<.05,roof+' '+r.id+' peaks under the ridge');
   }
  }
 }
});
