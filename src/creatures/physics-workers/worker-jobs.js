import {solveRigJob} from './rig-job.js';
import {rebuildWorld} from './world-codec.js';
import {projectStrain} from './strain-kernel.js';
import {solveEquipmentJob} from './equipment-codec.js';
import {makeFullStrain,runFullStrain} from './full-strain.js';
import {unpackActors} from './rig-codec.js';
const cache=new Map(),fullCache=new Map(),rigCache=new Map(),limit=24;
let worldKey=null,world=null;
function cacheTopology(key,setup){
 if(setup){cache.delete(key);cache.set(key,setup);if(cache.size>limit)cache.delete(cache.keys().next().value)}
 const topology=cache.get(key);if(topology){cache.delete(key);cache.set(key,topology)}
 return topology;
}
export function handleJob({id,kind,payload}){
 try{
  if(kind==='rig'){
   if(payload.world!==worldKey){world=rebuildWorld(JSON.parse(payload.world));worldKey=payload.world}
   if(payload.setup){rigCache.delete(payload.key);rigCache.set(payload.key,unpackActors(payload.setup));if(rigCache.size>16)rigCache.delete(rigCache.keys().next().value)}
   const a=rigCache.get(payload.key);if(!a)return {message:{id,ok:true,result:{missing:true}},transfer:[]};
   rigCache.delete(payload.key);rigCache.set(payload.key,a);
   const result=solveRigJob(payload,world,a);return {message:{id,ok:true,result},transfer:[result.packed.buffer]};
  }
  if(kind==='strain'){
   const topology=cacheTopology(payload.key,payload.setup);
   if(!topology)return {message:{id,ok:true,result:{missing:true}},transfer:[]};
   const {mesh,params}=topology,n=params.inv.length,E=mesh.ea.length;
   const work={...mesh,base:payload.base,points:new Float64Array(n*3),ratios:new Float64Array(E),componentStats:new Float64Array(n*4),rejected:new Uint8Array(n)};
   const result=projectStrain(work,{...params,strength:payload.strength});
   return {message:{id,ok:true,result},transfer:[result.points.buffer]};
  }
  if(kind==='full-strain'){
   if(payload.setup){fullCache.get(payload.key)?.dispose();fullCache.delete(payload.key);fullCache.set(payload.key,makeFullStrain(payload.setup));if(fullCache.size>12){const first=fullCache.keys().next().value;fullCache.get(first).dispose();fullCache.delete(first)}}
   const s=fullCache.get(payload.key);if(!s)return {message:{id,ok:true,result:{missing:true}},transfer:[]};
   fullCache.delete(payload.key);fullCache.set(payload.key,s);
   const {result,transfer}=runFullStrain(s,payload.pose,payload.strength);return {message:{id,ok:true,result},transfer};
  }
  if(kind==='equipment'){const result=solveEquipmentJob(payload);return {message:{id,ok:true,result},transfer:[result.points.buffer]}}
  if(kind==='ping')return {message:{id,ok:true,result:1},transfer:[]};
  throw Error('Unknown worker job '+kind);
 }catch(e){return {message:{id,ok:false,error:String(e?.stack??e)},transfer:[]}}
}
