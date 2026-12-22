import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {readGlb} from '../../src/kinds/structure/static-container.js';
import {selection} from '../../src/kinds/structure/production/architecture/catalog.js';
import {buildArchitectureKit} from '../../src/kinds/structure/production/architecture/kit.js';
import {regionalLoader} from '../../src/kinds/structure/production/architecture/region-runtime.js';
import {analyze} from '../../src/kinds/structure/production/architecture/skin/analyze.js';
import {generate,proposal} from '../../src/kinds/structure/production/architecture/skin/generator.js';
const input=await buildArchitectureKit(selection('house'),{legacy:false});
const scan=await analyze(input.files.get('current.glb'));
const make=(id,extra={})=>generate(scan,{...proposal(scan,'house_93',id),owner:'MAZAT fixture',
 license:'CC0-1.0',approved:true,replaceOpenings:true,artPass:'painted-v1',...extra});
for(const id of ['colonial','craftsman','medieval_european'])test('owned finish '+id,async()=>{
 const {kit:k,audit}=await make(id),{info}=k.finish;
 assert.equal(info.kitRevision,k.manifest.kitRevision);
 assert.equal(info.totalNear,audit.nearWithFinish);
 assert.ok(info.totalNear<=20000&&info.triangles>5000);
 const {doc}=readGlb(k.files.get('finish.glb'));
 assert.equal(doc.images.length,1);
 assert.equal(doc.nodes.length,info.owners.length);
 const owners=new Set(k.rows.map(r=>r.id));
 for(const o of info.owners)assert.ok(owners.has(o.piece)&&doc.nodes.some(n=>n.name===o.node));
 if(id==='craftsman'){
  const posts=k.rows.filter(r=>r.id.includes('porchpost'));
  assert.equal(posts.length,2);
  for(const p of posts)assert.ok(Math.abs(p.center[0])-p.size[0]/2>.6);
  assert.deepEqual(k.files.get('finish.glb'),(await make(id)).kit.files.get('finish.glb'));
 }
 const {room}=await regionalLoader(k)();
 try{
  const max=new Map(k.rows.map(r=>[r.id,100])),health=new Map(max),active=new Map();
  const owner=info.owners[0],mesh=room.group.getObjectByName(owner.node);
  assert.ok(mesh.userData.renderOnly&&mesh.parent.name===owner.piece);
  const update=p=>room.updateLod(p,0,{maximum:max,health},{active},1);
  const here=new Vector3(0,2,4);
  update(here);assert.ok(mesh.visible);
  health.set(owner.piece,90);update(here);assert.ok(!mesh.visible);
  health.set(owner.piece,100);active.set(owner.piece,true);update(here);assert.ok(!mesh.visible);
  active.clear();update(here);assert.ok(mesh.visible);
  update(new Vector3(80,10,80));assert.ok(!mesh.visible);
 }finally{room.dispose()}
});
test('fail closed outside the reviewed family or floor count',async()=>{
 await assert.rejects(make('colonial',{floors:1}),/painted-v1/i);
 await assert.rejects(make('craftsman',{artPass:'unapproved'}),/painted-v1/i);
 const {kit}=await make('colonial',{artPass:undefined});
 assert.ok(!kit.files.has('finish.glb'));
});
