import * as T from 'three';
import {fractureGeometry,fractureGeometryAsync} from './live-fracture.js';
import {FractureGpu} from './fracture-gpu.js';
// Run in a secure browser context during a loading/profile session.
// Never claim hardware acceleration unless dispatches > 0 and parity passes.
export async function benchmarkFractureGpu({major=48,minor=32,count=3,budget=16000}={}){
 const geo=new T.TorusGeometry(1,.22,minor,major);
 const options={hit:new T.Vector3(1.22,0,0),normal:new T.Vector3(1,0,0),seed:42,count,budget};
 const classifier=new FractureGpu({minimum:1});
 let cpu,gpu;
 try{
  const t=performance.now();cpu=fractureGeometry(geo,options);const cpuMs=performance.now()-t;
  const u=performance.now();gpu=await fractureGeometryAsync(geo,options,input=>classifier.classify(input));const gpuMs=performance.now()-u;
  const sign=x=>JSON.stringify(x&&{cuts:x.cuts,triangles:x.triangles,parts:x.fragments.map(f=>[f.center.toArray(),f.volume,Array.from(f.geometry.index.array),Array.from(f.geometry.attributes.position.array)])});
  return {cpuMs,gpuMs,dispatches:classifier.stats.dispatches,classified:classifier.stats.classified,parity:!!cpu&&!!gpu&&sign(cpu)===sign(gpu),hardwareExecuted:classifier.stats.dispatches>0};
 }finally{classifier.close();geo.dispose();for(const r of [cpu,gpu])r?.fragments.forEach(f=>f.geometry.dispose())}
}
