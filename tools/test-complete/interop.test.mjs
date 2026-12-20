import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,access} from 'node:fs/promises';
import {join} from 'node:path';
import {arena} from '../../src/creatures/world.js';
import {validateManifest} from '../../src/creatures/manifest.js';
import {kindOf} from '../../src/kinds/index.js';
import {buildCreature} from '../../src/kinds/creature.js';
import {withStructures} from '../../src/kinds/structure/physics-world.js';
import {makeStarterLibrary} from '../../src/kinds/structure/starter.js';
import {blank} from '../../src/kinds/structure/schema.js';
import {buildStructureKit} from '../../src/kinds/structure/build.js';
import {readStatic} from '../../src/kinds/structure/glb.js';
import {checkStructures} from '../kinds/check-structures.mjs';
const library='public/library';
const exists=async p=>{try{await access(p);return true}catch(e){if(e.code==='ENOENT')return false;throw e}};
test('installed creature catalog routes every real source model without changing its bytes',async t=>{
 const root=join(library,'creatures'),path=join(root,'index.json');
 if(!await exists(path)){t.skip('Creature library not installed');return}
 const {creatures}=JSON.parse(await readFile(path,'utf8'));
 assert.ok(creatures.length>0);
 for(const record of creatures){
  const bytes=await readFile(join(root,record.glb)),manifest=JSON.parse(await readFile(join(root,record.manifest),'utf8'));
  assert.equal(kindOf(manifest),'creature');
  const project={kind:'creature',schemaVersion:1,name:record.name,creatureId:record.id,sha256:record.sha256};
  const built=await buildCreature(project,creatures,async()=>({bytes,manifest}),validateManifest);
  assert.equal(built.bytes,bytes);assert.equal(built.manifest.id,record.id);
  assert.throws(()=>readStatic(bytes));
  await assert.rejects(buildCreature(project,creatures,async()=>({bytes:bytes.subarray(0,bytes.length-1),manifest}),validateManifest),/differ/);
 }
});
test('installed static state assets pass the real V8 catalog validator',async t=>{
 if(!await exists(join(library,'structures/index.json'))){t.skip('Structure library not installed');return}
 assert.ok(checkStructures(library)>0);
});
test('real V7 arena + V8 structure world preserve water and ground, and update wall collisions',async()=>{
 const {index,files}=await makeStarterLibrary(),p=blank(index);
 p.pieces[0].piece='wall_door';
 const {manifest}=await buildStructureKit(p,index,x=>files.get(x));
 const w=withStructures(arena({floor:0,water:.25}),manifest);
 assert.equal(w.waterHeight([1,1,1]),.25);
 assert.equal(w.ragdollSweep([3,2,3],[3,-1,3],.1).material,'ground');
 assert.equal(w.ragdollSweep([.2,1,-2],[.2,1,2],.05).material,'structure');
 assert.equal(w.ragdollSweep([1,1,-2],[1,1,2],.15),null);
 assert.equal(w.move([.2,1,-2],[.2,1,2],.05).blocked,true);
 assert.equal(w.move([1,1,-2],[1,1,2],.15).blocked,false);
 w.setStructureState('wall1','fractured');
 assert.equal(w.ragdollSweep([.2,1,-2],[.2,1,2],.05),null);
 assert.equal(w.move([.2,1,-2],[.2,1,2],.05).blocked,false);
});

import * as T from 'three';
import {CreaturePreview} from '../../src/creatures/three/runtime.js';
import {MixedStructureScene} from '../../src/kinds/structure/mixed-scene.js';
import {riderFixture} from '../test-creature-kit/rider-fixture.js';
test('shared scene loads real state GLBs, replaces visual and collision atomically, survives water and actor reset',async()=>{
 const {index,files}=await makeStarterLibrary(),p=blank(index);
 p.pieces[0].piece='wall_door';
 const r=new CreaturePreview(new T.Scene());
 try{
  assert.equal(await r.loadStructure(p,index,x=>files.get(x),{offset:[0,0,0]}),true);
  const root=r.structures.root,old=root.children[0];
  assert.equal(root.parent,r.scene);
  assert.equal(r.world.ragdollSweep([.2,1,-2],[.2,1,2],.05).material,'structure');
  assert.equal(r.setStructureState('wall1','fractured'),true);
  assert.notEqual(root.children[0],old);assert.equal(old.parent,null);
  assert.equal(r.world.ragdollSweep([.2,1,-2],[.2,1,2],.05),null);
  r.setWater(true,3);assert.equal(r.world.waterHeight([0,0,0]),3);
  assert.equal(r.structures.status().pieces[0].state,'fractured');
  assert.equal(r.world.ragdollSweep([.2,1,-2],[.2,1,2],.05),null);
  r.clear();assert.equal(r.structures.root,root);
  assert.throws(()=>r.setStructureState('none','intact'),/Unknown/);
  r.clearStructure();assert.equal(root.parent,null);assert.equal(r.structures.root,null);
  assert.equal(r.world.waterHeight([0,0,0]),3);
 }finally{r.destroy()}
});
test('real shared structure + actual creature GLB use one controller world, preserve fracture after reload and water change',async t=>{
 const path=join(library,'creatures/index.json');
 if(!await exists(path)){t.skip('Creature library not installed');return}
 const {creatures}=JSON.parse(await readFile(path,'utf8')),record=creatures.find(x=>x.id==='horse');
 if(!record){t.skip('Horse not installed');return}
 const {index,files}=await makeStarterLibrary(),p=blank(index),r=new CreaturePreview(new T.Scene());
 try{
  p.pieces[0].piece='wall_door';
  assert.equal(await r.loadStructure(p,index,x=>files.get(x),{offset:[8,0,0]}),true);
  const bytes=await readFile(join(library,'creatures',record.glb)),m=JSON.parse(await readFile(join(library,'creatures',record.manifest)));
  assert.equal(await r.load(bytes,m),true);
  assert.equal(r.world,r.controller.world);
  r.setStructureState('wall1','fractured');r.setWater(true,4);
  assert.equal(r.world,r.controller.world);assert.equal(r.world.waterHeight([0,0,0]),4);
  assert.equal(r.structures.status().pieces[0].state,'fractured');
  assert.equal(r.triggerFall('creature',{velocity:[0,-2,0]}),true);
  for(let i=0;i<8;i++)r.advance(1/60);
  assert.equal(Object.keys(r.physics.issues).length,0);
  assert.equal(r.structures.root.parent,r.scene);
 }finally{r.destroy()}
});
test('stale or failed mixed-scene load cannot replace a committed scene or install corrupt state bytes',async()=>{
 const {index,files}=await makeStarterLibrary(),p=blank(index),scene=new T.Scene(),mixed=new MixedStructureScene(scene);
 try{
  await mixed.loadProject(p,index,x=>files.get(x));const old=mixed.root;
  await assert.rejects(mixed.loadProject(p,index,x=>{const b=files.get(x).slice();b[b.length-1]^=1;return b}),/hash/);
  assert.equal(mixed.root,old);assert.equal(old.parent,scene);
  const pending=mixed.loadProject(p,index,async x=>{await new Promise(r=>setTimeout(r,5));return files.get(x)});
  mixed.clear();assert.equal(await pending,false);assert.equal(mixed.root,null);assert.equal(scene.children.length,0);
 }finally{mixed.clear()}
});
test('shared scene refuses to place colliders through active actor without changing current scene',async()=>{
 const {index,files}=await makeStarterLibrary(),p=blank(index),r=new CreaturePreview(new T.Scene());
 try{
  const model=riderFixture();r.scene.add(model.scene);model.scene.position.set(1,0,0);r.setModel(model);
  await assert.rejects(r.loadStructure(p,index,x=>files.get(x),{offset:[0,0,0]}),/overlap/);
  assert.equal(r.structures.root,null);
  assert.ok(await r.loadStructure(p,index,x=>files.get(x),{offset:[10,0,0]}));
 }finally{r.destroy()}
});
test('swept top supports falling root, ground path leaves platform, attack sweep remains sphere-aware',async()=>{
 const {index,files}=await makeStarterLibrary(),p=blank(index);
 p.pieces[0].piece='floor_slab';p.pieces[0].cell=[0,1,0];
 const {manifest}=await buildStructureKit(p,index,x=>files.get(x)),w=withStructures(arena(),manifest);
 const results=w.move([1,8,1],[1,0,1],.2);
 assert.ok(results.support&&results.position[1]>0.5);assert.equal(results.blocked,false);
 assert.equal(w.groundHeight(results.position),results.support.height);
 assert.equal(w.clear([-.5,results.support.height+.01,1],[1,results.support.height+.01,1],.12),false);
});
test('creature steps off a raised support and enters fall instead of floating',async t=>{
 const path=join(library,'creatures/index.json');if(!await exists(path)){t.skip('Creature library not installed');return}
 const {creatures}=JSON.parse(await readFile(path,'utf8')),record=creatures.find(x=>x.id==='horse');if(!record){t.skip('Horse not installed');return}
 const manifest=JSON.parse(await readFile(join(library,'creatures',record.manifest)));
 const {CreatureController}=await import('../../src/creatures/controller.js');
 const {index,files}=await makeStarterLibrary(),p=blank(index);p.pieces[0].piece='floor_slab';p.pieces[0].cell=[0,1,0];
 const {manifest:structure}=await buildStructureKit(p,index,x=>files.get(x)),w=withStructures(arena(),structure);
 const top=w.groundHeight([1,10,1]),c=new CreatureController(manifest,w,[1,top,1]);
 for(let i=0;i<180&&c.state.mode==='ground';i++)c.step(1/60,{throttle:1,run:false});
 assert.equal(c.state.mode,'fall');
});
test('crowd contact broad phase cannot skip mixed-scene swept structure collisions',async()=>{
 const {Vector3}=await import('three');
 const {index,files}=await makeStarterLibrary(),p=blank(index);
 p.pieces[0].piece='wall_door';
 const {manifest}=await buildStructureKit(p,index,x=>files.get(x));
 const world=withStructures(arena(),manifest),v=(x,y,z)=>new Vector3(x,y,z);
 // A conservative envelope crossing the starter wall cannot be rejected.
 assert.equal(world.ragdollRegionClear(v(0,1,3),v(0,1,-3),.25),false);
 assert.equal(world.ragdollRegionClear(v(50,10,50),null,.2),true);
 assert.equal(world.ragdollRegionClear(v(50,.05,50),null,.2),false);
});
