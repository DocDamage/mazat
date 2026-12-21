import {FX_LIMITS,channels} from './destruction-fx-profile.js';
import {DestructionParticles} from './destruction-particles.js';
import {DebrisBudget} from './debris-budget.js';
const finite3=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
export class DestructionFX{
 constructor({root,particles=null,audio=null}={}){
  this.particles=particles??new DestructionParticles(root);this.audio=audio;this.pending=new Map();this.policy=new DebrisBudget();this.clock=0;this.bursts=[];this.level=0;
  this.counts={accepted:0,dropped:0,merged:0,bursts:0,sounds:0,peakParticles:0,peakEmitters:0,peakQueue:0,peakVoices:0};
 }
 submit(e){
  if(!e||!finite3(e.point)||!finite3(e.normal)||!Number.isFinite(e.damage)||e.damage<=0)return false;
  const row={...e,point:[...e.point],normal:[...e.normal],damage:Math.min(1,e.damage),stamp:this.clock};
  const key=e.world+'/'+e.piece,old=this.pending.get(key);
  if(old){if(row.damage>old.damage)this.pending.set(key,row);this.counts.merged++;return true}
  if(this.pending.size>=64){this.counts.dropped++;return false}
  this.pending.set(key,row);this.counts.accepted++;this.counts.peakQueue=Math.max(this.counts.peakQueue,this.pending.size);return true;
 }
 tick(dt,view,{frameMs=dt*1000,quality=0,pixelScale=550}={}){
  if(!Number.isFinite(dt)||dt<0||!view)return;
  this.clock+=dt;this.policy.observe(frameMs,{backlog:this.pending.size,active:0});this.level=Math.max(this.policy.level,Math.max(0,Math.min(3,quality|0)));
  const lim=FX_LIMITS[this.level];this.particles.tick(dt,pixelScale);this.bursts=this.bursts.filter(t=>t>this.clock);
  for(const [k,e] of this.pending)if(this.clock-e.stamp>.25){this.pending.delete(k);this.counts.dropped++}
  const ranked=[...this.pending].sort((a,b)=>b[1].damage-a[1].damage).slice(0,lim.events);
  for(const [key,e] of ranked){
   this.pending.delete(key);
   if(Math.hypot(view.x-e.point[0],view.y-e.point[1],view.z-e.point[2])>lim.range){this.counts.dropped++;continue}
   for(const ch of channels(e)){
    if(this.bursts.length>=lim.emitters)break;
    const count=Math.min(48,lim.particles-this.particles.active,Math.max(2,Math.round(ch[1]*lim.density*Math.max(.4,Math.min(1.4,.4+e.damage)))));
    if(count<2)break;
    const actual=this.particles.emit(e,ch,count);
    if(actual){this.bursts.push(this.clock+ch[2]);this.counts.bursts++}
   }
   if(this.audio?.play(e,lim.voices))this.counts.sounds++;
  }
  this.counts.peakParticles=Math.max(this.counts.peakParticles,this.particles.active);this.counts.peakEmitters=Math.max(this.counts.peakEmitters,this.bursts.length);this.counts.peakVoices=Math.max(this.counts.peakVoices,this.audio?.active??0);
 }
 get stats(){return {...this.counts,quality:this.level,queued:this.pending.size,particles:this.particles.active,emitters:this.bursts.length,voices:this.audio?.active??0}}
 dispose(){this.pending.clear();this.bursts=[];this.particles.dispose();this.audio?.dispose()}
}
