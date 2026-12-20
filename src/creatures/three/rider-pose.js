// Original normalized-bone additive riding choreography.
// Pelvis world position/orientation and planted grips remain owned by PairedRider/IK.
import {clamp,smooth} from '../core.js';
export function ridingAdditives(rider,creature={},side='L'){
 const state=creature.mode??'ground',phase=(creature.phase??0)*Math.PI*2;
 const speed=creature.speed??0,t=clamp((rider.elapsed??0)/Math.max(.001,rider.duration??1),0,1);
 const sign=side==='L'?1:-1, swing=Math.sin(Math.PI*t);
 const lean=state==='flight'||state==='takeoff'||state==='landing'?.16:state==='swim'?.10:clamp(speed*.018,0,.17);
 const bank=clamp(creature.bank??0,-1,1),pitch=clamp(creature.pitch??0,-1,1);
 const out={};
 const put=(name,x=0,y=0,z=0)=>out[name]=[x,y,z];
 if(rider.mode==='mounted'){
   const bob=Math.sin(phase*2)*Math.min(.045,speed*.008);
   put('spine',lean+bob,0,-bank*.18);put('chest',lean*.5+pitch*.12,0,-bank*.12);
   put('head',-lean*.65-pitch*.12,0,bank*.12);
   put('leftUpperLeg',-.42,0,-.24);put('rightUpperLeg',-.42,0,.24);
   put('leftLowerLeg',.52);put('rightLowerLeg',.52);
 }else if(rider.mode==='mounting'||rider.mode==='catch'){
   const airborne=rider.mode==='catch';
   put('spine',.22*swing,sign*.12*swing,-sign*.12*swing);
   put('chest',.18*swing);put('head',-.12*swing);
   const swingSide=side==='L'?'right':'left',support=side==='L'?'left':'right';
   put(swingSide+'UpperLeg',-.85*swing,0,sign*.65*swing);put(swingSide+'LowerLeg',1.05*swing);
   put(support+'UpperLeg',-.15*swing);put(support+'LowerLeg',.35*swing);
   if(airborne){put('leftUpperArm',-.5*swing);put('rightUpperArm',-.5*swing)}
 }else if(rider.mode==='dismounting'){
   put('spine',.26*swing,sign*.17*swing,-sign*.17*swing);put('head',-.15*swing);
   put((side==='L'?'right':'left')+'UpperLeg',-.55*swing,0,sign*.5*swing);
   put((side==='L'?'right':'left')+'LowerLeg',.75*swing);
 }else{
   const fall=clamp(-(rider.velocity?.[1]??0)/9,0,1);
   put('spine',-.09*fall);put('leftUpperArm',0,0,-.32*fall);put('rightUpperArm',0,0,.32*fall);
   put('leftLowerLeg',.32*fall);put('rightLowerLeg',.32*fall);
 }
 return out;
}
