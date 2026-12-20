import {STAND,CROUCH,withPose,mirrorPose} from '../rider/poses.js';
import {BONES} from '../rider/poses.js';
import {eulerQuaternion} from '../rider/sample.js';
import {Q,clamp} from './math.js';
const pose=(p,d)=>withPose(p,d);
const prone=pose(CROUCH,{hips:[75,0,0],spine:[-12,0,0],head:[-10,0,0],leftUpperArm:[0,-30,40],rightUpperArm:[0,30,-40],leftLowerArm:[0,-70,0],rightLowerArm:[0,70,0],leftUpperLeg:[-55,0,-8],rightUpperLeg:[-55,0,8],leftLowerLeg:[80,0,0],rightLowerLeg:[80,0,0]});
const supine=pose(CROUCH,{hips:[-55,0,0],spine:[20,0,0],leftUpperLeg:[-45,0,-10],rightUpperLeg:[-70,0,10],leftLowerLeg:[85,0,0],rightLowerLeg:[100,0,0],leftUpperArm:[0,-35,-25],rightUpperArm:[0,35,25]});
const kneel=pose(CROUCH,{hips:[15,0,0],spine:[30,0,0],leftUpperLeg:[-70,0,-8],rightUpperLeg:[-30,0,8],leftLowerLeg:[100,0,0],rightLowerLeg:[65,0,0],leftUpperArm:[0,-30,-20],rightUpperArm:[0,35,20]});
const side=pose(supine,{hips:[-12,0,-40],spine:[15,0,-12],leftUpperLeg:[-75,0,-15],rightUpperLeg:[-30,0,12]});
const key=(t,p)=>({t,pose:p,contact:[0,0,0,0]});
const clip=(duration,keys)=>({duration,loop:false,markers:{brace:.22,kneel:.57,stand:1},keys:keys.map(([t,p])=>key(t,p))});
export const RECOVERY_CLIPS={
 getUpProne:clip(1.9,[[0,prone],[.23,prone],[.55,kneel],[.77,CROUCH],[1,STAND]]),
 getUpSupine:clip(2.2,[[0,supine],[.27,side],[.51,prone],[.69,kneel],[1,STAND]]),
 getUpLeft:clip(2.05,[[0,side],[.28,prone],[.60,kneel],[.8,CROUCH],[1,STAND]]),
 getUpRight:clip(2.05,[[0,mirrorPose(side)],[.28,mirrorPose(prone)],[.60,mirrorPose(kneel)],[.8,CROUCH],[1,STAND]]),
 recoverSwim:clip(1.25,[[0,prone],[.45,pose(STAND,{hips:[65,0,0],spine:[-6,0,0],leftUpperArm:[0,-70,-18],rightUpperArm:[0,70,18],leftLowerLeg:[25,0,0],rightLowerLeg:[25,0,0]})],[1,pose(STAND,{hips:[50,0,0],leftUpperLeg:[-12,0,0],rightUpperLeg:[-12,0,0]})]])
};
export function sampleRecovery(name,phase){
 const clip=RECOVERY_CLIPS[name];if(!clip)throw Error('Bad recovery clip '+name);
 const t=clamp(phase,0,1),i=clip.keys.findIndex(k=>k.t>=t),b=clip.keys[Math.max(0,i)],a=clip.keys[Math.max(0,i-1)],u=b.t===a.t?0:(t-a.t)/(b.t-a.t),s=u*u*(3-2*u);
 return new Map(BONES.map(n=>[n,Q().fromArray(eulerQuaternion(a.pose[n]??[0,0,0])).slerp(Q().fromArray(eulerQuaternion(b.pose[n]??[0,0,0])),s).normalize()]));
}
