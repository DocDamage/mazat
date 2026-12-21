// Hardware presets are starting policies, not hardware detection or measured FPS.
const make=(id,minQuality,workers,physics,uploadBudget,ratio,stages)=>Object.freeze({id,minQuality,workers,physics,uploadBudget,ratio,stages});
export const PERFORMANCE_PROFILES=Object.freeze({
 auto:make('auto',0,2,48,2,1,4),
 desktop:make('desktop',0,4,48,2,1,4),
 integrated:make('integrated',1,2,32,1,.8,2),
 conservative:make('conservative',2,1,24,.75,.65,1)
});
export function performanceProfile(id='auto'){const p=PERFORMANCE_PROFILES[id];if(!p||!Object.hasOwn(PERFORMANCE_PROFILES,id))throw Error('Unknown performance profile');return p}
export const FRAME_BUDGETS=Object.freeze({gameplay:1.5,physics:3,effects:1,streaming:1,authority:.25,destruction:2,render:7,reserve:1.17});
// Fixed-size telemetry, no per-frame allocations or percentile sorts. All
// elapsed measurements are synchronous CPU durations, not GPU/render timing.
export class StageTimings{
 constructor(clock=()=>performance.now()){this.clock=clock;this.rows=Object.fromEntries(['utilities','gameplay','physics','effects','streaming','authority','destruction'].map(k=>[k,{last:0,peak:0,average:0,over:0,samples:0}]))}
 record(name,start){const r=this.rows[name],ms=this.clock()-start;if(!r||!Number.isFinite(ms)||ms<0)return;r.last=ms;r.peak=Math.max(r.peak,ms);r.average=r.samples?r.average*.9+ms*.1:ms;r.samples++;if(ms>FRAME_BUDGETS[name])r.over++}
 snapshot(){return Object.fromEntries(Object.entries(this.rows).map(([k,v])=>[k,{...v}]))}
}
// Yield after a bounded batch of collider/mesh admission. No yield in Node
// tests; the browser timer guarantees progress even in a hidden tab.
export const browserYield=()=>new Promise(resolve=>setTimeout(resolve,0));
export class AdmissionBudget{
 constructor({batch=4,ms=2,yieldWork=null,clock=()=>performance.now()}={}){this.batch=batch;this.ms=ms;this.yieldWork=yieldWork;this.clock=clock;this.start=clock();this.count=0;this.yields=0}
 async checkpoint(){if(!this.yieldWork)return;if(++this.count<this.batch&&this.clock()-this.start<this.ms)return;await this.yieldWork();this.yields++;this.count=0;this.start=this.clock()}
}
