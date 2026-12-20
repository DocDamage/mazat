import {gripFingers} from '../rider/fingers.js';
// Original normalized humanoid combat animations. Contact curves keep the
// non-weapon hand and both stirrups planted whenever anatomy permits.
import {SEATED,BRACE,mirrorPose,withPose} from '../rider/poses.js';
const ALL=[1,1,1,1],RIGHT=[1,0,1,1],BOTH=[0,0,1,1];
const f=(t,pose,contact=RIGHT)=>({t,pose,contact});
const p=(base,spine,chest,arm,fore,wrist,extra={})=>withPose(base,{spine,chest,head:[-spine[0]*.6,-spine[1]*.4,0],rightUpperArm:arm,rightLowerArm:fore,rightHand:wrist,...extra});
const neutral=SEATED;
const wind=p(SEATED,[8,-22,4],[5,-24,6],[0, -38, 18],[0,55,10],[0,0,-16]);
const strike=p(BRACE,[13,23,-5],[6,24,-7],[0,69,25],[0,10,6],[0,-12,6]);
const follow=p(SEATED,[18,32,-7],[10,26,-5],[0,88,45],[0,18,8],[0,-16,10]);
const raised=p(SEATED,[1,-8,2],[1,-12,0],[12,0,-58],[0,50,-5],[8,0,10]);
const chop=p(BRACE,[26,5,-6],[10,6,-3],[0,45,58],[0,10,0],[0,0,0]);
const thrustWind=p(SEATED,[4,-14,0],[3,-18,0],[0,15,48],[0,90,6],[0,0,0]);
const thrust=p(BRACE,[19,5,-6],[7,5,-3],[0,90,8],[0,2,0],[0,0,0]);
const bashWind=p(SEATED,[1,-9,0],[4,-12,0],[0,35,45],[0,92,0],[0,0,0]);
const bash=p(BRACE,[17,12,-4],[8,10,0],[0,72,32],[0,55,0],[0,0,0]);
const bowDraw=p(SEATED,[4,-10,0],[4,-14,0],[5,35,16],[0,105,0],[0,0,0],{leftUpperArm:[0,-78,-10],leftLowerArm:[0,-8,0],leftHand:[0,0,0]});
const bowRelease=p(SEATED,[3,-6,0],[3,-8,0],[5,15,12],[0,75,0],[0,-10,0],{leftUpperArm:[0,-85,-7],leftLowerArm:[0,-7,0],leftHand:[0,0,0]});
const block=p(BRACE,[17,-4,0],[5,4,0],[0,55,30],[0,80,0],[0,0,0]);
function attack(duration,w,s,r,contacts=RIGHT,active=[.34,.60]){
 return {duration,loop:false,markers:{draw:.12,active:active[0],recover:active[1],ready:1},keys:[
   f(0,neutral,ALL),f(.12,w,contacts),f(active[0],w,contacts),f((active[0]+active[1])*.5,s,contacts),f(active[1],r,contacts),f(.84,neutral,contacts),f(1,neutral,ALL)]};
}
function mirror(c){return {...c,keys:c.keys.map(k=>({...k,pose:mirrorPose(k.pose),contact:[k.contact[1],k.contact[0],k.contact[2],k.contact[3]]}))}}
function pitched(c,lean,rate){return {...c,duration:c.duration*rate,keys:c.keys.map(k=>({...k,pose:withPose(k.pose,{spine:[(k.pose.spine?.[0]??0)+lean,...(k.pose.spine??[0,0,0]).slice(1)],head:[(k.pose.head?.[0]??0)-lean*.5,...(k.pose.head??[0,0,0]).slice(1)]})}))}}
const sword=attack(.82,wind,strike,follow),reverse=attack(.9,follow,strike,wind);
const lance=attack(1.02,thrustWind,thrust,thrust,RIGHT,[.29,.58]);
// The air/underwater lance must travel OUTSIDE the neck and wing roots.
// Keep the offhand and both stirrups planted, and strike laterally then forward.
const sideLanceWind=p(SEATED,[5,-8,0],[3,-8,0],[0,0,12],[0,38,0],[0,0,0]);
const sideLanceStrike=p(BRACE,[7,3,-3],[3,5,-3],[0,28,-10],[0,8,0],[0,0,0]);
const sideLance=attack(1.02,sideLanceWind,sideLanceStrike,sideLanceStrike,RIGHT,[.29,.58]);
const axe=attack(1.08,raised,chop,follow,RIGHT,[.39,.64]);
const shot=attack(1.18,bowDraw,bowRelease,bowRelease,BOTH,[.45,.57]);
const shield=attack(.78,bashWind,bash,block);
const guard={duration:.75,loop:false,markers:{guard:.2,recover:.78},keys:[f(0,SEATED,ALL),f(.2,block),f(.78,block),f(1,SEATED,ALL)]};
const brace=(duration,amount)=>({duration,loop:false,markers:{impact:.45},keys:[f(0,SEATED,ALL),f(.3,BRACE,ALL),f(.48,withPose(BRACE,{spine:[amount,0,0]}),ALL),f(1,SEATED,ALL)]});
export const COMBAT_RIDER_CLIPS={
 weaponSwordSlash:sword,weaponSwordBackslash:reverse,weaponSwordCleave:axe,
 weaponLanceThrust:lance,weaponHammerSmash:attack(1.2,raised,chop,follow,RIGHT,[.4,.66]),
 weaponShieldBash:shield,weaponGuard:guard,weaponParry:attack(.64,block,bashWind,block,RIGHT,[.29,.48]),
 weaponBowShot:shot,weaponAirSlash:pitched(sword,9,1.1),weaponAirBackslash:pitched(reverse,9,1.1),
 weaponAirLance:pitched(sideLance,4,1.06),weaponAirBow:pitched(shot,7,1.05),
 weaponWaterSlash:pitched(sword,14,1.55),weaponWaterThrust:pitched(sideLance,5,1.24),
 weaponWaterHarpoon:pitched(shot,14,1.35),weaponWaterGuard:pitched(guard,10,1.2),
 weaponLeftSlash:mirror(sword),weaponAirLeftSlash:mirror(pitched(sword,9,1.1)),
 weaponWaterLeftSlash:mirror(pitched(sword,14,1.55)),
 braceKick:brace(.95,-5),braceStomp:brace(.98,22),bracePounce:brace(1.1,30)
};

// Key finger closure in weapon actions. Optional normalized digits are never required.
for(const [name,clip] of Object.entries(COMBAT_RIDER_CLIPS)){
 if(!name.startsWith('weapon'))continue;
 const left=name.includes('LeftSlash'),twoHand=name.includes('Bow')||name.includes('Harpoon');
 for(const key of clip.keys){
  const amount=(key.t===0||key.t===1)?.20:.93;
  key.pose={...key.pose,...gripFingers('left',left||twoHand?amount:.7,twoHand?'bow':'grip'),...gripFingers('right',left?.7:amount,twoHand?'bow':'grip')};
 }
}
