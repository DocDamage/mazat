import {FINGER_BONES} from './fingers.js';
// Original normalized humanoid poses, degrees in canonical VRM axes:
// +Y up, +Z forward, +X rider left. T-pose rest has identity local rotations.
export const BONES=['hips','spine','chest','upperChest','neck','head','leftShoulder','rightShoulder',
 'leftUpperArm','leftLowerArm','leftHand','rightUpperArm','rightLowerArm','rightHand',
 'leftUpperLeg','leftLowerLeg','leftFoot','leftToes','rightUpperLeg','rightLowerLeg','rightFoot','rightToes',...FINGER_BONES];
const pair=(a,b,c,d,e,f)=>({leftUpperArm:a,leftLowerArm:b,leftHand:c,rightUpperArm:d,rightLowerArm:e,rightHand:f});
const legs=(a,b,c,d,e,f)=>({leftUpperLeg:a,leftLowerLeg:b,leftFoot:c,rightUpperLeg:d,rightLowerLeg:e,rightFoot:f});
const arms=(lift=0,bend=32)=>pair([0,-lift,-58],[0,-bend,-7],[0,-8,0],[0,lift,58],[0,bend,7],[0,8,0]);
export const STAND={spine:[0,0,0],chest:[0,0,0],head:[0,0,0],...arms(0,10)};
export const SEATED={...STAND,spine:[9,0,0],chest:[4,0,0],head:[-8,0,0],...arms(36,35),
 ...legs([-60,0,-19],[84,0,0],[-15,0,0],[-60,0,19],[84,0,0],[-15,0,0])};
export const BRACE={...SEATED,spine:[23,0,0],chest:[14,0,0],head:[-22,0,0],...arms(47,46),
 ...legs([-68,0,-24],[95,0,0],[-20,0,0],[-68,0,24],[95,0,0],[-20,0,0])};
export const CROUCH={...STAND,spine:[25,0,0],chest:[12,0,0],head:[-16,0,0],...arms(25,28),
 ...legs([-52,0,-5],[88,0,0],[-27,0,0],[-52,0,5],[88,0,0],[-27,0,0])};
export const REACH_L={...STAND,hips:[0,-35,0],spine:[17,-26,-12],chest:[12,-10,-8],head:[-10,26,0],
 ...pair([0,-68,-40],[0,-20,-4],[0,-12,0],[0,22,65],[0,38,8],[0,5,0])};
export const STEP_L={...REACH_L,hips:[0,-12,-9],spine:[30,-15,-18],
 ...legs([-67,0,-17],[100,0,0],[-23,0,0],[-16,0,14],[28,0,0],[-8,0,0])};
export const SWING_L={...BRACE,hips:[0,-28,-12],spine:[31,-20,13],head:[-16,17,0],
 ...legs([-60,0,-19],[84,0,0],[-15,0,0],[-100,14,50],[115,0,0],[-25,0,0])};
export const HANG_L={...REACH_L,hips:[0,-15,12],spine:[-8,-9,-12],head:[-14,8,0],
 ...pair([0,-48,12],[0,-38,-12],[0,0,0],[0,46,-5],[0,53,7],[0,5,0]),
 ...legs([-14,0,-9],[31,0,0],[8,0,0],[-25,0,16],[48,0,0],[10,0,0])};
export const PULL_L={...SWING_L,spine:[32,-21,-13],chest:[9,0,0],...arms(66,67),
 ...legs([-65,0,-20],[105,0,0],[-20,0,0],[-85,6,37],[110,0,0],[-18,0,0])};
export const FALL={spine:[-9,0,0],chest:[5,0,0],head:[7,0,0],
 ...pair([0,-17,-16],[0,-23,-14],[4,0,0],[0,17,16],[0,23,14],[4,0,0]),
 ...legs([-15,0,-12],[30,0,0],[10,0,0],[-20,0,14],[42,0,0],[13,0,0])};
export const RELEASE_L={...FALL,hips:[0,-20,-9],spine:[13,-14,18],chest:[13,-4,5],head:[-10,12,0],
 ...pair([0,-47,-34],[0,-30,-6],[0,0,0],[0,23,18],[0,28,10],[0,0,0]),
 ...legs([-32,0,-23],[65,0,0],[8,0,0],[-58,0,36],[75,0,0],[12,0,0])};
export const SWIM={...FALL,spine:[11,0,0],chest:[7,0,0],head:[-13,0,0],...arms(65,24),
 ...legs([-30,0,-8],[60,0,0],[-5,0,0],[-30,0,8],[60,0,0],[-5,0,0])};
export function mirrorPose(pose){
 const out={};for(const [key,[x,y,z]] of Object.entries(pose)){
   const name=key.startsWith('left')?'right'+key.slice(4):key.startsWith('right')?'left'+key.slice(5):key;
   out[name]=[x,-y,-z];
 }return out;
}
export const withPose=(base,delta)=>({...base,...delta});
