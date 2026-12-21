import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {Worker} from 'node:worker_threads';
import {fractureGeometry,fractureGeometryAsync} from '../../src/kinds/structure/advanced/live-fracture.js';
import {FractureGpu,encodeClassification} from '../../src/kinds/structure/advanced/fracture-gpu.js';
import {FracturePool} from '../../src/kinds/structure/advanced/fracture-pool.js';
import {encodeGeometry,transferGeometry,decodeGeometry} from '../../src/kinds/structure/advanced/fracture-transport.js';
import {LiveFractureClient} from '../../src/kinds/structure/advanced/live-fracture-client.js';

const geo=new T.BoxGeometry(2,3,.25),hit=new T.Vector3(.3,1,.125),normal=new T.Vector3(0,0,1),opts={hit,normal,seed:42,count:5,budget:1000};
function fakeGpu({bad=false,fail=false}={}){
 return {healthy:true,close(){this.healthy=false},async run(_name,[p,q],_bytes,count){
  if(fail)throw Error('lost');if(bad)return new Int32Array(count).fill(9);
  assert.equal(new Uint32Array(q.buffer)[8],count);
  const out=new Int32Array(count);
  for(let i=0;i<count;i++){
   const ds=[0,1,2].map(j=>{const k=i*12+j*4;return (p[k]-q[0])*q[4]+(p[k+1]-q[1])*q[5]+(p[k+2]-q[2])*q[6]});
   if(Math.min(...ds)>.001)out[i]=1;else if(Math.max(...ds)<-.001)out[i]=-1;
  }
  return out;
 }};
}
const signature=r=>({cuts:r.cuts,triangles:r.triangles,fragments:r.fragments.map(f=>[f.volume,...f.geometry.attributes.position.array,...f.geometry.index.array])});
test('conservative GPU side classifier leaves exact output identical to CPU',async()=>{
 const cpu=fractureGeometry(geo,opts),g=new FractureGpu({minimum:1,compute:fakeGpu()});
 const gpu=await fractureGeometryAsync(geo,opts,x=>g.classify(x));
 assert.deepEqual(signature(gpu),signature(cpu));assert.ok(g.stats.dispatches>0&&g.stats.classified>0);
});
test('GPU failure, invalid mask and unavailable adapter fall back to exact CPU',async()=>{
 const cpu=signature(fractureGeometry(geo,opts));
 for(const compute of [fakeGpu({bad:true}),fakeGpu({fail:true}),null]){
  const g=new FractureGpu({minimum:1,compute,gpu:null});
  assert.deepEqual(signature(await fractureGeometryAsync(geo,opts,x=>g.classify(x))),cpu);assert.ok(g.stats.fallbacks>0);
 }
});
const workerURL=new URL('./thread-fracture-worker.mjs',import.meta.url);
function nodeWorker(){
 const w=new Worker(workerURL);
 const adapter={postMessage:(message,transfer)=>w.postMessage(message,transfer),terminate:()=>w.terminate()};
 w.on('message',data=>adapter.onmessage?.({data}));w.on('error',error=>adapter.onerror?.(error));return adapter;
}
const job=()=>{const geometry=encodeGeometry(geo,{copy:true,singleMaterial:true});return [{geometry,hit:hit.toArray(),normal:normal.toArray(),matrix:new T.Matrix4().toArray(),options:{count:5,budget:1000,seed:42}},transferGeometry(geometry)]};
test('persistent pool runs four actual Node workers and transfers results without detaching live mesh',async()=>{
 let created=0;const pool=new FracturePool({size:4,enableGpu:false,workerFactory:()=>{created++;return nodeWorker()}});
 try{
  const requests=Array.from({length:8},()=>pool.submit(...job()));
  const results=await Promise.all(requests.map(x=>x.promise));
  assert.equal(created,4);assert.equal(geo.attributes.position.array.byteLength,288);
  assert.ok(results.every(r=>r.fragments.length===5&&r.triangles<=1000));
  for(const r of results){const g=decodeGeometry(r.fragments[0].geometry);assert.equal(g.index.count/3,r.fragments[0].triangles);g.dispose()}
 }finally{pool.close()}
});
test('browser client stages geometry, reserves global budget and cancels stale transforms',async()=>{
 const pool=new FracturePool({size:2,enableGpu:false,workerFactory:nodeWorker});
 const client=new LiveFractureClient({pool,maxLiveTriangles:1200});
 const mesh=new T.Mesh(geo,new T.MeshBasicMaterial()),intersection={point:hit,face:{normal}};
 try{
  let pending=client.cut(mesh,intersection,{budget:1000});
  assert.equal(await client.cut(mesh,intersection,{budget:1000}),null);
  mesh.position.x=1;
  assert.equal(await pending,null);assert.equal(client.reservedTriangles,0);
  mesh.position.x=0;
  const result=await client.cut(mesh,intersection,{budget:1000});assert.ok(result);assert.equal(client.liveTriangles,result.triangles);
  result.dispose();result.dispose();assert.equal(client.liveTriangles,0);
 }finally{client.dispose();pool.close()}
});
test('actual worker transfers indexed LODs and adaptive client owns/disposes them',async()=>{
 const pool=new FracturePool({size:2,enableGpu:false,workerFactory:nodeWorker});
 const client=new LiveFractureClient({pool,maxLiveTriangles:25000});
 const dense=new T.BoxGeometry(2,3,.25,12,12,3);
 const mesh=new T.Mesh(dense,new T.MeshBasicMaterial());
 try{
  pool.setConcurrency(1);
  const r=await client.cut(mesh,{point:hit,face:{normal}},{count:3,budget:18000,lod:true});
  assert.ok(r&&r.fragments.length>=2);
  assert.ok(r.fragments.some(f=>f.lodGeometry&&f.lodTriangles<f.triangles));
  for(const f of r.fragments)if(f.lodGeometry)assert.ok(f.lodGeometry.index.array.every(i=>i<f.mesh.geometry.attributes.position.count));
  r.dispose();assert.equal(client.liveTriangles,0);
 }finally{client.dispose();pool.close();dense.dispose();mesh.material.dispose()}
});
