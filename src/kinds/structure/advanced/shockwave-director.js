const stableKey=s=>{let a=2166136261,b=2246822519;for(let i=0;i<s.length;i++){a=Math.imul(a^s.charCodeAt(i),16777619);b=Math.imul(b^s.charCodeAt(i),3266489917)}return (a>>>0).toString(16)+(b>>>0).toString(16)};
import {ShockIndex,WAVE_LIMITS,validWave,waveSample,finite3} from './shockwave-model.js';
// Shared across all registered game structures. Physics adapter enumerates
// only already-active bodies with stable generation tokens.
export class ShockwaveDirector{
 constructor({visuals=null,effects=null,bodyAdapter=null}={}){
  this.index=new ShockIndex();this.worlds=new Map();this.waves=[];this.ledger=new Set();this.serial=0;this.visuals=visuals;this.effects=effects;this.bodyAdapter=bodyAdapter;this.level=0;this.inFlight=new Map();
  this.counts={accepted:0,duplicates:0,dropped:0,dispatched:0,committed:0,rejected:0,bodyKicks:0,peakWaves:0,peakTargets:0};
 }
 register(runtime,{resolvePoint=runtime.resolveEffectPoint,surfacePoint=null}={}){
  if(typeof resolvePoint!=='function'||this.worlds.has(runtime.structureKey)||this.worlds.size>=64)throw Error('Invalid shockwave world registration');
  this.worlds.set(runtime.structureKey,{runtime,resolvePoint,surfacePoint});runtime.waveDirector=this;
  try{this.refresh(runtime.structureKey)}catch(error){this.remove(runtime.structureKey);throw error}return ()=>this.remove(runtime.structureKey);
 }
 refresh(key){const w=this.worlds.get(key);if(!w)return 0;const records=[];for(const id of w.runtime.maximum.keys()){const point=w.resolvePoint(id);if(finite3(point))records.push([id,point])}return this.index.register(key,records)}
 refreshPiece(key,id){const w=this.worlds.get(key);return !!w&&w.runtime.maximum.has(id)&&this.index.update(key,id,w.resolvePoint(id))}
 remove(key){const w=this.worlds.get(key);if(w?.runtime.waveDirector===this)w.runtime.waveDirector=null;this.index.remove(key);this.worlds.delete(key)}
 submit(e,quality=this.level){
  if(!validWave(e))return false;if(this.ledger.has(e.id)){this.counts.duplicates++;return false}
  if(this.waves.length>=8){this.counts.dropped++;return false}
  const event={...e,origin:[...e.origin]},lim=WAVE_LIMITS[Math.max(0,Math.min(3,quality|0))],targets=this.index.query(event,lim.targets,(key,id)=>this.worlds.get(key)?.runtime.health.get(id)>0),bodies=[];
  if(this.bodyAdapter)for(const b of this.bodyAdapter.listActive(128).slice(0,128)){
   if(bodies.length>=lim.bodies)break;
   if(!finite3(b.point))continue;
   const s=waveSample(event.origin,b.point,event.radius,event.strength);if(s&&s.amount>.01)bodies.push({token:b.token,arrival:s.arrival});
  }
  this.ledger.add(event.id);if(this.ledger.size>1024)this.ledger.delete(this.ledger.values().next().value);
  this.waves.push({event,targets,bodies,age:0});this.counts.accepted++;this.counts.peakWaves=Math.max(this.counts.peakWaves,this.waves.length);this.counts.peakTargets=Math.max(this.counts.peakTargets,targets.length);
  try{this.visuals?.burst(event,quality);this.effects?.submit({world:'wave',piece:event.id,kind:'concrete',point:event.origin,normal:[0,1,0],damage:event.strength,broken:true,internal:false})}catch{this.counts.dropped++}
  return true;
 }
 tick(dt,quality=0){
  if(!Number.isFinite(dt)||dt<0)return;
  this.level=Math.max(0,Math.min(3,quality|0));let quota=WAVE_LIMITS[this.level].dispatch,kick=WAVE_LIMITS[this.level].bodies;this.visuals?.tick(dt);
  for(const wave of this.waves){
   wave.age+=dt;const e=wave.event;
   for(let i=wave.bodies.length-1;i>=0;i--){
    const b=wave.bodies[i];if(wave.age<b.arrival||kick<=0)continue;wave.bodies.splice(i,1);
    const point=this.bodyAdapter?.sample(b.token);if(!finite3(point))continue;
    const s=waveSample(e.origin,point,e.radius,e.strength);
    if(s&&this.bodyAdapter.kick(b.token,s.normal.map(x=>x*s.amount*5))===true){kick--;this.counts.bodyKicks++}
   }
   for(let i=0;i<wave.targets.length&&quota>0;){
    const r=wave.targets[i];if(wave.age<r.arrival)break;
    const w=this.worlds.get(r.world),runtime=w?.runtime;
    if(!runtime||runtime.health.get(r.id)<=0){wave.targets.splice(i,1);continue}
    if(runtime.inFlight||this.inFlight.has(r.world)){i++;continue}
    wave.targets.splice(i,1);
    let center;try{center=w.resolvePoint(r.id)}catch{}
    const fresh=finite3(center)?waveSample(e.origin,center,e.radius,e.strength):null;if(!fresh||fresh.amount<=.01)continue;
    quota--;this.counts.dispatched++;
    let p=center;try{const actual=w.surfacePoint?.(r.id,e.origin);if(finite3(actual))p=actual}catch{}
    const task=runtime.submitWave('wave:'+e.id+':'+stableKey(r.id),r.id,p,fresh,e.heat);
    this.inFlight.set(r.world,task);
    void task.then(()=>this.counts.committed++,()=>this.counts.rejected++).finally(()=>{if(this.inFlight.get(r.world)===task)this.inFlight.delete(r.world)});
   }
  }
  this.waves=this.waves.filter(w=>{if(w.age>3){this.counts.dropped+=w.targets.length+w.bodies.length;return false}return w.targets.length||w.bodies.length});
 }
 get stats(){return {...this.counts,active:this.waves.length,indexed:this.index.size,inFlight:this.inFlight.size}}
 dispose(){this.waves=[];for(const key of [...this.worlds.keys()])this.remove(key);this.index=new ShockIndex();this.visuals?.dispose()}
}
