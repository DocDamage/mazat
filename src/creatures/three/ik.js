import {AvatarEquipment} from './avatar-equipment.js';
import {isFingerBone} from '../rider/fingers.js';
import * as T from 'three';
import {twoLink,smooth} from '../core.js';
import {BONES} from '../rider/poses.js';
import {sampleRiderClip,selectRiderClip} from '../rider/sample.js';
const V=()=>new T.Vector3(),Q=()=>new T.Quaternion();
function aim(bone,child,target,weight){
 bone.updateWorldMatrix(true,true);
 const root=bone.getWorldPosition(V()),old=child.getWorldPosition(V()).sub(root),next=target.clone().sub(root);
 if(old.lengthSq()<1e-10||next.lengthSq()<1e-10)return;
 const current=bone.getWorldQuaternion(Q()),delta=Q().setFromUnitVectors(old.normalize(),next.normalize()),desired=delta.multiply(current);
 if(bone.parent)desired.premultiply(bone.parent.getWorldQuaternion(Q()).invert());
 bone.quaternion.slerp(desired,weight).normalize();bone.updateWorldMatrix(false,true);
}
export function solveLimb(upper,lower,end,target,pole,weight=1){
 if(!upper||!lower||!end)return null;
 upper.updateWorldMatrix(true,true);
 const a=upper.getWorldPosition(V()),b=lower.getWorldPosition(V()),c=end.getWorldPosition(V());
 const l1=a.distanceTo(b),l2=b.distanceTo(c);if(l1<1e-5||l2<1e-5)return null;
 const solution=twoLink(a.toArray(),target.toArray(),pole.toArray(),l1,l2);
 aim(upper,lower,new T.Vector3().fromArray(solution.joint),weight);
 aim(lower,end,new T.Vector3().fromArray(solution.end),weight);
 return {reachable:solution.reachable,error:end.getWorldPosition(V()).distanceTo(target)};
}
const CHAINS=[
 ['leftUpperArm','leftLowerArm','leftHand','gripL',[.65,-.38,-.3],1],
 ['rightUpperArm','rightLowerArm','rightHand','gripR',[-.65,-.38,-.3],-1],
 ['leftUpperLeg','leftLowerLeg','leftFoot','footL',[.20,-.22,.75],1],
 ['rightUpperLeg','rightLowerLeg','rightFoot','footR',[-.20,-.22,.75],-1]
];
function alignEnd(end,target,sign,weight,key){
 const q=new T.Quaternion().fromArray(target.rotation);
 if(key.startsWith('grip'))q.multiply(Q().setFromAxisAngle(new T.Vector3(0,1,0),-sign*Math.PI/2));
 if(end.parent)q.premultiply(end.parent.getWorldQuaternion(Q()).invert());
 end.quaternion.slerp(q,weight).normalize();end.updateWorldMatrix(false,true);
}
export class VrmRiderPose{
 constructor(vrm){
  this.model=vrm;this.equipment=new AvatarEquipment(vrm);this.root=vrm.scene;this.original={position:this.root.position.clone(),quaternion:this.root.quaternion.clone()};
  this.bones={};this.neutral=new Map();for(const key of BONES){const b=vrm.humanoid.getNormalizedBoneNode(key);if(b){this.bones[key]=b;this.neutral.set(b,b.quaternion.clone())}}
  if(!this.bones.hips)throw Error('Rider has no normalized hips');
  this.standHeight=this.bones.hips.getWorldPosition(V()).y-this.root.getWorldPosition(V()).y;
 }
 worldHips(){return this.bones.hips.getWorldPosition(V()).toArray()}
 positionRider(rider){
  const q=Q().fromArray(rider.rotation),parent=this.root.parent;
  this.root.quaternion.copy(parent?parent.getWorldQuaternion(Q()).invert().multiply(q):q);
  this.root.updateWorldMatrix(true,true);
  const delta=V().fromArray(rider.position).sub(this.bones.hips.getWorldPosition(V()));
  const desired=this.root.getWorldPosition(V()).add(delta);
  this.root.position.copy(parent?parent.worldToLocal(desired):desired);this.root.updateWorldMatrix(true,true);
  return q;
 }
 apply(rider,sockets,creature,side,frame=null){
  // The normalized humanoid rig uses T-rest canonical axes. Only named body bones
  // are overwritten; fingers, expressions, hair, wings and attachments stay in MAZAT.
  if(!frame){const chosen=selectRiderClip({...rider,side:side??rider.side},creature??{});frame=sampleRiderClip(chosen.name,chosen.phase)}
  const fingerCombat=frame.name?.startsWith('weapon');
  const fitted=frame.weapon?this.equipment.match(frame.weapon):null;
  const grip=fitted?this.equipment.fitted(fitted.info.hand):null;
  for(const [key,q] of Object.entries(frame.rotations)){const bone=this.bones[key];if(!bone)continue;
   if(isFingerBone(key)&&!fingerCombat){if(this.fingerCombat)bone.quaternion.copy(this.neutral.get(bone));continue}
   bone.quaternion.fromArray(grip?.[key]??q).normalize();
  }
  this.fingerCombat=fingerCombat;
  const rotation=this.positionRider(rider),report={};
  for(const [a,b,c,key,poleOffset,sign] of CHAINS){
   const upper=this.bones[a],lower=this.bones[b],end=this.bones[c],target=sockets?.[key],planned=frame.contacts[key]??0;
   if(!upper||!lower||!end||!target||planned<=0)continue;
   const A=upper.getWorldPosition(V()),B=lower.getWorldPosition(V()),C=end.getWorldPosition(V()),G=V().fromArray(target.position);
   const reach=A.distanceTo(B)+B.distanceTo(C),distance=A.distanceTo(G);
   // Only plant a full contact if the avatar can actually reach it. Fade an
   // impossible contact rather than stretching a limb or falsely reporting grip.
   const weight=rider.mode==='mounted'?planned:planned*(1-smooth(Math.max(0,distance-reach)/.18));
   if(weight<=.001){report[key]={reachable:false,error:C.distanceTo(G),weight:0,planned};continue}
   const pole=upper.getWorldPosition(V()).add(V().fromArray(poleOffset).applyQuaternion(rotation));
   report[key]={...solveLimb(upper,lower,end,V().fromArray(target.position),pole,weight),weight,planned};
   alignEnd(end,target,sign,weight,key);
  }
  return report;
 }
 fit(sockets){
  if(!sockets?.seat)return {ok:false,reason:'Missing seat'};
  // Test the actual seated frame without modifying the current displayed pose.
  const rootP=this.root.position.clone(),rootQ=this.root.quaternion.clone(),saved=new Map([...this.neutral.keys()].map(b=>[b,b.quaternion.clone()]));
  const frame=sampleRiderClip('rideIdle',0),errors={};let ok=true;
  try{
   for(const [key,q] of Object.entries(frame.rotations))this.bones[key]?.quaternion.fromArray(q);
   this.positionRider(sockets.seat);
   for(const [a,b,c,key] of CHAINS){
    const A=this.bones[a],B=this.bones[b],C=this.bones[c],target=sockets[key];
    if(!A||!B||!C||!target){errors[key]={missing:true};ok=false;continue}
    const u=A.getWorldPosition(V()),v=B.getWorldPosition(V()),w=C.getWorldPosition(V()),distance=u.distanceTo(V().fromArray(target.position)),length=u.distanceTo(v)+v.distanceTo(w);
    errors[key]={distance,length,margin:length-distance};if(distance>length+.015)ok=false;
   }
  }finally{
   this.root.position.copy(rootP);this.root.quaternion.copy(rootQ);for(const [b,q] of saved)b.quaternion.copy(q);this.root.updateWorldMatrix(true,true);
  }
  return {ok,reason:ok?'':'Rider cannot reach saddle grips/stirrups; adjust equipment or rider fit',contacts:errors};
 }
 restore(){
  this.equipment.restore();this.root.position.copy(this.original.position);this.root.quaternion.copy(this.original.quaternion);
  for(const [b,q] of this.neutral)b.quaternion.copy(q);this.root.updateWorldMatrix(true,true);
 }
}
