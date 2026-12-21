import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {Worker} from 'node:worker_threads';
import {ProductionSession} from '../../src/kinds/structure/production/session.js';
import {FracturePool} from '../../src/kinds/structure/advanced/fracture-pool.js';
import {LiveFractureClient} from '../../src/kinds/structure/advanced/live-fracture-client.js';
import {selection} from '../../src/kinds/structure/production/architecture/catalog.js';
import {buildRegionalKit} from '../../src/kinds/structure/production/architecture/regions.js';
import {regionalLoader,stepRegions,unsupported} from '../../src/kinds/structure/production/architecture/region-runtime.js';

const worker=name=>()=>{
 const w=new Worker(new URL(name,import.meta.url),{type:'module'});
 const bridge={postMessage:(m,transfer)=>w.postMessage(m,transfer),terminate:()=>w.terminate()};
 w.on('message',data=>bridge.onmessage?.({data}));
 w.on('error',error=>bridge.onerror?.(error));
 return bridge;
};
function fixture(t){
 const pool=new FracturePool({size:1,enableGpu:false,workerFactory:worker('./thread-fracture-worker.mjs')});
 const client=new LiveFractureClient({pool,uploadPerFrame:16});
 const world=new ProductionSession(new T.Scene(),{client,
  runtimeOptions:{workerFactory:worker('./stress-worker-node.mjs')},
  deformationOptions:{workerFactory:worker('./deformation-worker-node.mjs')}});
 t.after(()=>{world.dispose();client.dispose();pool.close()});
 return world;
}

test('V58 landing survives one lost bearing and fractures across regions when its final support fails',async t=>{
 const world=fixture(t);
 const kit=await buildRegionalKit({...selection('tower'),building:{floors:5}},{legacy:false});
 await world.addAuthored(regionalLoader(kit));
 const base=world.rooms.get('room_a'),upper=world.rooms.get('region_level_1');
 const landing='stair_landing',ceiling=upper.rt.maximum.get(landing);
 const bridge=world.bridges.find(link=>link.e===upper&&link.piece===landing);
 assert.deepEqual(bridge.parents.map(p=>p.id).sort(),['front_header','post_left_front']);
 assert.ok(bridge.parents.every(p=>p.entry===base));
 const hit=async id=>{
  const mesh=base.meshes.get(id);
  const point=mesh.localToWorld(new T.Vector3(0,0,mesh.geometry.boundingBox.max.z));
  await world.impact('room_a',id,point.toArray(),[0,0,1],999);
  assert.equal(base.rt.health.get(id),0);
 };
 const sweep=async()=>{
  // The runtime checks at most 12 cross-region edges per admission.
  for(let i=0;i<Math.ceil(world.bridges.length/12);i++){
   stepRegions(world,.05);
   await Promise.all([...world.rooms.values()].map(e=>e.task));
   assert.equal(world.error,null);
  }
 };
 await hit('post_left_front');
 assert.equal(unsupported(bridge),false);
 await sweep();
 assert.equal(upper.rt.health.get(landing),ceiling);
 assert.ok(upper.meshes.get(landing).visible);
 assert.equal(upper.debris.records.size,0);
 await hit('front_header');
 assert.ok(unsupported(bridge));
 await sweep();
 assert.equal(upper.rt.health.get(landing),0);
 assert.equal(upper.meshes.get(landing).visible,false);
 assert.ok(upper.debris.records.size>=2);
 assert.equal(upper.rt.health.get('deck'),upper.rt.maximum.get('deck'));
 assert.equal(upper.rt.health.get('stair_start'),upper.rt.maximum.get('stair_start'));
 const sequence=upper.rt.sequence;
 await sweep();
 assert.equal(upper.rt.sequence,sequence,'an existing collapse must not be repeated');
});
