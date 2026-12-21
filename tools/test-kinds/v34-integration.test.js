import test from 'node:test';
import assert from 'node:assert/strict';
import {AvatarAssetStore} from '../../src/kinds/structure/production/avatar-storage.js';
import {validateAvatarContainer} from '../../src/kinds/structure/production/avatar.js';
import {ShockIndex} from '../../src/kinds/structure/advanced/shockwave-model.js';
import {RegionStreamer} from '../../src/kinds/structure/production/region-streamer.js';
import {Authority} from '../../src/kinds/structure/production/replication.js';
import {NavigationGrid} from '../../src/kinds/structure/production/navigation.js';
import {FrameGovernor} from '../../src/kinds/structure/production/render-budget.js';
const mem=()=>{const m=new Map();return {m,getItem:k=>m.get(k),putBatch:rows=>{for(const [k,v] of rows)m.set(k,structuredClone(v))}}};
test('avatar content addressing, deduplication, corruption detection and hard storage cap',async()=>{
 const store=mem(),assets=new AvatarAssetStore(store,{maxAssets:1}),b=new Uint8Array([1,2,3]).buffer,id=await assets.put(b);
 assert.equal(await assets.put(b),id);assert.deepEqual(new Uint8Array(await assets.get(id)),new Uint8Array(b));await assert.rejects(assets.put(new Uint8Array([4]).buffer),/full/);
 store.m.set('avatar:'+id,new Uint8Array([1,2,4]).buffer);await assert.rejects(assets.get(id),/corrupted/);assert.equal(await assets.put(b),id)
});
test('GLB import rejects remote assets and malformed bytes before parser allocation',()=>{
 const glb=j=>{const b=new TextEncoder().encode(JSON.stringify(j)),a=new ArrayBuffer(20+b.length),v=new DataView(a);v.setUint32(0,0x46546c67,true);v.setUint32(4,2,true);v.setUint32(8,a.byteLength,true);v.setUint32(12,b.length,true);v.setUint32(16,0x4e4f534a,true);new Uint8Array(a,20).set(b);return a};
 assert.throws(()=>validateAvatarContainer(glb({images:[{uri:'https://example.com/image.png'}]})),/External/);assert.throws(()=>validateAvatarContainer(new ArrayBuffer(20)),/container/);
 assert.deepEqual(validateAvatarContainer(glb({asset:{version:'2.0'}})).asset,{version:'2.0'})
});
test('single moving shock index entry updates cell without disturbing other structure records',()=>{
 const i=new ShockIndex();i.register('a',[['door',[1,0,0]],['wall',[2,0,0]]]);i.register('b',[['wall',[3,0,0]]]);
 assert.ok(i.update('a','door',[12,0,0]));assert.equal(i.size,3);const e={origin:[0,0,0],radius:4,strength:1};
 assert.equal(i.query(e,8).some(r=>r.id==='door'),false);assert.ok(i.query(e,8).some(r=>r.world==='b'));assert.ok(i.query({...e,origin:[12,0,0]},8).some(r=>r.id==='door'));
});
test('region streamer hysteresis, pinned primary/occupied room, bounded async actions',async()=>{
 const rooms=new Map([['a',{}],['b',{}]]),actors=new Map(),calls=[];
 const session={rooms,primaryRoom:'a',gameplay:{actors},settled:()=>true,unloadRoom:async id=>{calls.push('out '+id);rooms.delete(id)},reloadRoom:async id=>{calls.push('in '+id);rooms.set(id,{})}};
 const r=new RegionStreamer(session,{enter:5,exit:10,interval:.1});r.register('a',[0,0,0],{});r.register('b',[20,0,0],{});r.enabled=true;
 actors.set('npc',{mesh:{position:{x:20,z:0}}});r.tick(.1,{x:0,z:0});assert.equal(calls.length,0);actors.clear();r.tick(.1,{x:0,z:0});await r.pending;assert.deepEqual(calls,['out b']);r.tick(.1,{x:12,z:0});assert.equal(calls.length,1);r.tick(.1,{x:20,z:0});await r.pending;assert.deepEqual(calls,['out b','in b'])
});
test('authority publishes autonomous world changes once and catch-up history remains ordered',()=>{
 let hp=100;const a=new Authority(()=>({hp}),()=>({hp}));assert.equal(a.publish().revision,1);assert.equal(a.publish(),null);hp=80;assert.equal(a.publish().revision,2);assert.deepEqual(a.since(0).packets.map(x=>x.delta.hp),[100,80])
});
test('navigation occupancy replacement avoids revision churn and reusable BFS finds detour',()=>{
 const n=new NavigationGrid(4,4),next=new Uint8Array(16);next[1]=1;assert.ok(n.replace(next));assert.equal(n.revision,1);assert.equal(n.replace(next),false);assert.equal(n.route([0,0],[2,0]).length,5);assert.equal(n.route([0,0],[0,3]).length,4)
});
test('startup latency reported independently from steady-state frame timing',()=>{
 const g=new FrameGovernor();g.noteStartup(2000);for(let i=0;i<20;i++)g.sample(16);assert.equal(g.timing.startupMs,2000);assert.equal(g.timing.max,16);assert.equal(g.timing.overBudget,0)
});
test('portable binary archives transfer the real content-referenced bytes and reject corruption',async()=>{
 const {portableState,readPortableState}=await import('../../src/kinds/structure/production/avatar-storage.js');
 const a=new AvatarAssetStore(mem()),b=new AvatarAssetStore(mem()),bytes=new Uint8Array([1,2,3,4]).buffer,id=await a.put(bytes),state={version:2,actors:[['rig',[0,0,0],{asset:id}]],rooms:[],serial:0};
 const blob=await portableState(state,a);assert.deepEqual(await readPortableState(blob,b),state);assert.deepEqual(new Uint8Array(await b.get(id)),new Uint8Array(bytes));
 const changed=new Uint8Array(await blob.arrayBuffer());changed[changed.length-1]^=1;await assert.rejects(readPortableState(new Blob([changed]),b),/checksum/)
});
