// Backend choice changes scheduling only. Never use measured time to lower
// iterations, drop contacts, skip deformation or change animation tick rate.
const percentile=(a,q)=>[...a].sort((x,y)=>x-y)[Math.ceil(a.length*q)-1]??Infinity;
export class BackendPolicy{
 constructor({mode='auto',warmup=6,probeEvery=120}={}){
  if(!['auto','local','workers'].includes(mode)||!Number.isInteger(warmup)||warmup<2||!Number.isInteger(probeEvery)||probeEvery<10)throw Error('Invalid worker backend policy');
  this.mode=mode;this.warmup=warmup;this.probeEvery=probeEvery;this.buckets=new Map();this.last=null;
 }
 choose(key,{eligible=true}={}){
  if(!eligible||this.mode==='local'){this.last={key,backend:'local',reason:'local exact path'};return 'local'}
  if(this.mode==='workers'){this.last={key,backend:'workers',reason:'forced'};return 'workers'}
  let b=this.buckets.get(key);if(!b){b={local:[],workers:[],ticks:0};this.buckets.set(key,b);if(this.buckets.size>32)this.buckets.delete(this.buckets.keys().next().value)}
  b.ticks++;let backend,reason;
  // Interleaved warm-up prevents cache/JIT order from deciding the result.
  if(b.local.length<this.warmup||b.workers.length<this.warmup){backend=b.local.length<=b.workers.length?'local':'workers';reason='paired sample'}
  else{
   const l=percentile(b.local,.95),w=percentile(b.workers,.95);
   backend=w<l*.95?'workers':'local';reason='observed p95';
   if(b.ticks%this.probeEvery===0){backend=backend==='workers'?'local':'workers';reason='periodic exact comparison'}
  }
  this.last={key,backend,reason};return backend;
 }
 observe(key,backend,ms){
  const b=this.buckets.get(key);if(!b||!Number.isFinite(ms)||ms<0)return;
  const a=b[backend];a.push(ms);if(a.length>32)a.shift();
 }
 status(){const b=this.last&&this.buckets.get(this.last.key);return {...this.last,localP95:b?.local.length?percentile(b.local,.95):null,workerP95:b?.workers.length?percentile(b.workers,.95):null}}
}
