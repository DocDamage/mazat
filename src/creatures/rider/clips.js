import {BONES,STAND,SEATED,BRACE,CROUCH,REACH_L,STEP_L,SWING_L,HANG_L,PULL_L,FALL,RELEASE_L,SWIM,mirrorPose,withPose} from './poses.js';
export const CONTACTS=['gripL','gripR','footL','footR'];
const NONE=[0,0,0,0],ALL=[1,1,1,1],LEFT=[1,0,0,0],HANDS=[1,1,0,0],LEFT_FOOT=[1,1,1,0];
const frame=(t,pose,contact=ALL)=>({t,pose,contact});
const clip=(duration,loop,keys,markers={})=>({duration,loop,keys,markers});
const cycle=(duration,a,b,c,d)=>clip(duration,true,[frame(0,a),frame(.25,b),frame(.5,c),frame(.75,d),frame(1,a)]);
const rock=(base,x,z=0)=>withPose(base,{spine:[(base.spine?.[0]??0)+x,0,z],chest:[(base.chest?.[0]??0)+x*.36,0,z*.5],head:[(base.head?.[0]??0)-x*.55,0,-z*.6]});
function mirror(c){return {...c,keys:c.keys.map(f=>({...f,pose:mirrorPose(f.pose),contact:[f.contact[1],f.contact[0],f.contact[3],f.contact[2]]}))}}
const groundMount=clip(1.05,false,[frame(0,STAND,NONE),frame(.18,REACH_L,NONE),frame(.31,STEP_L,NONE),frame(.49,PULL_L,LEFT),frame(.67,SWING_L,HANDS),frame(.87,BRACE,LEFT_FOOT),frame(.95,SEATED,ALL),frame(1,SEATED,ALL)],{reach:.18,grip:.49,lift:.31,swing:.67,seated:1});
const groundExit=clip(.8,false,[frame(0,SEATED),frame(.22,BRACE,HANDS),frame(.45,SWING_L,LEFT),frame(.64,STEP_L,NONE),frame(.82,CROUCH,NONE),frame(1,STAND,NONE)],{unseat:.22,clearSaddle:.45,release:.82,land:1});
const airMount=clip(.85,false,[frame(0,FALL,NONE),frame(.14,HANG_L,[.5,0,0,0]),frame(.34,HANG_L,LEFT),frame(.53,PULL_L,HANDS),frame(.72,SWING_L,HANDS),frame(.9,BRACE,LEFT_FOOT),frame(.96,SEATED,ALL),frame(1,SEATED,ALL)],{catch:.14,hang:.34,pull:.53,swing:.72,seated:1});
const airExit=clip(.35,false,[frame(0,SEATED),frame(.2,BRACE,HANDS),frame(.35,RELEASE_L,LEFT),frame(.47,RELEASE_L,NONE),frame(.7,RELEASE_L,NONE),frame(1,FALL,NONE)],{unseat:.2,clearSaddle:.47,release:1});
const waterMount=clip(1.2,false,[frame(0,SWIM,NONE),frame(.25,REACH_L,[.5,0,0,0]),frame(.43,HANG_L,LEFT),frame(.64,PULL_L,HANDS),frame(.83,SWING_L,HANDS),frame(.94,BRACE,ALL),frame(1,SEATED,ALL)],{grip:.25,pull:.64,seated:1});
const waterExit=clip(1,false,[frame(0,SEATED),frame(.25,BRACE,HANDS),frame(.48,SWING_L,LEFT),frame(.76,RELEASE_L,NONE),frame(1,SWIM,NONE)],{unseat:.25,release:1});
export const RIDER_CLIPS={};
for(const [name,c] of Object.entries({mountGround:groundMount,dismountGround:groundExit,mountAir:airMount,dismountAir:airExit,mountWater:waterMount,dismountWater:waterExit})){
 RIDER_CLIPS[name+'L']=c;RIDER_CLIPS[name+'R']=mirror(c);
}
const steady=(duration,base,amount=3,lateral=1)=>cycle(duration,base,rock(base,amount,lateral),base,rock(base,-amount,-lateral));
Object.assign(RIDER_CLIPS,{
 rideIdle:steady(2.4,SEATED,1.3,.3),rideWalk:steady(1.12,SEATED,4,3),rideTrot:steady(.76,SEATED,8,2),
 rideCanter:steady(.67,BRACE,7,3),rideGallop:steady(.58,BRACE,12,4),rideSprint:steady(.49,rock(BRACE,6),13,2),
 rideBackpedal:steady(1.25,rock(SEATED,-6),4,2),rideTurnLeft:steady(1.15,rock(SEATED,1,-12),3,2),rideTurnRight:steady(1.15,rock(SEATED,1,12),3,2),
 rideStart:clip(.7,false,[frame(0,SEATED),frame(.4,rock(BRACE,8)),frame(1,SEATED)]),
 rideStop:clip(.65,false,[frame(0,BRACE),frame(.3,rock(SEATED,-18)),frame(1,SEATED)]),
 rideJump:clip(.92,false,[frame(0,SEATED),frame(.25,rock(BRACE,12)),frame(.58,rock(BRACE,-6)),frame(1,SEATED)]),
 rideLand:clip(.58,false,[frame(0,BRACE),frame(.31,rock(BRACE,15)),frame(1,SEATED)]),
 rideTakeoff:clip(1.3,false,[frame(0,SEATED),frame(.28,rock(BRACE,10)),frame(.65,rock(BRACE,-9)),frame(1,BRACE)]),
 rideFlap:steady(1.15,BRACE,6,1),rideGlide:steady(2.2,rock(BRACE,-8),1,.7),rideHover:steady(.84,SEATED,4,2),
 rideBankLeft:steady(1.2,rock(BRACE,0,15),3,2),rideBankRight:steady(1.2,rock(BRACE,0,-15),3,2),
 rideDive:steady(1,rock(BRACE,16),3,1),rideRecover:clip(.82,false,[frame(0,rock(BRACE,16)),frame(.46,rock(BRACE,-14)),frame(1,BRACE)]),
 rideRollLeft:clip(1.3,false,[frame(0,BRACE),frame(.22,rock(BRACE,8,8)),frame(.5,rock(BRACE,16)),frame(.78,rock(BRACE,8,-8)),frame(1,BRACE)]),
 rideRollRight:clip(1.3,false,[frame(0,BRACE),frame(.22,rock(BRACE,8,-8)),frame(.5,rock(BRACE,16)),frame(.78,rock(BRACE,8,8)),frame(1,BRACE)]),
 rideLoop:clip(3,false,[frame(0,BRACE),frame(.27,rock(BRACE,-12)),frame(.5,rock(BRACE,12)),frame(.76,rock(BRACE,20)),frame(1,BRACE)]),
 rideAscend:steady(1.2,rock(BRACE,-9),3,1),rideBrake:clip(.8,false,[frame(0,BRACE),frame(.4,rock(SEATED,-17)),frame(1,SEATED)]),
 rideFlare:clip(.7,false,[frame(0,BRACE),frame(.45,rock(SEATED,-6)),frame(1,SEATED)]),
 rideEnterWater:clip(.85,false,[frame(0,SEATED),frame(.35,rock(BRACE,13)),frame(1,rock(SEATED,7))]),
 rideSurfaceIdle:steady(2,rock(SEATED,5),2,2),rideSurfaceSwim:steady(1.3,rock(SEATED,6),5,4),
 rideSurfaceFast:steady(.86,rock(BRACE,6),6,4),rideSubmergedIdle:steady(2,rock(BRACE,-4),2,1),
 rideSubmergedSwim:steady(1,BRACE,5,4),rideSubmergedSprint:steady(.69,rock(BRACE,10),6,4),
 rideSwimDive:steady(1,rock(BRACE,15),3,2),rideSwimAscend:steady(1,rock(BRACE,-8),3,2),
 rideSwimTurnLeft:steady(1.2,rock(BRACE,2,-11),4,2),rideSwimTurnRight:steady(1.2,rock(BRACE,2,11),4,2),
 rideBreach:clip(.9,false,[frame(0,BRACE),frame(.4,rock(BRACE,-9)),frame(.75,rock(BRACE,12)),frame(1,BRACE)]),
 rideExitWater:clip(1.1,false,[frame(0,BRACE),frame(.4,rock(SEATED,12)),frame(1,SEATED)]),
 rideShakeDry:steady(1.15,BRACE,4,12),
 braceBite:clip(.83,false,[frame(0,SEATED),frame(.38,rock(BRACE,10)),frame(1,SEATED)]),
 braceClaw:clip(.97,false,[frame(0,BRACE),frame(.4,rock(BRACE,7,-12)),frame(1,BRACE)]),
 braceTailSwipe:clip(1.25,false,[frame(0,SEATED),frame(.44,rock(BRACE,0,13)),frame(1,SEATED)]),
 braceDiveStrike:clip(1.04,false,[frame(0,BRACE),frame(.45,rock(BRACE,20)),frame(1,BRACE)]),
 braceSwimBite:clip(.79,false,[frame(0,BRACE),frame(.42,rock(BRACE,14)),frame(1,BRACE)]),
 freeStand:clip(2,true,[frame(0,STAND,NONE),frame(.5,rock(STAND,1),NONE),frame(1,STAND,NONE)]),
 freeJump:clip(.45,false,[frame(0,CROUCH,NONE),frame(.38,withPose(FALL,{spine:[15,0,0],leftUpperLeg:[-55,0,-7],rightUpperLeg:[-35,0,7]}),NONE),frame(1,FALL,NONE)]),
 freeFall:clip(1.4,true,[frame(0,FALL,NONE),frame(.5,rock(FALL,6,4),NONE),frame(1,FALL,NONE)]),
 freeLand:clip(.45,false,[frame(0,FALL,NONE),frame(.25,CROUCH,NONE),frame(.7,rock(CROUCH,-8),NONE),frame(1,STAND,NONE)]),
 freeSwim:clip(1.3,true,[frame(0,SWIM,NONE),frame(.25,withPose(SWIM,{leftUpperArm:[0,-70,-18],rightUpperArm:[0,22,65]}),NONE),frame(.5,SWIM,NONE),frame(.75,withPose(SWIM,{rightUpperArm:[0,70,18],leftUpperArm:[0,-22,-65]}),NONE),frame(1,SWIM,NONE)])
});

// V5: original weapon action clips and additional creature attack braces.
import {COMBAT_RIDER_CLIPS} from '../mounted-combat/rider-clips.js';
Object.assign(RIDER_CLIPS,COMBAT_RIDER_CLIPS);
