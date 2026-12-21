import * as T from 'three';
import {fractureGeometry,fractureGeometryAsync} from './live-fracture.js';
import {clusterGeometry} from './debris-lod.js';
import {FractureGpu} from './fracture-gpu.js';
import {decodeGeometry,encodeGeometry,transferGeometry} from './fracture-transport.js';

function options({hit,normal,matrix,options}){return {...options,hit:new T.Vector3(...hit),normal:new T.Vector3(...normal),matrix:new T.Matrix4().fromArray(matrix)}}
// Legacy JSON API retained for existing IDE consumers and tests.
export function runFractureJob(job){
 const g=new T.BufferGeometryLoader().parse(job.geometry);
 let result;
 try{
  result=fractureGeometry(g,options(job));
  if(!result)return null;
  return {...result,fragments:result.fragments.map(f=>({geometry:f.geometry.toJSON(),center:f.center.toArray(),triangles:f.triangles,volume:f.volume}))};
 }finally{g.dispose();result?.fragments.forEach(f=>f.geometry.dispose())}
}
export async function runBinaryJob(job,gpu=null){
 const g=decodeGeometry(job.geometry);let result;
 try{
  const start=performance.now(),before=gpu?{...gpu.stats}:null;
  result=await fractureGeometryAsync(g,options(job),gpu?input=>gpu.classify(input):null);
  if(!result)return {result:null,transfer:[]};
  const fragments=result.fragments.map(f=>({geometry:encodeGeometry(f.geometry),center:f.center.toArray(),triangles:f.triangles,volume:f.volume,lod:job.options.lod?clusterGeometry(f.geometry):null}));
  const stats=gpu?Object.fromEntries(Object.entries(gpu.stats).map(([k,v])=>[k,v-before[k]])):{dispatches:0,classified:0,fallbacks:0};
  return {result:{...result,fragments,stats:{...stats,workerMs:performance.now()-start}},transfer:fragments.flatMap(f=>[...transferGeometry(f.geometry),...(f.lod?[f.lod.index.buffer]:[])])};
 }finally{g.dispose();result?.fragments.forEach(f=>f.geometry.dispose())}
}
if(typeof self!=='undefined'&&typeof self.postMessage==='function'&&typeof document==='undefined'){
 let gpu=null;
 self.onmessage=async({data})=>{
  try{
   if(data.warmGpu){gpu??=new FractureGpu({minimum:data.gpuMinimum??2048});void gpu.warmup();return}
   if(data.binary){
    if(data.gpu&&!gpu)gpu=new FractureGpu({minimum:data.gpuMinimum??2048});
    const {result,transfer}=await runBinaryJob(data.job,data.gpu?gpu:null);
    self.postMessage({id:data.id,result},transfer);
   }else self.postMessage({id:data.id,result:runFractureJob(data.job)});
  }catch(e){self.postMessage({id:data.id,error:String(e.message)})}
 };
}
