import {RIDER_CLIPS,CONTACTS} from './clips.js';
import {BONES,SEATED} from './poses.js';
import {axisAngle,product,slerp,identity} from '../quaternion.js';
import {clamp,smooth,finite} from '../core.js';
const RAD=Math.PI/180;
export function eulerQuaternion([x=0,y=0,z=0]){
 return product(product(axisAngle([1,0,0],x*RAD),axisAngle([0,1,0],y*RAD)),axisAngle([0,0,1],z*RAD));
}
const cache=new Map();
function cooked(name){
 if(cache.has(name))return cache.get(name);
 const c=RIDER_CLIPS[name];if(!c)throw Error('Missing rider clip '+name);
 const result={...c,keys:c.keys.map(f=>({...f,rotations:Object.fromEntries(BONES.map(b=>[b,eulerQuaternion(f.pose[b]??[0,0,0])]))}))};
 cache.set(name,result);return result;
}
export function sampleRiderClip(name,phase){
 finite(phase);const clip=cooked(name);phase=clamp(phase,0,1);
 const keys=clip.keys,i=keys.findIndex(k=>k.t>=phase);
 const b=keys[Math.max(0,i)],a=keys[Math.max(0,i-1)],u=b.t===a.t?0:smooth((phase-a.t)/(b.t-a.t));
 return {name,phase,rotations:Object.fromEntries(BONES.map(k=>[k,slerp(a.rotations[k],b.rotations[k],u)])),
 contacts:Object.fromEntries(CONTACTS.map((k,j)=>[k,a.contact[j]+(b.contact[j]-a.contact[j])*u]))};
}
export const transitionName=(rider)=>rider.mode==='mounting'?'mount'+(rider.water?'Water':'Ground')+(rider.side??'L'):rider.mode==='catch'?'mountAir'+(rider.side??'L'):rider.mode==='dismounting'?'dismount'+(rider.airExit?'Air':rider.water?'Water':'Ground')+(rider.side??'L'):null;
const cap=s=>s[0].toUpperCase()+s.slice(1);
export function selectRiderClip(rider,frame={}){
 const paired=transitionName(rider);if(paired)return {name:paired,phase:clamp(rider.elapsed/Math.max(.001,rider.duration),0,1)};
 if(rider.mode==='mounted'||rider.mode==='recovering'){
   const base=frame.name??'idle',brace='brace'+cap(base),ride='ride'+cap(base);
   return {name:RIDER_CLIPS[brace]?brace:RIDER_CLIPS[ride]?ride:'rideIdle',phase:frame.phase??0};
 }
 const name=rider.freeMotion==='swim'?'freeSwim':rider.freeMotion==='land'?'freeLand':rider.freeMotion==='stand'?'freeStand':rider.velocity?.[1]>1?'freeJump':'freeFall';
 return {name,phase:RIDER_CLIPS[name].loop?((rider.freeElapsed??0)/RIDER_CLIPS[name].duration)%1:clamp((rider.freeElapsed??0)/RIDER_CLIPS[name].duration,0,1)};
}
// Fixed-step blend. Contact curves are not cross-faded across transitions:
// hands/feet must release at the authored synchronized marker.
export class RiderAnimator{
 constructor(){this.current=null;this.from=null;this.elapsed=0;this.output=null}
 step(rider,frame,dt,forced=null){
  const {name,phase}=forced??selectRiderClip(rider,frame),next=sampleRiderClip(name,phase);
  if(this.current!==name){this.from=this.output;this.current=name;this.elapsed=0}
  this.elapsed+=dt;const u=smooth(this.elapsed/.12);
  if(this.from&&u<1)for(const b of BONES)next.rotations[b]=slerp(this.from.rotations[b],next.rotations[b],u);
  else this.from=null;
  this.output=next;return next;
 }
}
