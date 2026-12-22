import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Matrix4,Quaternion,Vector3} from 'three';
import {OBB} from 'three/addons/math/OBB.js';
import {tallSections} from '../../src/kinds/structure/production/architecture/tall-building.js';
import {BUILDINGS,SIZES,selection} from '../../src/kinds/structure/production/architecture/catalog.js';
import {motionPose} from '../../src/kinds/structure/production/architecture/mechanisms.js';
import {buildArchitectureKit} from '../../src/kinds/structure/production/architecture/kit.js';
import {validateSupport,initialHealth,collapse} from '../../src/kinds/structure/advanced/support-graph.js';

const types=Object.keys(BUILDINGS).filter(t=>t!=='city_block');
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b);
const top=r=>r.center[1]+r.size[1]/2;
const bottom=r=>r.center[1]-r.size[1]/2;
const bounds=(r,pose)=>new OBB(new Vector3(),new Vector3(...r.size).multiplyScalar(.5).addScalar(-1e-5))
 .applyMatrix4(new Matrix4().compose(pose?.position??new Vector3(...r.center),
  pose?.quaternion??new Quaternion(...r.rotation),new Vector3(1,1,1)));

test('V58 high-rise floor graphs are bounded, linked, furnished and have aligned decks',()=>{
 let count=0,levels=0,max=0;
 for(const type of types)for(const [size,scale] of Object.entries(SIZES))for(const floors of [5,10,12,20]){
  const s=selection(type,'modern',size);
  const sections=tallSections(s,{floors});
  assert.equal(sections.length,floors);count++;
  for(const [i,section] of sections.entries()){
   const {id,rows,links}=section,byId=new Map(rows.map(r=>[r.id,r]));
   assert.equal(id,i?'level_'+i:'main');
   assert.equal(rows.length,byId.size);
   assert.ok(rows.length<=96);max=Math.max(rows.length,max);levels++;
   const roots=rows.filter(r=>!r.supports.length).map(r=>r.id).sort();
   if(i){
    assert.deepEqual(roots,['deck','stair_landing','stair_start']);
    for(const root of roots)assert.ok(links.some(l=>l.id===root));
    for(const l of links){
     assert.equal(l.region,sections[i-1].id);
     const parent=sections[i-1].rows.find(r=>r.id===l.source);
     assert.ok(parent);close(top(parent),bottom(byId.get(l.id)));
    }
   }else{assert.deepEqual(roots,['foundation']);assert.deepEqual(links,[])}
   for(const r of rows)assert.ok(r.supports.every(p=>byId.has(p)),r.id);
   assert.ok(rows.filter(r=>r.id.includes('_bay')).length>=12);
   assert.ok(byId.get('interior_leaf').motion);if(!i)assert.ok(byId.get('entry_leaf').motion);
   const y=(.3+2.8*i)*scale;
   close(top(byId.get(i?'deck':'foundation')),y);
   if(i)for(const name of ['stair_landing','stair_start'])close(top(byId.get(name)),y);
   const steps=rows.filter(r=>/^step\d+$/.test(r.id));assert.equal(steps.length,i===floors-1?0:13);
   if(steps.length){
    close(bottom(steps[0]),y);
    const pad=sections[i+1].rows.find(r=>r.id==='stair_landing');
    close(top(steps.at(-1)),top(pad));
    close(steps.at(-1).center[2]+steps.at(-1).size[2]/2,pad.center[2]-pad.size[2]/2);
    for(let j=1;j<steps.length;j++)close(top(steps[j-1]),bottom(steps[j]));
   }
  }
 }
 console.log({count,levels,max});
});

test('V58 high-rise lift portals, stair openings, sliding doors and entrance swings clear adjacent fittings',()=>{
 for(const type of types)for(const width of [6,12]){
  const d=6,s=selection(type),sections=tallSections(s,{width,depth:d,floors:10});
  for(const [i,{rows}] of sections.entries()){
   const y=.3+i*2.8;
   const portal=new OBB(new Vector3(0,y+1,-d/2+.10),new Vector3(.51,.99,1.2));
   const obstacles=rows.filter(r=>!r.motion).map(r=>[r.id,bounds(r)]);
   for(const [key,box] of obstacles)assert.ok(!portal.intersectsOBB(box),'portal hits '+key);
   for(const r of rows.filter(r=>r.motion))for(let j=0;j<=8;j++){
    const posed=bounds(r,motionPose(r.motion,r.center,r.rotation,j/8));
    for(const [key,box]of obstacles)assert.ok(!posed.intersectsOBB(box),type+' '+r.id+' hits '+key);
   }
   if(i){
    const well=new OBB(new Vector3(-width/2+1.07,y-.08,0),new Vector3(.59,.078,(d-2.7)/2-.002));
    for(const [key,box]of obstacles)assert.ok(!well.intersectsOBB(box),'opening hits '+key);
   }
  }
 }
});

test('V58 exported high-rise floors carry their own loads until all lower supports fail',async()=>{
 for(const floors of [10,12,20]){
  const s=selection('hotel');
  for(const section of tallSections(s,{floors})){
   const k=await buildArchitectureKit(s,{sectionRows:section.rows,legacy:false,lods:false});
   const graph=validateSupport(k.manifest,k.profile),hp=initialHealth(graph,.5);
   assert.equal(collapse(graph,hp,.5).broken.length,0,section.id);
   if(section.id==='main')hp.set('foundation',0);
   else for(const link of section.links)hp.set(link.id,0);
   collapse(graph,hp,.5);
   assert.ok([...hp.values()].every(n=>n===0),section.id);
  }
 }
});

test('V58 upper floor roof choice and building bounds are enforced',()=>{
 for(const roof of ['flat','parapet','gable','hip','none']){
  const sections=tallSections(selection('house'),{floors:12,roof});
  const cap=rows=>rows.filter(r=>/^(roof|hip|ridge|parapet)/.test(r.id));
  for(const section of sections.slice(0,-1))assert.equal(cap(section.rows).length,0);
  assert.equal(cap(sections.at(-1).rows).length>0,roof!=='none');
 }
 assert.throws(()=>tallSections(selection('city_block'),{floors:10}));
 for(const floors of [4,4.9,NaN,21,-1])assert.throws(()=>tallSections(selection('house'),{floors}));
});

test('V58 rotated stock towers retain every landing and support edge after composition',async()=>{
 const {tallSelections}=await import('../../src/kinds/structure/production/architecture/catalog.js');
 const {splitPlacements}=await import('../../src/kinds/structure/production/architecture/regions.js');
 for(const s of tallSelections()){
  const n=s.storeys,depth=BUILDINGS[s.type][1];
  const sections=splitPlacements([{...s,options:s.building,position:[2,1,3],rotation:90}]);
  // Tightly furnished floors put whole exterior groups in a linked region.
  const spill=sections.filter(r=>r.id.startsWith('p0_identity_'));
  assert.equal(spill.length,['hospital','hotel'].includes(s.type)?1:0);
  assert.equal(sections.length,n+1+spill.length);
  assert.equal(sections.at(-1).id,'p0_lift');
  for(const part of spill){
   assert.ok(part.links.length&&part.rows.every(r=>r.id.startsWith('arch_')));
   for(const link of part.links)assert.ok(link.region==='main'||link.region.startsWith('p0_level_'));
  }
  const seen=new Map();
  for(const {id,rows,links} of sections){
   assert.ok(rows.length<=96);
   const byId=new Map(rows.map(r=>[r.id,r]));
   for(const link of links){
    assert.ok(seen.get(link.region)?.has(link.source),id+' lost '+link.source);
    assert.ok(byId.has(link.id));
   }
   seen.set(id,byId);
  }
  const lift=seen.get('p0_lift'),car=lift.get('floor');
  assert.equal(car.motion.stops,n);
  for(let i=0;i<n;i++){
   const structure=seen.get(i?'p0_level_'+i:'main');
   const deck=structure.get(i?'deck':'p0_foundation');
   const landing=lift.get('landing'+i);
   close(top(landing),top(deck));
   close(landing.center[0]+landing.size[2]/2,2-depth/2);
   close(landing.center[2],3);
   const pose=motionPose(car.motion,car.center,car.rotation,i);
   close(pose.position.y+car.size[1]/2,top(deck));
   assert.ok(lift.has('call'+i));
  }
 }
});
