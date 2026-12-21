// Shared policy mirrors native quality presets. The host supplies real frame
// timings, not worker latency. Downshift quickly; recover slowly.
export const DEBRIS_PROFILES=Object.freeze([
 {physics:64,high:48,mid:128,far:512,near:24,medium:55,distant:150,workers:4,uploads:2,changes:4,shards:5,shadows:16},
 {physics:40,high:28,mid:96,far:384,near:19,medium:45,distant:125,workers:3,uploads:1,changes:3,shards:4,shadows:8},
 {physics:24,high:16,mid:64,far:256,near:14,medium:33,distant:100,workers:2,uploads:1,changes:2,shards:3,shadows:4},
 {physics:12,high:8,mid:32,far:128,near:10,medium:24,distant:80,workers:1,uploads:1,changes:1,shards:2,shadows:0}
].map(Object.freeze));
export class DebrisBudget{
 constructor({targetFps=60}={}){
  if(!Number.isFinite(targetFps)||targetFps<20||targetFps>240)throw Error('Invalid target FPS');
  this.target=1000/targetFps;this.ewma=this.target;this.level=0;this.slow=0;this.fast=0;
 }
 observe(ms,{backlog=0,active=0}={}){
  if(!Number.isFinite(ms)||ms<=0)return false;
  this.ewma+=.08*(Math.max(1,Math.min(100,ms))-this.ewma);
  const {physics}=this.limits;
  if(this.ewma>this.target*1.12||backlog>96||active>physics+8){this.slow++;this.fast=0}
  else if(this.ewma<this.target*1.035&&backlog<12&&active<=physics){this.fast++;this.slow=Math.max(0,this.slow-1)}
  else{this.slow=Math.max(0,this.slow-1);this.fast=0}
  const previous=this.level;
  if(this.slow>=8&&this.level<3){this.level++;this.slow=this.fast=0}
  else if(this.fast>=120&&this.level>0){this.level--;this.slow=this.fast=0}
  return previous!==this.level;
 }
 get limits(){return DEBRIS_PROFILES[this.level]}
}
