import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {Worker} from 'node:worker_threads';
import {PreviewPhysics} from '../../src/kinds/structure/production/physics.js';
import {ProductionSession} from '../../src/kinds/structure/production/session.js';
import {FracturePool} from '../../src/kinds/structure/advanced/fracture-pool.js';
import {LiveFractureClient} from '../../src/kinds/structure/advanced/live-fracture-client.js';
import {TerrainPatch} from '../../src/kinds/structure/production/terrain.js';
const v=(...a)=>new T.Vector3(...a);
function worker(name){return()=>{const w=new Worker(new URL(name,import.meta.url),{type:'module'}),a={postMessage:(m,t)=>w.postMessage(m,t),terminate:()=>w.terminate()};w.on('message',data=>a.onmessage?.({data}));w.on('error',e=>a.onerror?.(e));return a}}
function fixture(){
 const pool=new FracturePool({size:2,enableGpu:false,workerFactory:worker('./thread-fracture-worker.mjs')}),client=new LiveFractureClient({pool,uploadPerFrame:16}),scene=new T.Scene();
 const session=new ProductionSession(scene,{client,runtimeOptions:{workerFactory:worker('./stress-worker-node.mjs')},deformationOptions:{workerFactory:worker('./deformation-worker-node.mjs')}});
 return {session,scene,close(){session.dispose();client.dispose();pool.close()}}
}
test('swept collision prevents tunneling, emits contact once, stops on terrain, recycles generation safely',()=>{
 const p=new PreviewPhysics({cap:1,ground:()=>-1}),geo=new T.BoxGeometry(.2,.2,.2),mat=new T.MeshBasicMaterial(),mesh=new T.Mesh(geo,mat),wall=new T.Mesh(new T.BoxGeometry(.02,3,3),mat);wall.position.x=.3;wall.updateMatrixWorld();p.setCollider('other','wall',wall);
 const args={mesh,volume:.008,position:v(0,1,0),quaternion:new T.Quaternion(),velocity:v(25,0,0),fragment:{piece:'source',material:'steel'}};
 const b=p.adapter('source').acquire(args),hits=[];p.subscribe(b,x=>hits.push(x));assert.equal(p.acquire(args),null);p.tick(1/60);
 assert.equal(hits.length,1);assert.equal(hits[0].targetWorld,'other');assert.ok(b.position.x<.3);assert.ok(hits[0].closingSpeed>20);
 for(let i=0;i<150;i++)p.tick(1/60);assert.equal(hits.length,1);assert.ok(b.position.y>=-.901);
 const token=b.token;p.release(b);const next=p.adapter('source').acquire(args);assert.notEqual(next.token,token);assert.equal(p.kick(token,[1,0,0]),false);assert.equal(next.listeners.size,0);p.dispose();geo.dispose();wall.geometry.dispose();mat.dispose()
});
test('triangle surface sampling matches rendered terrain triangles',()=>{
 const t=new TerrainPatch(3);t.heights.set([0,1,2,2,3,4,4,5,6]);assert.equal(t.heightAt(.25,.25),.75);assert.equal(t.heightAt(1.75,1.75),5.25);assert.equal(t.heightAt(2,2),6);
});
test('actual runtime fracture creates physical fragment, swept contact damages another world and shockwave kicks active debris',async()=>{
 const f=fixture(),s=f.session;
 try{
  const a=await s.addRoom('a',[-4,0,0]),b=await s.addRoom('b',[4,0,0]);
  const m=a.meshes.get('door');await s.impact('a','door',m.getWorldPosition(v()).toArray(),[0,0,1],200);
  // Promote the real worker fragments. Set one initial test velocity/position;
  // no fabricated contact packet is fed to the secondary director.
  a.debris.tick(.016,v(-4,1,3),{forcedQuality:0});
  const body=[...s.physics.active.values()][0];assert.ok(body);assert.ok(body.fragment.lineage);
  const target=b.meshes.get('right');const box=new T.Box3().setFromObject(target);
  s.physics.teleport(body,v(box.min.x-1.2,1.2,0),v(18,0,0));
  for(let i=0;i<12;i++)s.physics.tick(1/60);
  assert.ok(s.physics.metrics.contacts>0);
  s.secondary.tick(.15);await Promise.all(s.secondary.inFlight.values());assert.ok(b.rt.health.get('right')<100);
  assert.equal(b.rt.lineages.get('right').depth,1);
  const token=body.token;assert.ok(s.physics.bodyAdapter().kick(token,[0,3,0]));s.physics.sample(body);
  assert.ok(s.waveAt(body.position.toArray()));s.wave.tick(.1,0);assert.ok(s.wave.stats.bodyKicks>0);
 }finally{f.close()}
});
test('doors physically rotate, locks reject, terrain and water active and actor contact queues route',async()=>{
 const f=fixture(),s=f.session;
 try{
  const e=await s.addRoom('a');const door=e.meshes.get('door'),before=door.position.clone();
  assert.ok(s.gameplay.toggleLock('a'));assert.equal(s.gameplay.toggleDoor('a'),false);assert.ok(s.gameplay.toggleLock('a'));assert.ok(s.gameplay.toggleDoor('a'));
  for(let i=0;i<40;i++)s.gameplay.tick(.02);assert.ok(door.position.distanceTo(before)>.5);assert.ok(e.door.angle>1.5);assert.ok(s.physics.colliders.get('a/door').enabled);
  s.gameplay.water('a',true);s.gameplay.tick(.3);assert.ok(e.water.visible);assert.ok(e.rt.environment.wet.size>0);
  s.sculpt('a',16,16);assert.ok(s.ground(0,0)<-.25);
  assert.ok(s.gameplay.addActor('npc',[5,.8,5]));s.gameplay.actorContact('npc',{normal:[1,0,0],closingSpeed:8});s.gameplay.tick(.3);
  assert.equal(s.gameplay.actors.get('npc').kind,'ragdoll');
  const save=s.save();assert.equal(save.rooms[0][3].water,true);assert.equal(save.actors.length,1);
 }finally{f.close()}
});
test('authored non-box closed mesh fractures through Rapier session, open surfaces rejected',async()=>{
 const f=fixture(),s=f.session,{prepareAuthoredRoom}=await import('../../src/kinds/structure/production/authored-room.js');
 const sha='b'.repeat(64),manifest={version:1,kind:'structure',kitRevision:sha,current:{sha256:sha},damagedAt:.5,pieces:[{pieceId:'solid',piece:'rock',maxHealth:100,state:'intact',translation:[0,1,0],rotation:[0,0,0,1]}]},profile={kind:'structure-support',version:1,kitRevision:sha,manifestSha256:sha,damagedCapacity:.55,nodes:[{id:'solid',material:'stone',foundation:true,weight:1,capacity:10,supports:[]}]};
 const scene=geometry=>{const root=new T.Group(),p=new T.Group();p.userData.mazat={pieceId:'solid'};p.add(new T.Mesh(geometry,new T.MeshStandardMaterial()));root.add(p);return root};
 try{
  assert.throws(()=>prepareAuthoredRoom(manifest,profile,scene(new T.PlaneGeometry(1,1))),/sealed/);
  const room=prepareAuthoredRoom(manifest,profile,scene(new T.IcosahedronGeometry(1,1)));assert.equal(room.triangleCount,80);
  const e=await s.addRoom('custom',[0,0,0],{manifest,profile,room});await s.impact('custom','solid',[.4,1.2,.7],[0,0,1],200);assert.equal(e.rt.health.get('solid'),0);assert.ok(e.debris.records.size>1);
  e.debris.tick(.016,v(0,1,0),{forcedQuality:0});assert.ok(s.physics.active.size>0);assert.equal(s.save().rooms[0][4],true)
 }finally{f.close()}
});
test('standalone embedded GLB imports as sealed foundation and fractures in actual runtime',async()=>{
 const {loadStandaloneMesh}=await import('../../src/kinds/structure/production/authored-room.js'),{architectureGlb}=await import('../../src/kinds/structure/advanced/architecture-mesh.js');
 const bytes=architectureGlb('solid','intact',[{id:'solid_00',center:[0,0,0],size:[1,1,1],material:'mat_ext',mat:'mat_ext',role:'static'}]);
 const source=await loadStandaloneMesh(bytes);assert.equal(source.room.triangleCount,12);const f=fixture();
 try{const e=await f.session.addRoom('imported',[0,0,0],source);await f.session.impact('imported','custom_solid',[.2,.5,.5],[0,0,1],200);assert.equal(e.rt.health.get('custom_solid'),0);assert.ok(e.debris.records.size>1)}finally{f.close()}
});
test('region durable unload and reload releases colliders and restores gameplay',async()=>{
 const f=fixture(),s=f.session;try{
  await s.addRoom('a',[-4,0,0]);const b=await s.addRoom('b',[4,0,0]);s.gameplay.water('b',true);
  const {SaveVault}=await import('../../src/kinds/structure/production/save-vault.js'),map=new Map(),vault=new SaveVault({getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)},'b');
  const count=s.physics.colliders.size;await s.unloadRoom('b',vault);assert.equal(s.rooms.size,1);assert.ok(s.physics.colliders.size<count);assert.equal(s.wave.worlds.has('b'),false);assert.equal(s.secondary.worlds.has('b'),false);
  await s.reloadRoom('b',vault);assert.equal(s.rooms.get('b').waterOn,true);assert.equal(s.physics.colliders.size,count);assert.equal(s.wave.worlds.has('b'),true);
  await assert.rejects(s.unloadRoom('a',vault),/pinned/);
 }finally{f.close()}
});
test('authoritative transport action operates on real preview door and denies other peers',async()=>{
 const f=fixture(),s=f.session;try{
  const e=await s.addRoom('a'),{createSessionAuthority}=await import('../../src/kinds/structure/production/replication.js');
  const a=createSessionAuthority(s,new Map([['front',{room:'a',kind:'door'}]]),{authorize:p=>p==='owner'});
  a.connect('owner');a.connect('other');await assert.rejects(a.receive('other',{seq:1,action:'interact',target:'front'}));const result=await a.receive('owner',{seq:1,action:'interact',target:'front'});assert.equal(e.door.target,Math.PI/2);assert.equal(result.delta.rooms[0].door.door.target,Math.PI/2)
 }finally{f.close()}
});
test('V34 session preserves inactive region and restores rigged actor asset reference and injuries',async()=>{
 const f=fixture(),g=fixture(),s=f.session;
 const {RIG_DATA}=await import('../../src/creatures/rider/rig-data.js');
 const make=()=>{const root=new T.Group(),bones={};for(const [name,parent,offset] of RIG_DATA){const b=new T.Bone();b.name=name;b.position.fromArray(offset);(parent?bones[parent]:root).add(b);bones[name]=b}root.updateMatrixWorld(true);return {rig:{root,bones,standHeight:1},assetId:'a'.repeat(64)}};
 try{await s.addRoom('a',[-4,0,0]);await s.addRoom('b',[4,0,0]);s.gameplay.water('b',true);
  const map=new Map(),vault={save:async row=>map.set('b',row),load:async()=>map.get('b')};await s.unloadRoom('b',vault);
  assert.ok(s.gameplay.addActor('rig',[0,.8,5],make()));s.gameplay.actors.get('rig').avatar.director.setHealth('rig',72);
  const data=s.save();assert.equal(data.version,2);assert.equal(data.inactive[0][0],'b');await g.session.restore(data,null,async id=>{assert.equal(id,'a'.repeat(64));return make()});
  assert.equal(g.session.rooms.size,1);assert.equal(g.session.gameplay.actors.get('rig').avatar.director.actors.get('rig').ledger.health,72);
  await g.session.reloadRoom('b',vault);assert.equal(g.session.rooms.get('b').waterOn,true);assert.equal(g.session.coldRooms.size,0)
 }finally{f.close();g.close()}
});
test('V35 repeated live fracture, heat, terrain and durable streaming round trips preserve state and release geometry/colliders',async()=>{
 const f=fixture(),s=f.session,mem=new Map(),{SaveVault}=await import('../../src/kinds/structure/production/save-vault.js');
 const vault=new SaveVault({getItem:k=>mem.get(k),setItem:(k,x)=>mem.set(k,x)},'room');
 try{
  await s.addRoom('a',[-4,0,0]);let b=await s.addRoom('b',[4,0,0]);
  const colliders=s.physics.colliders.size,door=b.meshes.get('door');
  await s.impact('b','door',door.getWorldPosition(v()).toArray(),[0,0,1],200);assert.equal(b.rt.health.get('door'),0);
  s.heat('b','table');s.weather(1);s.sculpt('a',16,16);
  const expected=s.save(),triangles=s.client.liveTriangles;assert.ok(triangles>0);
  for(let i=0;i<8;i++){await s.unloadRoom('b',vault);assert.equal(s.client.liveTriangles,0);assert.ok(s.physics.colliders.size<colliders);
   b=await s.reloadRoom('b',vault);assert.equal(s.client.liveTriangles,triangles);assert.equal(s.physics.colliders.size,colliders);
   assert.equal(b.rt.health.get('door'),0);assert.deepEqual(b.rt.thermal.save(),expected.rooms[1][2].thermal);
   assert.deepEqual(s.save().rooms[1][5],expected.rooms[1][5])
  }
 }finally{f.close();assert.equal(s.client.liveTriangles,0);assert.equal(s.physics.colliders.size,0)}
});
test('V35 staged admission cancels safely when session closes mid-build',async()=>{
 const f=fixture(),s=f.session;let yielded=0;s.yieldWork=async()=>{yielded++;s.dispose()};
 try{await assert.rejects(s.addRoom('a'),/closed/);assert.equal(yielded,1);assert.equal(s.rooms.size,0);assert.equal(s.physics.colliders.size,0);assert.equal(s.pendingRooms.size,0)}finally{f.close()}
});
