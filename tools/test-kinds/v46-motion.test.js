import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {Worker} from 'node:worker_threads';
import {ProductionSession} from '../../src/kinds/structure/production/session.js';
import {FracturePool} from '../../src/kinds/structure/advanced/fracture-pool.js';
import {LiveFractureClient} from '../../src/kinds/structure/advanced/live-fracture-client.js';
import {selection} from '../../src/kinds/structure/production/architecture/catalog.js';
import {buildArchitectureKit} from '../../src/kinds/structure/production/architecture/kit.js';
import {loadWallPreview} from '../../src/kinds/structure/production/wall-preview.js';
const worker=name=>()=>{const w=new Worker(new URL(name,import.meta.url),{type:'module'}),a={postMessage:(m,t)=>w.postMessage(m,t),terminate:()=>w.terminate()};w.on('message',data=>a.onmessage?.({data}));w.on('error',e=>a.onerror?.(e));return a};
function fixture(t){
 const pool=new FracturePool({size:1,enableGpu:false,workerFactory:worker('./thread-fracture-worker.mjs')});
 const client=new LiveFractureClient({pool,uploadPerFrame:16});
 const s=new ProductionSession(new T.Scene(),{client,runtimeOptions:{workerFactory:worker('./stress-worker-node.mjs')},
    deformationOptions:{workerFactory:worker('./deformation-worker-node.mjs')}});
 t.after(()=>{s.dispose();client.dispose();pool.close()});return s;
}
const source=async type=>loadWallPreview(await buildArchitectureKit(selection(type),{legacy:false}));
function advance(s,frames,quality=3){
 for(let i=0;i<frames;i++){const used=s.advanceMechanisms(1/60,quality);assert.ok(used<=[16,12,12,10][quality]);s.gameplay.tick(1/60)}
}
test('V46 all rooms share a hard pose limit; every escalator tread gets work and follows damage/lock interlocks',async t=>{
 const s=fixture(t),a=await s.addRoom('a',[0,0,0],await source('escalator')),b=await s.addRoom('b',[4,0,0],await source('escalator'));
 for(const e of [a,b])assert.ok(e.mechanisms.toggle('step0'));
 for(let q=0;q<4;q++){
  const members=[a,b].flatMap(e=>e.mechanisms.groups.get('escalator').members);
  const old=members.map(m=>m.applied);
  advance(s,24,q);assert.ok(members.every((m,i)=>m.applied!==old[i]));
 }
 const g=a.mechanisms.groups.get('escalator'),last=g.value;
 a.rt.health.set('motor_base',0);advance(s,5);assert.equal(g.value,last);
 a.rt.health.set('motor_base',100);a.mechanisms.toggle('step0',true);advance(s,5);assert.equal(g.value,last);
 a.mechanisms.toggle('step0',true);advance(s,5);assert.notEqual(g.value,last);
});
test('V46 elevator carries a passenger through a queued two-stop trip, saves midflight, dwells and dismounts',async t=>{
 const s=fixture(t),e=await s.addRoom('a',[2,0,3],await source('elevator')),g=e.mechanisms.groups.get('lift');
 assert.ok(s.gameplay.addActor('npc',[2,.93,3]));assert.ok(e.mechanisms.call('floor',1));assert.ok(e.mechanisms.call('floor',2));
 assert.equal(e.mechanisms.call('floor',3),false);advance(s,40);
 const a=s.gameplay.actors.get('npc');assert.equal(a.ride?.group,'lift');assert.ok(a.mesh.position.y>1.8);
 assert.equal(e.transport.exit('npc'),false);
 const save=s.save(),copy=fixture(t);await copy.restore(save,()=>source('elevator'));
 const moved=copy.rooms.get('a'),rider=copy.gameplay.actors.get('npc'),lift=moved.mechanisms.groups.get('lift');
 assert.deepEqual(moved.mechanisms.save(),e.mechanisms.save());assert.deepEqual(rider.ride,a.ride);
 advance(copy,65);assert.equal(lift.value,1);assert.ok(lift.dwell>0);advance(copy,195);
 assert.equal(lift.value,2);assert.ok(Math.abs(rider.mesh.position.y-6.53)<.001);assert.ok(moved.transport.exit('npc'));assert.equal(rider.ride,null);
 advance(copy,200);assert.ok(Math.abs(rider.mesh.position.y-6.53)<.001);
 assert.ok(rider.mesh.position.z>4.5);assert.equal(g.queue[0],2);
});
test('V46 escalator pickup, stop, recovery and automatic upper landing exit',async t=>{
 const s=fixture(t),e=await s.addRoom('a',[0,0,0],await source('escalator'));
 assert.ok(s.gameplay.addActor('npc',[0,.96,0]));assert.ok(e.mechanisms.toggle('step0'));advance(s,30);
 const a=s.gameplay.actors.get('npc'),p=a.mesh.position.clone();assert.ok(p.y>1.2&&p.z>.4);
 e.mechanisms.emergency('step0');advance(s,20);assert.ok(a.mesh.position.equals(p));
 e.mechanisms.emergency('step0',false);advance(s,330);assert.equal(a.ride,null);assert.ok(a.mesh.position.z>3);assert.ok(Math.abs(a.mesh.position.y-2.96)<.001);
});
test('V46 door swept obstruction and shaft obstruction stop movement and resume when clear',async t=>{
 const s=fixture(t),door=await s.addRoom('door',[0,0,0],await source('door'));
 assert.ok(s.gameplay.addActor('npc',[.2,.8,.2]));assert.ok(door.mechanisms.toggle('leaf0'));
 advance(s,20);const g=door.mechanisms.groups.get('door');assert.equal(g.reason,'Obstructed');assert.equal(g.value,0);
 s.gameplay.removeActor('npc');advance(s,100);assert.equal(g.value,1);
 const lift=await s.addRoom('elevator',[4,0,0],await source('elevator')),drive=lift.mechanisms.groups.get('lift');
 assert.ok(s.gameplay.addActor('npc',[4.85,.8,0]));assert.ok(lift.mechanisms.call('roof',2));
 advance(s,5);assert.equal(drive.reason,'Obstructed');assert.equal(drive.value,0);
 s.gameplay.removeActor('npc');advance(s,10);assert.ok(drive.value>0);
});

test('V46 platform dismount rests on the upper pad and rejects occupied exits',async t=>{
 const s=fixture(t),e=await s.addRoom('p',[1,0,3],await source('platform'));
 assert.ok(s.gameplay.addActor('pax',[1,1.73,3]));assert.ok(e.mechanisms.call('deck',1));
 advance(s,150);const a=s.gameplay.actors.get('pax');assert.ok(a.ride);
 assert.ok(s.gameplay.addActor('blocker',[2.9,3.13,3]));assert.equal(e.transport.exit('pax'),false);
 s.gameplay.removeActor('blocker');assert.ok(e.transport.exit('pax'));advance(s,200);
 assert.ok(Math.abs(a.mesh.position.y-3.13)<.001);assert.ok(a.mesh.position.x>2.5);
});
