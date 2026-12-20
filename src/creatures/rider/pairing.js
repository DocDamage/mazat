import {add,sub,mul,len,mix,smooth,clamp,finite} from '../core.js';
import {rotate,inverse,slerp,orientation,product,axisAngle} from '../quaternion.js';
export const PAIR_PROFILES={
 horse:{groundMount:1.15,groundExit:.9,waterMount:1.2,waterExit:1,airMount:.85,airExit:.35,lift:.20,maxGroundSpeed:1.6},
 dragon:{groundMount:1.45,groundExit:1.05,waterMount:1.35,waterExit:1.1,airMount:1.0,airExit:.43,lift:.26,maxGroundSpeed:1.3},
 griffin:{groundMount:1.2,groundExit:.9,waterMount:1.2,waterExit:1,airMount:.94,airExit:.40,lift:.23,maxGroundSpeed:1.5},
 riverdrake:{groundMount:1,groundExit:.8,waterMount:1.1,waterExit:.95,airMount:.85,airExit:.35,lift:.17,maxGroundSpeed:1.4}
};
export const DEFAULT_PROFILE={groundMount:1.05,groundExit:.8,waterMount:1.2,waterExit:1,airMount:.85,airExit:.35,lift:.18,maxGroundSpeed:1.6};
export function pairingProfile(manifest){return {...DEFAULT_PROFILE,...PAIR_PROFILES[manifest.id]}}
export const isAir=mode=>['flight','takeoff','landing','fall'].includes(mode);
export function canTransfer(manifest,state,world,air=isAir(state.mode)){
 if(!manifest.capabilities.mount)return false;
 if(air)return (manifest.capabilities.flight||state.mode==='fall'&&manifest.capabilities.ground)&&state.position[1]-world.groundHeight(state.position)>(state.mode==='fall'?.6:1);
 if(state.mode==='swim'){
   const surface=world.waterHeight(state.position);
   return !!manifest.capabilities.swim&&surface!==null&&surface-state.position[1]<1.2&&state.speed<=1.5;
 }
 return state.mode==='ground'&&state.speed<=pairingProfile(manifest).maxGroundSpeed;
}
function worldOffset(seat,local){return add(seat.position,rotate(seat.rotation,local))}
export function transferPosition(rider,seat,entry,exit,t){
 const q=seat.rotation,profile=rider.profile??DEFAULT_PROFILE,sign=rider.side==='R'?-1:1;
 const lift=profile.lift,up=rotate(q,[0,lift,0]);
 const arc=(a,b,u,h)=>add(mix(a,b,smooth(u)),mul(up,Math.sin(Math.PI*u)**2*h));
 if(rider.mode==='dismounting'){
   // First shift out of saddle above the body, then cross the side and lower.
   const sideTop=add(mix(seat.position,exit.position,.64),rotate(q,[sign*.12,lift,-.06]));
   return t<.55?arc(seat.position,sideTop,t/.55,.25):arc(sideTop,exit.position,(t-.55)/.45,.1);
 }
 const local=rotate(inverse(q),sub(entry.position,seat.position)),approach=worldOffset(seat,[sign*Math.min(.56,Math.abs(local[0])*.66),-.22,.04]),top=worldOffset(seat,[sign*.14,lift*.28,.03]);
 if(rider.mode==='catch'||rider.water){
   if(t<.18)return arc(rider.start,entry.position,t/.18,.04);
   if(t<.43)return arc(entry.position,approach,(t-.18)/.25,.2);
   if(t<.72)return arc(approach,top,(t-.43)/.29,.30);
   return arc(top,seat.position,(t-.72)/.28,.2);
 }
 const atEntry=mix(rider.start,entry.position,.80);
 if(t<.18)return arc(rider.start,atEntry,t/.18,.06);
 if(t<.49)return arc(atEntry,approach,(t-.18)/.31,.40);
 if(t<.72)return arc(approach,top,(t-.49)/.23,.30);
 return arc(top,seat.position,(t-.72)/.28,.2);
}
/** Local side exit is above the creature's flank rather than its ground socket.
 The previous/current seat make angular velocity at the release point measurable. */
export function airborneExit(sockets,side,previous,dt=1/60){
 const seat=sockets?.seat,exit=sockets?.['exit'+side];if(!seat||!exit)return null;
 const sign=side==='L'?1:-1,local=rotate(inverse(seat.rotation),sub(exit.position,seat.position));
 const offset=[sign*(Math.abs(local[0])+.12),-.10,-.18],position=worldOffset(seat,offset);
 const old=previous?.seat,velocity=old&&dt>0?mul(sub(position,worldOffset(old,offset)),1/dt):(seat.velocity??[0,0,0]);
 return {position,rotation:seat.rotation,velocity};
}
export function freeOrientation(rider,dt){
 const v=rider.velocity,heading=Math.hypot(v[0],v[2])>.3?Math.atan2(v[0],v[2]):rider.freeHeading??0;
 rider.freeHeading=heading;return slerp(rider.rotation,orientation(heading),1-Math.exp(-dt*8));
}

export function transferRotation(rider,seat,t){
 if(rider.mode==='dismounting'){
  const yaw=(rider.side==='L'?1:-1)*Math.PI*.30*smooth(t);
  return product(seat.rotation,axisAngle([0,1,0],yaw));
 }
 const yaw=(rider.side==='L'?-1:1)*Math.PI*.40;
 const facing=product(seat.rotation,axisAngle([0,1,0],yaw));
 if(t<.28)return slerp(rider.startRotation,facing,smooth(t/.28));
 return slerp(facing,seat.rotation,smooth((t-.28)/.55));
}
