const percentile=(a,q)=>[...a].sort((x,y)=>x-y)[Math.max(0,Math.ceil(a.length*q)-1)]??null;
const summary=a=>({p50:percentile(a,.50),p95:percentile(a,.95),p99:percentile(a,.99),max:a.length?Math.max(...a):null});
// Integrate with the host's sole RAF. Times include awaited CPU/GPU work;
// RAF intervals measure actual presented cadence indirectly (not GPU timer).
export class CrowdFrameProfiler{
 constructor({warmup=120,frames=600,targetHz=60}={}){
  if(!Number.isInteger(warmup)||warmup<0||!Number.isInteger(frames)||frames<1||frames>20000||!Number.isFinite(targetHz)||targetHz<=0)throw Error('Invalid frame profiler configuration');
  this.warmup=warmup;this.frames=frames;this.budget=1000/targetHz;this.reset();
 }
 reset(){this.seen=0;this.lastRaf=null;this.current=null;this.samples=[];this.debt=false;this.failures=0}
 begin(rafTimestamp){
  if(this.current||!Number.isFinite(rafTimestamp))throw Error('Invalid/concurrent profiling frame');
  const interval=this.lastRaf==null?null:rafTimestamp-this.lastRaf;if(interval!==null&&interval<0)throw Error('Non-monotonic RAF');
  this.lastRaf=rafTimestamp;this.current={start:performance.now(),interval,physics:0,gear:0,render:0};return this.current;
 }
 async stage(name,fn){
  if(!this.current||!['physics','gear','render'].includes(name))throw Error('Unexpected profiling stage');
  const t=performance.now();try{return await fn()}finally{this.current[name]+=performance.now()-t}
 }
 end({backlogSeconds=0,droppedSeconds=0,issues=0}={}){
  if(!this.current)throw Error('No profiling frame');
  const c=this.current;this.current=null;this.seen++;
  if(this.seen>this.warmup&&this.samples.length<this.frames){
   this.samples.push({interval:c.interval,physics:c.physics,gear:c.gear,render:c.render,total:performance.now()-c.start});
   this.debt ||= backlogSeconds>=1/60||droppedSeconds>0;this.failures+=Number(issues)||0;
  }
  return this.samples.length>=this.frames
 }
 report(){
  const a=this.samples,interval=a.map(x=>x.interval).filter(x=>x!==null),misses=interval.filter(x=>x>this.budget*1.5).length;
  const stages=Object.fromEntries(['physics','gear','render','total'].map(k=>[k,summary(a.map(x=>x[k]))]));
  const cadence=summary(interval),solver=summary(a.map(x=>x.physics+x.gear)),complete=a.length>=this.frames;
  return {complete,frames:a.length,targetFrameMs:this.budget,interval:cadence,stages,physicsAndGear:solver,misses,backlog:this.debt,qualityFailures:this.failures,
   // Nominal RAF may fluctuate slightly at 60Hz. The reported values are
   // unrounded; release sign-off also needs a GPU/presentation trace.
   pass:complete&&cadence.p95<=this.budget+.25&&stages.total.p95<=this.budget&&solver.p95<=8&&!this.debt&&!this.failures&&!misses};
 }
}
