import {add,sub,mul,len,vec,finite,smooth,mix} from './core.js';
import {identity,quat,slerp,rotate} from './quaternion.js';
import {DEFAULT_PROFILE,transferPosition,transferRotation,freeOrientation} from './rider/pairing.js';
import {transitionName} from './rider/sample.js';
import {RIDER_CLIPS} from './rider/clips.js';
export class SeatRegistry {
 constructor(){this.claims=new Map()}
 claim(seat,rider){if(!seat||!rider||this.claims.has(seat)||[...this.claims.values()].includes(rider))return false;this.claims.set(seat,rider);return true}
 owns(seat,rider){return this.claims.get(seat)===rider}
 release(seat,rider){if(this.owns(seat,rider))this.claims.delete(seat)}
}
export function sweptCatch(a0,a1,b0,b1,radius,maxRelativeSpeed,dt){
 [a0,a1,b0,b1].forEach(vec);finite(radius,0);finite(maxRelativeSpeed,0);finite(dt,1e-6);
 const r=sub(a0,b0),d=sub(sub(a1,a0),sub(b1,b0)),dd=d.reduce((s,v)=>s+v*v,0),dot=r.reduce((s,v,i)=>s+v*d[i],0);
 const t=dd?Math.max(0,Math.min(1,-dot/dd)):0;
 return len(add(r,mul(d,t)))<=radius&&len(d)/dt<=maxRelativeSpeed?{fraction:t,point:mix(b0,b1,t)}:null;
}
export class PairedRider {
 constructor({registry=new SeatRegistry(),id='rider',position=[0,0,0],mass=75,radius=.24}={}){
  this.registry=registry;this.id=id;this.mass=finite(mass,1);this.radius=finite(radius,.05,2);this.position=vec(position);
  this.rotation=identity();this.velocity=[0,0,0];this.mode='free';this.cooldown=0;this.seat=null;
  this.events=[];this.contact=0;this.elapsed=0;this.freeElapsed=0;this.freeMotion='stand';this.side='L';this.profile=DEFAULT_PROFILE;
 }
 mount({seatId,seat,entry,world,maxMass,air=false,water=false,catchResult=null,side='L',profile=DEFAULT_PROFILE}){
  if(this.mode!=='free'||this.cooldown>0||this.mass>maxMass||!seat||!entry||!['L','R'].includes(side))return false;
  if(air&&!catchResult)return false;
  const p=air?vec(catchResult.point):vec(entry.position);
  if(len(sub(p,this.position))>(air?.6:2.5)||!world.clear(this.position,p,this.radius))return false;
  if(!this.registry.claim(seatId,this.id))return false;
  this.seat=seatId;this.start=[...this.position];this.startRotation=[...this.rotation];this.elapsed=0;this.side=side;this.profile=profile;
  this.water=water&&!air;this.duration=finite(air?profile.airMount:water?profile.waterMount:profile.groundMount,.1,4);
  this.mode=air?'catch':'mounting';this.contact=0;this.events.push(this.mode);return true;
 }
 dismount({exit,world,air=false,water=false,impulse=null,localImpulse=null}){
  if(this.mode!=='mounted'||!exit||!world.clear(this.position,exit.position,this.radius))return false;
  this.start=[...this.position];this.startRotation=[...this.rotation];this.elapsed=0;this.water=water&&!air;
  this.duration=finite(air?this.profile.airExit:water?this.profile.waterExit:this.profile.groundExit,.1,4);
  this.airExit=air;this.impulse=localImpulse?vec(localImpulse):impulse?vec(impulse):[0,2,0];this.impulseLocal=impulse===null||localImpulse!==null;
  this.mode='dismounting';this.events.push('dismounting');return true;
 }
 detach(velocity=this.velocity,reason='released'){
  this.registry.release(this.seat,this.id);this.seat=null;this.mode='free';this.velocity=vec(velocity);this.contact=0;this.cooldown=.4;
  this.freeMotion='fall';this.freeElapsed=0;this.events.push(reason);
 }
 nextPhase(dt){return Math.min(1,(this.elapsed+dt)/Math.max(this.duration??1,.001))}
 markers(from,to){
  const name=transitionName(this);if(!name)return;
  for(const [key,t] of Object.entries(RIDER_CLIPS[name].markers))if(t>from&&t<=to)this.events.push('rider:'+key);
 }
 step(dt,{seat,entry,exit,world}){
  finite(dt,.00001,.1);this.lastImpact=null;this.cooldown=Math.max(0,this.cooldown-dt);
  if(this.mode==='free'){
   this.freeElapsed+=dt;this.velocity[1]-=9.81*dt;
   const old=[...this.position],incoming=[...this.velocity],wanted=add(old,mul(this.velocity,dt)),result=world.move(old,wanted,this.radius),next=vec(result.position);
   const surface0=world.waterHeight?.(wanted),ground0=Math.max(world.groundHeight(wanted),result.support?.height??-Infinity);
   if(result.blocked&&len(incoming)>1)this.lastImpact={type:'wall',speed:len(incoming),velocity:incoming};
   else if(surface0!=null&&old[1]>surface0+.45&&wanted[1]<=surface0+.45&&incoming[1]<-2)this.lastImpact={type:'water',speed:-incoming[1],velocity:incoming,normal:[0,1,0]};
   else if(old[1]>ground0+.001&&wanted[1]<=ground0&&incoming[1]<-1)this.lastImpact={type:'ground',speed:-incoming[1],velocity:incoming,normal:[0,1,0]};
   const wasAir=this.freeMotion==='fall'||this.freeMotion==='jump'||this.velocity[1]<-1;
   this.velocity=mul(sub(next,old),1/dt);this.position=next;
   const surface=world.waterHeight?.(next),ground=world.groundHeight(next);
   if(surface!=null&&next[1]<=surface+.45&&ground<surface){
     if(this.freeMotion!=='swim'){this.freeMotion='swim';this.freeElapsed=0}
   }else if(next[1]<=ground+.001&&this.velocity[1]<.01){
     if(wasAir){this.freeMotion='land';this.freeElapsed=0;this.events.push('rider:land')}
     else if(this.freeMotion!=='land'||this.freeElapsed>=.45){this.freeMotion='stand'}
   }else if(this.velocity[1]>1){if(this.freeMotion!=='jump'){this.freeMotion='jump';this.freeElapsed=0}}
   else if(this.freeMotion!=='fall'){this.freeMotion='fall';this.freeElapsed=0}
   this.rotation=freeOrientation(this,dt);return this;
  }
  if(!seat||!this.registry.owns(this.seat,this.id)){this.detach(this.velocity,'lostSeat');return this}
  const previous=[...this.position],from=Math.min(1,this.elapsed/Math.max(.001,this.duration??1));this.elapsed+=dt;
  const t=Math.min(1,this.elapsed/Math.max(.001,this.duration??1));let next,rot;
  if(this.mode==='mounted'){
   next=seat.position;rot=seat.rotation;this.contact=1;
  }else if(this.mode==='recovering'){
   next=mix(this.start,seat.position,smooth(t));rot=slerp(this.startRotation,seat.rotation,smooth(t));this.contact=smooth(t);
  }else if(this.mode==='dismounting'){
   if(!exit){this.detach(this.velocity,'lostExit');return this}
   next=transferPosition(this,seat,entry,exit,t);rot=transferRotation(this,seat,t);this.contact=1-t;
   if(!world.clear(previous,next,this.radius)){
     if(!world.clear(previous,seat.position,this.radius)){this.detach(this.velocity,'blockedExit');return this}
     this.start=previous;this.startRotation=[...this.rotation];this.elapsed=0;this.duration=.27;this.mode='recovering';this.events.push('exitCancelled');return this;
   }
   this.markers(from,t);
   if(t===1){
    this.position=vec(next);this.rotation=quat(rot);
    const impulse=this.airExit?(this.impulseLocal?rotate(seat.rotation,this.impulse):this.impulse):[0,0,0];
    this.detach(add(exit.velocity??seat.velocity??[0,0,0],impulse));return this;
   }
  }else{
   if(!entry){this.detach(this.velocity,'lostEntry');return this}
   next=transferPosition(this,seat,entry,exit,t);rot=transferRotation(this,seat,t);this.contact=smooth((t-.15)/.75);this.markers(from,t);
  }
  if(!world.clear(previous,next,this.radius)||next[1]<world.groundHeight(next)-.01){this.detach(this.velocity,'blocked');return this}
  this.position=vec(next);this.rotation=quat(rot);this.velocity=mul(sub(next,previous),1/dt);
  if(t===1&&['mounting','catch','recovering'].includes(this.mode)){this.mode='mounted';this.contact=1;this.events.push('mounted')}
  return this;
 }
 drainEvents(){return this.events.splice(0)}
}
