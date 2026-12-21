import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera} from 'three';
import {Worker} from 'node:worker_threads';
import {ProductionRuntime,Environment,TerrainPatch,material,compileProfile,buildInterior,Utilities,NavigationGrid,Regions,CharacterResponses,FrameGovernor,ProxyBatch,createDamageAtlas,Authority,Replica} from '../../src/kinds/structure/production/index.js';
test('weather bounded cooling and save roundtrip',()=>{
 const e=new Environment({budget:2}),cooled=[],ids=['a','b','c'];
 const r={graph:{order:ids},health:new Map(ids.map(id=>[id,10])),thermal:{states:new Map(ids.map(id=>[id,{}]))},coolHeat:(id,v)=>cooled.push([id,v])};
 e.weather({rain:1});assert.equal(e.step(.3,r),2);assert.equal(cooled.length,2);assert.ok(e.wet.get('a')>0);
 const copy=new Environment();copy.restore(e.save());assert.deepEqual(copy.save(),e.save());
});
test('terrain indexed geometry, persistent surface, repair and bounded triangles',()=>{
 const t=new TerrainPatch();assert.ok(t.sculpt(10,10,3,-1,2)>0);assert.equal(t.heights[340],-1);let g;t.flush(x=>g=x);assert.equal(g.index.count/3,2048);assert.equal(t.flush(()=>{}),false);g.dispose();
 const copy=TerrainPatch.restore(t.save());assert.deepEqual(copy.save(),t.save());copy.sculpt(10,10,3,1,0);assert.equal(copy.heights[340],0);assert.throws(()=>t.sculpt(0,0,99,1));
});
test('expanded materials and original modular room',()=>{
 for(const name of ['brick','asphalt','plaster','ceramic','plastic','aluminum','copper','reinforced_concrete'])assert.ok(material(name).solver);
 assert.equal(compileProfile({nodes:[{id:'a',material:'brick'}]}).nodes[0].material,'stone');
 const r=buildInterior();assert.equal(r.triangleCount,r.rows.length*12);assert.ok(r.rows.some(x=>x.id==='door'));assert.ok(r.rows.some(x=>x.id==='window'));
 assert.ok(r.rows.every(x=>x.supports.every(id=>r.rows.some(y=>y.id===id))));r.dispose();assert.equal(r.group.children.length,0);
});
test('service loss, restoration, graph connectivity',()=>{
 const nodes=[{id:'source',source:true,service:'power',links:['lamp'],piece:'a'},{id:'lamp',service:'power',links:[]}];const u=new Utilities(nodes);
 assert.ok(u.online.has('lamp'));assert.equal(u.update(new Map([['a',0]])).length,2);assert.ok(!u.online.has('lamp'));u.update(new Map([['a',1]]));assert.ok(u.online.has('lamp'));u.setBroken('lamp');u.update();assert.equal(u.online.has('lamp'),false);
});
test('region persistence preserves state, load cap and save busy rejection',async()=>{
 const regions=new Regions(async()=>({n:1,save(){return {n:this.n}},restore(d){this.n=d.n},dispose(){}}),{limit:2,parallel:1});
 const p=regions.enter('one');await assert.rejects(regions.enter('two'));const r=await p;r.n=7;r.inFlight=true;assert.throws(()=>regions.leave('one'));r.inFlight=false;regions.leave('one');assert.equal((await regions.enter('one')).n,7);
 const saved=regions.export();regions.leave('one');regions.import(saved);assert.equal((await regions.enter('one')).n,7)
});
test('nav rebuilding and NPC host reactions',()=>{
 const g=new NavigationGrid(5,5);g.set(1,0,true);assert.equal(g.route([0,0],[2,0]).length,5);const a=new CharacterResponses(g);let reaction;a.register('npc',{cell:()=>[0,0],react:r=>reaction=r});a.contact('npc',[1,0,0],.9);a.tick({safeCells:[[2,0]]});assert.equal(reaction.animation,'ragdoll');assert.equal(reaction.path.length,5);
});
test('budget hysteresis, instanced proxy culling and atlas',()=>{
 const q=new FrameGovernor();for(let i=0;i<80;i++)q.sample(30);assert.equal(q.level,3);for(let i=0;i<500;i++)q.sample(10);assert.equal(q.level,0);
 const p=new ProxyBatch(32),c=new PerspectiveCamera(60,1,.1,100);c.position.set(0,0,0);c.lookAt(0,0,-1);assert.equal(p.update([{position:[0,0,-5]},{position:[0,0,5]}],c,q.caps),1);p.dispose();const a=createDamageAtlas();assert.equal(a.image.data.length,1024);a.dispose();
});
test('authoritative ordered intents, no damage field accepted, replica resync',async()=>{
 let hp=3,replicaHP=3;const a=new Authority(async()=>--hp,()=>hp);a.connect('p');const r=new Replica(d=>replicaHP=d,s=>replicaHP=s);
 const first=await a.receive('p',{seq:1,action:'interact',target:'wall'});assert.equal(r.receive(first),'applied');assert.equal(replicaHP,2);assert.equal(r.receive(first),'duplicate');
 await assert.rejects(a.receive('p',{seq:2,action:'interact',target:'wall',damage:100}));await a.receive('p',{seq:2,action:'interact',target:'wall'});const third=await a.receive('p',{seq:3,action:'interact',target:'wall'});assert.equal(r.receive(third),'resync');r.sync(a.state());assert.equal(replicaHP,0);
});
test('V30 real V18 worker runtime preserves damage, weather and production state',async()=>{
 const sha='a'.repeat(64),manifest={version:1,kind:'structure',kitRevision:sha,current:{sha256:sha},damagedAt:.5,pieces:[{pieceId:'solid',piece:'block',maxHealth:120,state:'intact',translation:[0,0,0]}]},profile={kind:'structure-support',version:1,kitRevision:sha,manifestSha256:sha,damagedCapacity:.55,nodes:[{id:'solid',material:'brick',foundation:true,weight:1,capacity:10,supports:[]}]};
 const factory=()=>{const w=new Worker(new URL('./stress-worker-node.mjs',import.meta.url),{type:'module'}),a={postMessage:(m,t)=>w.postMessage(m,t),terminate:()=>w.terminate()};w.on('message',data=>a.onmessage?.({data}));w.on('error',e=>a.onerror?.(e));return a};
 const options={structureKey:'v30',workerFactory:factory,commitStates:()=>true,resolveEffectPoint:()=>[0,0,0]},r=new ProductionRuntime(manifest,profile,options);
 let copy;try{r.environment.weather({rain:1});r.exposeHeat('solid',.8);await r.tick(.3,0);assert.ok(r.environment.wet.get('solid')>0);r.terrain.sculpt(3,3,2,-.4);const save=r.save();copy=new ProductionRuntime(manifest,profile,options);copy.restore(save);assert.deepEqual(copy.terrain.save(),r.terrain.save());assert.deepEqual(copy.environment.save(),r.environment.save());assert.equal(copy.kinds.get('solid'),'stone')}finally{r.dispose();copy?.dispose()}
});
test('room export creates hashed, valid static meshes and support graph for runtime',async()=>{
 const {buildInteriorKit}=await import('../../src/kinds/structure/production/interior-kit.js');
 const {readStatic}=await import('../../src/kinds/structure/glb.js');
 const {sha256}=await import('../../src/kinds/structure/hash.js');
 const kit=await buildInteriorKit();assert.equal(kit.triangles,228);assert.equal(kit.manifest.pieces.length,19);
 for(const asset of Object.values(kit.manifest.assets))for(const s of Object.values(asset.states)){const bytes=kit.files.get(s.path);assert.equal(await sha256(bytes),s.sha256);readStatic(bytes)}
 assert.equal(await sha256(kit.files.get('current.glb')),kit.manifest.current.sha256);
});
test('V31 live lab routes real worker fracture, visibility and terrain buffer reuse and releases scene',async()=>{
 const T=await import('three'),{ProductionSession}=await import('../../src/kinds/structure/production/session.js'),{LiveFractureClient}=await import('../../src/kinds/structure/advanced/live-fracture-client.js'),{FracturePool}=await import('../../src/kinds/structure/advanced/fracture-pool.js');
 const factory=name=>()=>{const w=new Worker(new URL(name,import.meta.url),{type:'module'}),a={postMessage:(m,t)=>w.postMessage(m,t),terminate:()=>w.terminate()};w.on('message',data=>a.onmessage?.({data}));w.on('error',e=>a.onerror?.(e));return a};
 const pool=new FracturePool({size:2,enableGpu:false,workerFactory:factory('./thread-fracture-worker.mjs')}),client=new LiveFractureClient({pool,uploadPerFrame:16}),scene=new T.Scene();
 const session=new ProductionSession(scene,{client,runtimeOptions:{workerFactory:factory('./stress-worker-node.mjs')},deformationOptions:{workerFactory:factory('./deformation-worker-node.mjs')}});
 try{
  const a=await session.addRoom('a',[-4,0,0]),b=await session.addRoom('b',[4,0,0]);assert.equal(session.wave.worlds.size,2);
  const terrain=a.terrain.geometry,positions=terrain.getAttribute('position');assert.ok(session.sculpt('a',16,16));assert.equal(a.terrain.geometry,terrain);assert.equal(terrain.getAttribute('position'),positions);assert.ok(positions.getY(16*33+16)<0);
  const mesh=a.meshes.get('door'),p=mesh.getWorldPosition(new T.Vector3()).toArray();await session.impact('a','door',p,[0,0,1],200);
  assert.equal(a.rt.health.get('door'),0);assert.equal(mesh.visible,false);assert.ok(a.debris.records.size>=2);assert.equal(b.rt.health.get('door'),100);
  session.weather(1);assert.equal(b.rt.environment.rain,1);
 }finally{session.dispose();client.dispose();pool.close()}
 assert.equal(scene.children.length,0);
});
test('prewarming bounded worker slots does not enqueue phantom jobs',async()=>{
 const {FracturePool}=await import('../../src/kinds/structure/advanced/fracture-pool.js');let created=0,terminated=0;
 const pool=new FracturePool({size:3,workerFactory:()=>{created++;return{terminate(){terminated++},postMessage(){throw Error('No job expected')}}}});
 pool.setConcurrency(2);assert.equal(pool.prewarm(),2);assert.equal(pool.prewarm(),2);assert.equal(created,2);assert.equal(pool.queue.length,0);pool.close();assert.equal(terminated,2)
});
test('preview saves and restores fractured state without stale geometry or event IDs',async()=>{
 const T=await import('three'),{ProductionSession}=await import('../../src/kinds/structure/production/session.js'),{LiveFractureClient}=await import('../../src/kinds/structure/advanced/live-fracture-client.js'),{FracturePool}=await import('../../src/kinds/structure/advanced/fracture-pool.js');
 const f=name=>()=>{const w=new Worker(new URL(name,import.meta.url),{type:'module'}),a={postMessage:(m,t)=>w.postMessage(m,t),terminate:()=>w.terminate()};w.on('message',data=>a.onmessage?.({data}));w.on('error',e=>a.onerror?.(e));return a};
 const pool=new FracturePool({size:1,workerFactory:f('./thread-fracture-worker.mjs'),enableGpu:false}),client=new LiveFractureClient({pool,uploadPerFrame:16}),scene=new T.Scene(),options={client,runtimeOptions:{workerFactory:f('./stress-worker-node.mjs')},deformationOptions:{workerFactory:f('./deformation-worker-node.mjs')}};
 const first=new ProductionSession(scene,options),second=new ProductionSession(scene,options);
 try{const a=await first.addRoom('a');await first.impact('a','door',a.meshes.get('door').position.toArray(),[0,0,1],200);const saved=first.save();first.dispose();await second.restore(saved);const room=second.rooms.get('a');assert.equal(room.rt.health.get('door'),0);assert.equal(room.meshes.get('door').visible,false);assert.ok(room.debris.records.size>1);assert.equal(room.debris.records.size,saved.rooms[0][5][0].fragments.length);await second.repair('a','door');assert.equal(room.rt.health.get('door'),100);assert.equal(room.meshes.get('door').visible,true)}finally{first.dispose();second.dispose();pool.close()}
});
