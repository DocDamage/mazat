import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {selection,selections} from '../../src/kinds/structure/production/architecture/catalog.js';
import {buildArchitectureKit,compositionRows} from '../../src/kinds/structure/production/architecture/kit.js';
import {splitPlacements} from '../../src/kinds/structure/production/architecture/regions.js';
import {roadPlan,crossingReach,validatePath,ROADS} from '../../src/kinds/structure/production/architecture/roads.js';
import {prismGeometry} from '../../src/kinds/structure/production/architecture/mesh.js';
import {loadAuthoredRoom} from '../../src/kinds/structure/production/authored-room.js';
import {closed,facesFrom,volume} from '../../src/kinds/structure/advanced/live-cut.js';
import {fractureGeometry} from '../../src/kinds/structure/advanced/live-fracture.js';

const road=type=>selection(type,'modern','standard',null);
const bent=[[-20,-5],[0,-5],[12,4],[20,20]];
// World outline of a prism slab, rotated by its module rotation.
const outline=r=>{const q=new T.Quaternion(...r.rotation);return r.points.map(([x,z])=>new T.Vector3(x,0,z).applyQuaternion(q).add(new T.Vector3(...r.center)))};
const near=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)<1e-3;

test('roads are their own category and stay out of the stock library',()=>{
 assert.equal(road('street').category,'roads');
 assert.ok(![...selections()].some(s=>s.category==='roads'));
});

test('prism slabs are sealed solids that live fracture can cut',()=>{
 const g=prismGeometry([[-3,-1],[2.5,-1],[3,1],[-2,1]],6,.1,2),f=facesFrom(g);
 assert.ok(closed(f)&&Math.abs(volume(f)-1.05)<1e-6);
 const r=fractureGeometry(g,{hit:new T.Vector3(0,.05,0),normal:new T.Vector3(0,1,0),kind:'stone',count:5,budget:1500,seed:2});
 assert.ok(r?.fragments.length>1);
 assert.throws(()=>prismGeometry([[-2,-1],[2,-1],[0,0],[2,1],[-2,1]],4,.1,2),/convex/);
});

test('every road and intersection builds a sealed kit within one section',async()=>{
 const cases=[...Object.keys(ROADS).filter(t=>t!=='intersection').map(t=>[t,{path:bent}]),
  ...['street','main_street','country_road'].flatMap(r=>['cross','tee'].map(kind=>['intersection',{road:r,kind,crosswalks:true}]))];
 for(const [type,options] of cases){
  const k=await buildArchitectureKit({...road(type),building:options},{legacy:false});
  assert.ok(k.rows.length<=96,type);
  const {room}=await loadAuthoredRoom(k.manifest,k.profile,k.files.get('current.glb'));
  assert.equal(room.triangleCount,k.triangles[0]);
 }
});

test('pieces meet edge to edge around bends',()=>{
 for(const type of ['street','main_street','country_road']){
  const rows=roadPlan(road(type),{path:bent});
  for(const layer of ['road','walkL','curbR','shoulderL','lineA','centre']){
   const pieces=rows.filter(r=>r.id.endsWith('_'+layer)).sort((a,b)=>Number(a.id.match(/^s(\d+)_/)[1])-Number(b.id.match(/^s(\d+)_/)[1]));
   for(let i=0;i+1<pieces.length;i++){
    const a=outline(pieces[i]),b=outline(pieces[i+1]);
    // Piece outlines run start-left... the end edge of one is the start edge of the next.
    assert.ok(near(a[1],b[0])&&near(a[2],b[3]),type+' '+layer+' '+i+' meets the next piece');
   }
  }
 }
});

test('paint sits on the asphalt and nothing floats',()=>{
 const rows=roadPlan(road('main_street'),{path:bent});
 for(const r of rows){
  if(/_(line[AB]|park[LR])$/.test(r.id)){assert.ok(Math.abs(r.center[1]+r.size[1]/2-.106)<1e-6);assert.equal(r.supports.length,1)}
  else assert.equal(r.supports.length,0,r.id+' stands on the ground');
 }
 const deck=roadPlan(road('boardwalk'),{path:bent}).filter(r=>r.id.endsWith('_deck'));
 assert.ok(deck.every(r=>r.supports.length===4&&r.center[1]>.6),'boardwalk decks stand on posts');
});

test('road paths are checked',()=>{
 assert.throws(()=>validatePath([[0,0]]));
 assert.throws(()=>validatePath([[0,0],[.5,0]]),/1 m/);
 assert.throws(()=>validatePath([[0,0],[10,0],[0,1]]),/100°/);
 assert.throws(()=>validatePath(Array.from({length:17},(_,i)=>[i*3-24,0])));
 assert.throws(()=>roadPlan(road('street'),{path:bent,sides:'middle'}));
 const one=roadPlan(road('street'),{path:bent,sides:'left'});
 assert.ok(one.some(r=>r.id.endsWith('_walkL'))&&!one.some(r=>r.id.endsWith('_walkR')));
 assert.throws(()=>roadPlan(road('intersection'),{road:'boardwalk'}));
});

test('long roads use longer pieces to fit one live section',()=>{
 const long=[[-55,-55],[-20,-50],[10,-40],[40,-10],[55,30],[50,55]];
 const rows=roadPlan(road('main_street'),{path:long});
 assert.ok(rows.length<=96);
 assert.ok(rows.filter(r=>r.id.endsWith('_road')).length>6,'still broken into pieces');
});

test('a road snapped to an intersection arm closes the gap',()=>{
 for(const kind of ['cross','tee'])for(const r of ['street','main_street','country_road']){
  const reach=crossingReach(r),cross={...road('intersection'),position:[0,0,0],rotation:90,options:{road:r,kind,crosswalks:true}};
  // A 90° turn moves the +x arm to -z (three.js yaw), which the tee keeps.
  const street={...road(r==='main_street'?'main_street':r),position:[0,0,-reach-6],rotation:0,options:{path:[[0,6],[0,-6]]}};
  const rows=compositionRows([cross,street],{regional:true});
  const arm=rows.filter(x=>x.id.startsWith('p0_arm')&&x.id.endsWith('_road')).flatMap(outline),start=outline(rows.find(x=>x.id==='p1_s0_road'));
  assert.ok(start.slice(0,1).concat(start.slice(3)).every(p=>arm.some(q=>near(p,q))),r+' '+kind+' road starts on an arm end');
 }
});

test('a planted street of roads and crossings splits into sections',()=>{
 const reach=crossingReach('street'),entries=[];
 for(let i=0;i<3;i++){
  const x=-40+i*40;
  entries.push({...road('intersection'),position:[x,0,0],rotation:0,options:{road:'street',kind:'cross',crosswalks:true}});
  if(i<2)entries.push({...road('street'),position:[x+20,0,0],rotation:0,options:{path:[[-20+reach,0],[20-reach,0]]}});
 }
 const sections=splitPlacements(entries);
 assert.ok(sections.length>1&&sections.every(s=>s.rows.length<=96));
});
