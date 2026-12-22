import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {Worker} from 'node:worker_threads';
import {ProductionSession} from '../../src/kinds/structure/production/session.js';
import {FracturePool} from '../../src/kinds/structure/advanced/fracture-pool.js';
import {LiveFractureClient} from '../../src/kinds/structure/advanced/live-fracture-client.js';
import {selection} from '../../src/kinds/structure/production/architecture/catalog.js';
import {buildArchitectureKit} from '../../src/kinds/structure/production/architecture/kit.js';
import {regionalLoader} from '../../src/kinds/structure/production/architecture/region-runtime.js';
import {analyze} from '../../src/kinds/structure/production/architecture/skin/analyze.js';
import {generate,proposal,furnishing} from '../../src/kinds/structure/production/architecture/skin/generator.js';
import {roomPlan,roomsAfterLoss,frame} from '../../src/kinds/structure/production/architecture/skin/rooms.js';
import {interiorClash} from '../../src/kinds/structure/production/architecture/interior-rooms.js';
import {doorArcs,arcMeets,checkArcs} from '../../src/kinds/structure/production/architecture/interior-space.js';
import {solids} from '../../src/kinds/structure/production/architecture/skin/rooms.js';
import {validateSupport,collapse,initialHealth} from '../../src/kinds/structure/advanced/support-graph.js';
import {profileIds} from '../../src/kinds/structure/production/architecture/skin/profiles.js';
const stock=await buildArchitectureKit(selection('house','modern'),{legacy:false}),scan=await analyze(stock.files.get('current.glb'));
const WALLS=[{id:'inner',edge:1,floor:0,offset:3.1,door:{from:3,to:4}},{id:'upper',edge:1,floor:1,offset:3.1,door:{from:3,to:4,hinge:'from',swing:'toward'}}];
const review=(region='colonial',extra={partitions:WALLS})=>({...furnishing(scan,{...proposal(scan,'house_93',region),...extra}),owner:'MAZAT',license:'CC0-1.0',approved:true,replaceOpenings:true});
const read=(kit,name='skin-services.json')=>JSON.parse(new TextDecoder().decode(kit.files.get(name)));
const house=await generate(scan,review());
const runtime=id=>house.map.pieces.find(p=>p.logical===id);
for(const region of profileIds)test('furnished rooms and services work in '+region,async()=>{
 for(const partitions of [undefined,WALLS]){
  const {kit,entry,map}=await generate(scan,review(region,partitions?{partitions}:{})),j=read(kit),plan=read(kit,'skin-rooms.json'),{back}=frame(entry.options);
  assert.deepEqual(plan.problems,[]);assert(plan.rooms.every(r=>r.name&&r.use&&r.reachable));
  assert(kit.sections.every(s=>s.kit.rows.length<=96));
  const known=new Set(map.pieces.map(p=>p.logical)),inside=kit.sections.slice(1).flatMap(s=>s.kit.rows);
  assert.equal(interiorClash(kit.sections[0].kit.rows,inside,back,j.fixtures.map(f=>({...f,pieces:f.pieces.map(p=>p.split('/').at(-1))}))),null);
  for(const f of j.fixtures){
   assert(f.pieces.every(p=>known.has(p)));assert(f.kind==='lamp'||f.stand,f.id);assert(f.seats.every(s=>s.stand.length===3&&known.has(s.piece)));
   for(const need of f.needs)assert.equal(j.connections.filter(c=>c.to===f.id&&c.kind===need).length,1,f.id+' '+need);
  }
  // Every connection is one unbroken chain of touching pieces, allowing for sleeves.
  const by=new Map(inside.map(r=>[r.id,solids(r,back)[0]]));
  for(const c of j.connections){
   assert(c.pieces.every(p=>known.has(p)));const path=c.pieces.map(p=>by.get(p.split('/').at(-1)));
   for(let i=1;i<path.length;i++){
    const gap=(a,b)=>Math.max(...[0,1,2].map(k=>Math.max(a.min[k]-b.max[k],b.min[k]-a.max[k])));
    assert(path.slice(0,i).some(q=>gap(q,path[i])<(c.sleeves.length?.121:.001)),c.id+' breaks at '+c.pieces[i]);
   }
  }
  for(const arc of doorArcs(kit.allRows,back))for(const r of inside)for(const b of solids(r,back))assert(!arcMeets(arc,b,0),arc.id+' '+r.id);
 }
});
test('ids stay the same when another floor changes, and builds repeat exactly',async()=>{
 const again=await generate(scan,review());assert.equal(again.map.revision,house.map.revision);
 const r=review();r.rooms=r.rooms.map(q=>q.use==='bathroom'?{...q,use:'storage'}:q);
 const other=await generate(scan,r),ground=m=>m.pieces.filter(p=>p.section==='p0_interior_0').map(p=>p.logical);
 assert.deepEqual(ground(other.map).filter(p=>/living|kitchen/.test(p)&&!/run_|drop_/.test(p)),ground(house.map).filter(p=>/living|kitchen/.test(p)&&!/run_|drop_/.test(p)));
});
test('bad rooms, seats and doors are refused with the reason',async()=>{
 const bad=async(change,why)=>{const r=review();change(r);await assert.rejects(generate(scan,r),why)};
 await bad(r=>r.rooms.pop(),/room without a use at \[/);
 await bad(r=>r.rooms.push({...r.rooms[0],id:'copy'}),/same space/);
 await bad(r=>{r.rooms[0].use='cinema'},/choose a use/);
 await bad(r=>{r.rooms[0].at=[50,50]},/not on open floor/);
 await bad(r=>{r.rooms[0].id='bay_1'},/unique ID/);
 await bad(r=>{r.rooms[0].fixtures=['piano']},/list up to 8/);
 await bad(r=>{r.partitions[0]={...r.partitions[0],offset:1.6};r.rooms[1]={...r.rooms[1],at:[3,0],fixtures:['dining_table','bed','sofa']};r.rooms[0].at=[0,0]},/no reachable space for|meets a window/);
 await bad(r=>{r.partitions[1]={...r.partitions[1],door:{from:3,to:4,hinge:'from'}}},/leaf needs hinge/);
 // Two leaves that sweep the same floor.
 await bad(r=>{r.partitions=[WALLS[0],{id:'upper',edge:1,floor:1,offset:3.1,door:{from:2.9,to:3.9,hinge:'to',swing:'away'}},{id:'across',edge:0,floor:1,offset:4.1,from:1.8,to:4.84,door:{from:3.7,to:4.7,hinge:'to',swing:'toward'}}]},/swing into each other|blocked by|meets a window/);
});
test('an obstacle at a seat, exit or door is found',()=>{
 const {kit,entry}=house,j=read(kit),{back,turn}=frame(entry.options),rows=kit.allRows;
 const crate=(at,size)=>({id:'p0_crate',center:[at[0],at[1]+size[1]/2,at[2]],size,rotation:turn.toArray()});
 const sofa=j.fixtures.find(f=>f.kind==='sofa'),at=sofa.stand,ask=extra=>roomPlan([...rows,...extra],entry.options,{reach:[{id:'seat',floor:0,at:[at[0],at[2]]}]});
 assert.equal(ask([]).access.get('seat'),true);assert.equal(ask([crate(at,[.7,.8,.7])]).access.get('seat'),false);
 const front=rows.find(r=>r.motion&&!/part/.test(r.id)),exit=crate([front.center[0],.3,front.center[2]-Math.sign(front.center[2])*.6],[1.4,1,.5]);
 assert(roomPlan([...rows,exit],entry.options).problems.length>0);
 const leaf=rows.find(r=>/part_upper_door$/.test(r.id)),arc=doorArcs([leaf],back)[0].points[59];
 assert.throws(()=>checkArcs([leaf,crate([arc[0],3.1,arc[1]],[.2,1,.2])],back),/is blocked by p0_crate/);
});
test('fixtures fall with the floor that carries them',()=>{
 const {kit,entry}=house,deck=kit.rows.find(r=>/deck1_0$/.test(r.id)).id,{collapsed,plan}=roomsAfterLoss(kit,entry.options,[deck]);
 assert(collapsed.includes('bedroom_bed_frame')&&collapsed.includes('bathroom_toilet_seat'));
 assert(!collapsed.includes('kitchen_sink_top'));assert(!plan.rooms.some(r=>r.floor===1&&r.reachable));
});
test('no interior piece is loaded far enough to creep',()=>{
 for(const {id,kit} of house.kit.sections.slice(1)){
  const graph=validateSupport(kit.manifest,kit.profile),{loads}=collapse(graph,initialHealth(graph,.5),.5);
  for(const n of kit.profile.nodes)assert(loads[n.id]/n.capacity<.51,id+' '+n.id);
 }
});
const worker=name=>()=>{
 const w=new Worker(new URL(name,import.meta.url),{type:'module'}),bridge={postMessage:(m,transfer)=>w.postMessage(m,transfer),terminate:()=>w.terminate()};
 w.on('message',data=>bridge.onmessage?.({data}));w.on('error',error=>bridge.onerror?.(error));return bridge;
};
function session(t){
 const pool=new FracturePool({size:1,enableGpu:false,workerFactory:worker('./thread-fracture-worker.mjs')}),client=new LiveFractureClient({pool,uploadPerFrame:16});
 const s=new ProductionSession(new T.Scene(),{client,runtimeOptions:{workerFactory:worker('./stress-worker-node.mjs')},deformationOptions:{workerFactory:worker('./deformation-worker-node.mjs')}});
 t.after(()=>{s.dispose();client.dispose();pool.close()});return s;
}
const run=async(n,k)=>{for(let i=0;i<k;i++){n.tick(.1,0);await Promise.all([...n.session.rooms.values()].map(e=>e.task))}assert.equal(n.session.error,null)};
test('power loss, a cut wire, repair and reload in the live runtime',async t=>{
 const s=session(t),loader=regionalLoader(house.kit);await s.addAuthored(loader);
 const n=s.network,zone=f=>[...n.zones.values()].find(z=>z.floor===f),[a,b]=[zone(0),zone(1)];
 await run(n,1);assert.equal(n.zones.size,2);assert(a.lit&&b.lit&&a.loadOn&&b.powered&&a.pressure>0&&b.pressure>0);
 assert(n.command(a.key,'main'));assert(!a.lit&&!b.lit&&!a.loadOn);
 assert(n.command(a.key,'backup'));assert(a.lit&&b.lit,'the battery carries both floors');
 n.command(a.key,'backup');n.command(a.key,'main');assert(a.lit&&b.lit);
 // Cut the wire of one named appliance, found through its stable connection.
 const cut=read(house.kit).connections.find(c=>c.id==='power:kitchen_fridge').pieces.at(-1),{section,runtime:id}=runtime(cut),room='region_'+section,e=s.rooms.get(room);
 assert(await s.impact(room,id,e.rt.resolveEffectPoint(id),[0,0,1],1e4));await run(n,1);
 assert(a.tripped&&!a.powered&&!a.lit&&!b.powered);assert.equal(n.command(a.key,'reset'),false);
 const saved=structuredClone(s.save()),restored=session(t);await restored.restore(saved,loader);
 const m=restored.network,z=[...m.zones.values()].find(z=>z.floor===0);
 assert(z.tripped&&!z.lit);assert(restored.rooms.get(room).rt.health.get(id)<=0);
 assert(await restored.repair(room,id));assert(m.command(z.key,'reset'));
 assert([...m.zones.values()].every(z=>z.powered&&z.lit));
 // The service stays restored after another save and reload.
 const last=session(t);await last.restore(structuredClone(restored.save()),loader);assert([...last.network.zones.values()].every(z=>z.powered&&z.lit&&z.pressure>0));
});
