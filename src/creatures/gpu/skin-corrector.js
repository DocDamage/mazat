import {worldVertices} from '../collision/surface.js';
import {snapshotSkin} from './skin-input.js';
// Batch independent meshes into a single compute dispatch per microtask.
// No GPU work can mutate a live mesh. Only the validated CPU commit can.
export class GpuSkinCorrector{
 constructor(compute,{minVertices=128,maxVertices=65536,tolerance=0.000005}={}){
  if(!Number.isInteger(minVertices)||minVertices<1||!Number.isInteger(maxVertices)||maxVertices<minVertices||maxVertices>131072||!Number.isFinite(tolerance)||tolerance<=0||tolerance>0.000005)throw Error('Invalid GPU skin configuration');
  this.compute=compute;this.minVertices=minVertices;this.maxVertices=maxVertices;this.tolerance=tolerance;
  this.pending=[];this.scheduled=false;this.auditBuffers=new WeakMap();this.stats={jobs:0,batches:0,accepted:0,local:0,rejected:0,vertices:0,maxError:0};
 }
 get healthy(){return !!this.compute?.healthy}
 propose(snap){return new Promise((resolve,reject)=>{
  this.pending.push({snap,resolve,reject});if(!this.scheduled){this.scheduled=true;queueMicrotask(()=>this.flush())}
 })}
 flush(){
  this.scheduled=false;let group=[],n=0;
  for(const job of this.pending.splice(0)){
   if(n+job.snap.n>this.maxVertices&&group.length){void this.batch(group,n);group=[];n=0}
   group.push(job);n+=job.snap.n;
  }
  if(group.length)void this.batch(group,n)
 }
 async batch(group,n){
  try{
   const input=new Uint32Array(n*16),bones=new Float32Array(group.reduce((s,a)=>s+a.snap.bones.length,0));
   let at=0,bi=0;
   for(const {snap:s} of group){
    input.set(s.input,at*16);bones.set(s.bones,bi*12);
    for(let i=at;i<at+s.n;i++)for(let j=12;j<16;j++)input[i*16+j]+=bi;
    at+=s.n;bi+=s.bones.length/12;
   }
   this.stats.batches++;const result=await this.compute.run('inverse',[input,bones],n*16,n,Float32Array);
   if(result.length!==n*4)throw Error('Invalid GPU inverse result');
   at=0;for(const job of group){job.resolve(result.subarray(at*4,(at+job.snap.n)*4));at+=job.snap.n}
  }catch(e){for(const job of group)job.reject(e)}
 }
 async write(correction,base,solved){
  const local=()=>{this.stats.local++;return correction.write(base,solved)};
  if(!this.healthy||base.length<this.minVertices||base.length>this.maxVertices)return local();
  let s;try{s=snapshotSkin(correction,base,solved)}catch{return local()}
  if(!s||!s.moved)return local();
  this.stats.jobs++;
  const raw=correction.position.array,m=correction.mesh;
  let proposed=false;
  try{
   const out=await this.propose(s);
   // Host must lock source mutation during awaits. A changed transform or
   // geometry is a programming error, not a valid stale local replay.
   if(m.geometry!==correction.geometry||s.currentStamp()!==s.stamp||raw.some((v,i)=>v!==s.raw[i]))throw Error('Stale GPU skin input');
   if(out.length!==s.n*4)throw Error('Incomplete GPU correction');
   for(let i=0;i<s.n;i++)if(out[i*4+3]!==1||![out[i*4],out[i*4+1],out[i*4+2]].every(Number.isFinite))throw Error('GPU inverse singular or invalid');
   proposed=true;
   for(let i=0;i<s.n;i++){raw[i*3]=out[i*4];raw[i*3+1]=out[i*4+1];raw[i*3+2]=out[i*4+2]}
   // Every vertex is checked in double precision with the exact original
   // skinning, including morph targets and bind modes. Error tolerance is
   // at most five micrometres. Do not use GPU positions for contact queries.
   const actual=worldVertices(m,this.auditBuffers.get(correction));this.auditBuffers.set(correction,actual);const f=new Float32Array(s.input.buffer),tol2=this.tolerance**2;
   let max=0;
   for(let i=0;i<s.n;i++){
    const expected=f[i*16+7]===0?base[i]:solved[i],error=actual[i].distanceToSquared(expected);
    if(!Number.isFinite(error)||error>tol2)throw Error('GPU skin audit rejected correction');
    max=Math.max(max,Math.sqrt(error));
   }
   correction.position.needsUpdate=true;
   if(m.userData?.mazatCollision?.recomputeNormals&&!correction.geometry.morphAttributes.normal?.length&&!correction.geometry.attributes.tangent)correction.geometry.computeVertexNormals();
   this.stats.maxError=Math.max(this.stats.maxError,max);this.stats.accepted++;this.stats.vertices+=s.n;return Object.defineProperty({singular:0},'auditedWorld',{value:actual});
  }catch(e){
   if(proposed){raw.set(s.raw);correction.position.needsUpdate=true}
   this.stats.rejected++;
   if(m.geometry!==correction.geometry||s.currentStamp()!==s.stamp||raw.some((v,i)=>v!==s.raw[i]))throw Error('Skin changed during GPU dispatch; retry at a stable frame boundary',{cause:e});
   return local();
  }
 }
}
