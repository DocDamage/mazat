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
import {validateZone} from '../../src/kinds/structure/production/utility-network.js';
import {makeZone,distribute,energize,flood,STEP} from '../../src/kinds/structure/production/utility-flow.js';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' != '+b);
const byFloor=(s,f)=>Array.from(s.network.zones.values()).find(z=>z.floor===f);
async function load(t,type='house',building={}){
 const s=fixture(t),kit=await buildRegionalKit({...selection(type),building},{legacy:false});
 const loader=regionalLoader(kit);
 await s.addAuthored(loader);
 return {s,loader,n:s.network};
}
async function work(n,k,q=0){
 for(let i=0;i<k;i++){
  n.tick(.1,q);
  await Promise.all([...n.session.rooms.values()].map(e=>e.task));
 }
 assert.equal(n.session.error,null);
}

test('V59 live wire damage trips a branch, ignites a thermal cell and automatic suppression cools it',async t=>{
 const {n,s}=await load(t,'tower',{floors:5}),z=byFloor(s,1),target=z.roles.fuel[0];
 const cell=()=>target.entry.rt.thermal.states.get(target.id);
 assert.ok(await n.strike(z.key,'wire'));
 await work(n,1,3);
 assert.ok(z.tripped&&z.arcing&&!z.powered&&cell().burning);
 assert.equal(n.stats().blackouts,4);
 assert.equal(n.command(z.key,'reset'),false);
 await work(n,2,3);assert.ok(z.spraying&&z.depth>0);
 await work(n,24,3);assert.ok(!cell().burning&&cell().heat<.35);
 assert.equal(n.stats().ignitions,1);assert.equal(n.stats().arcs,1);
 assert.ok(await n.strike(z.key,'wire',true));
 assert.ok(n.command(z.key,'reset'));assert.equal(n.stats().blackouts,0);
 assert.equal(n.command(z.key,'tap'),false);
});

test('V59 idle breaker prevents arcs, overload takes time, power stops a moving lift and backup resumes it',async t=>{
 const {s,n}=await load(t),z=byFloor(s,0);
 const drive=s.rooms.get('region_lift').mechanisms;
 const g=drive.order.find(g=>g.deck);
 assert.ok(drive.call(g.deck.id,1));
 const run=()=>{for(let i=0;i<62;i++)s.advanceMechanisms(1/60,0)};
 run();const before=g.value;assert.ok(before>0&&before<1);
 n.command(z.key,'main');run();near(g.value,before);assert.equal(g.reason,'Power outage');
 n.command(z.key,'backup');run();assert.ok(g.value>before);
 assert.ok(await n.strike(z.key,'generator'));assert.equal(n.stats().blackouts,2);
 n.command(z.key,'main');n.command(z.key,'breaker');
 assert.ok(await n.strike(z.key,'panel'));await work(n,2);assert.equal(n.stats().arcs,0);
 assert.ok(await n.strike(z.key,'panel',true));n.command(z.key,'breaker');
 n.command(z.key,'overload');await work(n,14);assert.ok(z.powered);
 await work(n,1);assert.ok(z.tripped&&!z.powered);assert.ok(!n.command(z.key,'reset'));
 n.command(z.key,'overload');assert.ok(n.command(z.key,'reset'));
});

test('V59 real burst spills down, shorts the lower floor, damages the building, conserves volume and drains by hand',async t=>{
 const {s,n}=await load(t),z=byFloor(s,1),ground=byFloor(s,0);
 n.command(z.key,'water');assert.ok(await n.strike(z.key,'pipe'));
 await work(n,10);assert.equal(z.depth,0);
 n.command(z.key,'water');await work(n,260);
 assert.ok(z.leaking&&ground.depth>.08&&ground.tripped);
 assert.ok(!n.command(ground.key,'reset'));
 assert.ok(n.stats().waterDamage>0);
 const m=n.stats();near(m.delivered-m.removed,m.water);
 n.command(z.key,'valve');assert.equal(z.flow,0);assert.equal(z.pressure,0);
 assert.ok(await n.strike(z.key,'pipe',true));n.command(z.key,'valve');
 assert.ok(!z.leaking&&z.pressure>0);
 for(const a of [z,ground])n.command(a.key,'drain');
 await work(n,1150);near(n.stats().water,0);
 assert.ok(n.command(ground.key,'reset'));assert.ok(ground.powered);
 near(n.metrics.delivered,n.metrics.removed);
});

test('V59 recovery preserves water and blackout without replaying faults, rejects bad depth and accepts older dry saves',async t=>{
 const {s,loader,n}=await load(t),z=byFloor(s,1);
 assert.ok(await n.strike(z.key,'pipe'));await work(n,12);
 n.command(z.key,'main');
 const saved=structuredClone(s.save()),restored=fixture(t);
 await restored.restore(saved,loader);
 const zone=byFloor(restored,1);near(zone.depth,z.depth);
 assert.ok(!zone.powered&&zone.leaking);assert.deepEqual(restored.network.stats(),n.stats());
 const bad=structuredClone(saved);bad.rooms[0][7][0].depth=Infinity;
 await assert.rejects(fixture(t).restore(bad,loader),/Invalid utility/);
 const old=structuredClone(saved);delete old.network;
 for(const row of old.rooms)row.length=7;
 const legacy=fixture(t);await legacy.restore(old,loader);assert.equal(legacy.network.stats().water,0);
});

test('V59 city lots isolate mains and physical water sources',async t=>{
 const {n}=await load(t,'city_block'),zones=[...n.zones.values()];
 assert.equal(zones.length,4);assert.ok(await n.strike(zones[0].key,'supply'));
 assert.equal(zones[0].pressure,0);
 n.command(zones[0].key,'main');assert.equal(n.stats().blackouts,1);
 assert.ok(zones.slice(1).every(z=>z.pressure===1&&z.powered));
 assert.equal(n.command('unknown','water'),false);
});

test('V59 bounded catch-up, wetness priority, malformed roles and small vs large bursts',async t=>{
 const {s,n}=await load(t),z=byFloor(s,0),r=z.roles.pipe[0];
 const max=r.entry.rt.maximum.get(r.id);
 r.entry.rt.health.set(r.id,max*.52);
 n.tick(50);assert.ok(z.leaking);near(n.stats().delivered,2*.48*.48*.1);
 const low=z.flow;
 r.entry.rt.health.set(r.id,0);n.tick(.1);assert.ok(z.flow>low);
 const base={id:'bay',grid:'a',floor:0,center:[0,0,0],size:[2,2],roles:{pipe:['pipe']}};
 assert.ok(validateZone(base,new Set(['pipe'])));
 for(const invalid of [{floor:20},{size:[0,1]},{roles:{pipe:['missing']}},{roles:{hack:[]}},{roles:{pipe:['pipe','pipe']}}])
  assert.throws(()=>validateZone({...base,...invalid},new Set(['pipe'])),/Invalid utility/);
});

test('V59 overflow exits shattered slabs without creating or losing water',()=>{
 const list=[0,1].map(f=>makeZone({floor:f,size:[2,2]},'z'+f,'local',[0,f*2.8,0]));
 const [a,b]=list,m={maxDepth:0,delivered:0,removed:0};b.depth=.35;
 b.roles.deck=[{entry:{rt:{health:new Map([['d',0]]),maximum:new Map([['d',100]])}},id:'d'}];
 for(let i=0;i<80;i++){energize(list,STEP,m);distribute(list,STEP,m);flood(list,STEP,m)}
 near(m.removed+4*(a.depth+b.depth),1.4);assert.ok(b.depth<.0001&&a.depth>.34);
});
