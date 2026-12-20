import {ComputeDevice} from './device.js';
import {GpuSkinCorrector} from './skin-corrector.js';
import {GpuArmorBroadphase} from './armor-broadphase.js';
import {GpuPolicy} from './policy.js';
import {cpuPairs,gpuPairs} from './broadphase.js';
// A single shared accelerator per scene. No WebGPU renderer migration.
export class GpuAcceleration{
 static async create(options={}){
  const compute=await ComputeDevice.create(options);if(!compute)return null;
  try{
   // Real startup known-answer checks. Compilation alone is not a proof that
   // the driver executed our layouts correctly.
   const boxes=[[0,0,0,1,1,1],[1,0,0,2,1,1],[5,5,5,6,6,6]];
   const pairs=await gpuPairs(compute,boxes,{verify:true});
   if(pairs.length!==1)throw Error('GPU pair startup check');
   const input=new Uint32Array(16),f=new Float32Array(input.buffer);f.set([1,2,3,0,.125,.25,-.5,1,1,0,0,0]);
   const matrix=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0]);
   const out=await compute.run('inverse',[input,matrix],16,1,Float32Array);
   if(out.length!==4||out[0]!==1.125||out[1]!==2.25||out[2]!==2.5||out[3]!==1)throw Error('GPU inverse startup check');
   const q=new Int32Array([0,0,0,10,10,10,0,0]),field=new Int32Array([10,0,0,20,10,10,0,0,11,0,0,20,10,10,0,0]);
   const flags=await compute.run('contact-flags',[q,field],8,2,Uint32Array);
   if(flags.length!==2||flags[0]!==1||flags[1]!==0)throw Error('GPU armor startup check');
   return new GpuAcceleration(compute,options);
  }catch(e){compute.disable(String(e.message??e));options.onUnavailable?.(compute.reason);return null}
 }
 constructor(compute,{mode='auto',minActors=16,verifyPairs=false,...skin}={}){
  if(!Number.isInteger(minActors)||minActors<2||minActors>512)throw Error('Invalid GPU broad phase threshold');
  this.compute=compute;this.mode=mode;this.minActors=minActors;this.verifyPairs=verifyPairs;
  this.pairPolicy=new GpuPolicy(mode);this.skinPolicy=new GpuPolicy(mode);this.gearPolicy=new GpuPolicy(mode);
  this.skin=new GpuSkinCorrector(compute,skin);this.armor=new GpuArmorBroadphase(compute);this.stats={pairJobs:0,pairFallbacks:0,pairCandidates:0};
 }
 get healthy(){return !!this.compute?.healthy}
 async pairs(boxes){
  const key=String(Math.ceil(boxes.length/8)),use=this.pairPolicy.choose(key,this.healthy&&(this.mode==='force'||boxes.length>=this.minActors));
  const start=performance.now();
  try{
   if(!use)return cpuPairs(boxes);
   this.stats.pairJobs++;const pairs=await gpuPairs(this.compute,boxes,{verify:this.verifyPairs});this.stats.pairCandidates+=pairs.length;return pairs;
  }catch(e){this.stats.pairFallbacks++;this.compute.disable?.(String(e.message??e));return cpuPairs(boxes)}
  finally{this.pairPolicy.observe(key,use,performance.now()-start)}
 }
 status(){return {healthy:this.healthy,reason:this.compute?.reason,adapter:this.compute?.adapterInfo,mode:this.mode,pairs:{...this.stats,policy:this.pairPolicy.status()},skin:{...this.skin.stats,policy:this.skinPolicy.status()},armor:{...this.armor.stats},gearPolicy:this.gearPolicy.status(),compute:{...this.compute?.stats}}}
 close(){this.compute?.close()}
}
