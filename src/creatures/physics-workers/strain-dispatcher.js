// Per-worker immutable topology cache; transferable base/solved Float64 data.
// Main thread retains authoritative source arrays for exact replay on failure.
import {fullStrainKey,fullSetup,fullPose,validateFullStrain,commitFullStrain} from './full-strain.js';
const meshKeys=['ea','eb','rest','low','high','low2','high2','weightA','weightB'];
export class StrainDispatcher{
 constructor(pool){this.pool=pool;this.cache=Array.from({length:pool?.size??0},()=>new Map());this.next=0;this.fullCache=Array.from({length:pool?.size??0},()=>new Map());this.stats={jobs:0,local:0,cacheHits:0,failures:0,fullJobs:0,fullCacheHits:0,fullFailures:0}}
 async solveBinding(strain,{gpu=null,useWorkers=true}={}){
  if(gpu?.healthy){
   const captured=strain.capture(),result=useWorkers?await this.solve(strain,captured):captured?strain.project(captured):null;
   return ()=>captured?strain.commitAsync(captured,result,gpu):strain.report;
  }
  if(!useWorkers){const captured=strain.capture(),result=captured?strain.project(captured):null;return ()=>captured?strain.commit(captured,result):strain.report}
  if(this.pool?.healthy){
   let key=null;try{key=fullStrainKey(strain)}catch{}
   if(key){
    const slot=(Number(strain.topologyKey.split('-').at(-1))||0)%this.pool.size,cache=this.fullCache[slot];
    const submit=async send=>{
     const {entries,transfer}=fullPose(strain);
     return this.pool.run('full-strain',{key,setup:send?fullSetup(strain):null,pose:entries,strength:1},{affinity:slot,transfer});
    };
    try{
     this.stats.fullJobs++;const cached=cache.has(key);if(cached)this.stats.fullCacheHits++;
     let result=await submit(!cached);if(result?.missing)result=await submit(true);
     validateFullStrain(strain,result,key);
     cache.delete(key);cache.set(key,true);if(cache.size>12)cache.delete(cache.keys().next().value);
     return ()=>commitFullStrain(strain,result,key);
    }catch{cache.delete(key);this.stats.fullFailures++}
   }
  }
  // Unsupported source attributes and worker failures retain full exact path.
  const captured=strain.capture(),result=await this.solve(strain,captured);
  return ()=>{if(captured)strain.commit(captured,result)};
 }
 async solve(strain,captured){
  if(!captured)return null;
  const local=()=>{this.stats.local++;return strain.project(captured)};
  if(!this.pool?.healthy)return local();
  // Balance stable actor affinity; all workers have the same numeric kernel.
  let hash=0;for(const c of captured.key)hash=(hash*31+c.charCodeAt(0))>>>0;
  const slot=hash%this.pool.size,cache=this.cache[slot],{key,work,params}=captured;
  const setup={mesh:Object.fromEntries(meshKeys.map(k=>[k,work[k]])),params:{...params}};
  const submit=async send=>{
   // Transfer a COPY. The private live work.base is never detached.
   const base=work.base.slice();
   return this.pool.run('strain',{key,setup:send?setup:null,base,strength:params.strength},{affinity:slot,transfer:[base.buffer]});
  };
  try{
   this.stats.jobs++;const cached=cache.has(key);if(cached)this.stats.cacheHits++;
   let result=await submit(!cached);if(result?.missing)result=await submit(true);
   if(!result||result.missing||!Number.isFinite(result.before)||!Number.isFinite(result.minBefore)||!Number.isInteger(result.moved)||result.moved<0||result.moved>params.inv.length||typeof result.corrected!=='boolean'||result.points?.length!==work.base.length||!result.points.every(Number.isFinite))throw Error('Invalid worker strain result');
   cache.delete(key);cache.set(key,true);if(cache.size>24)cache.delete(cache.keys().next().value);
   return result;
  }catch{cache.delete(key);this.stats.failures++;return local()}
 }
}
