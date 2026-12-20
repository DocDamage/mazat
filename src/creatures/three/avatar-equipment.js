import * as T from 'three';
import {isFingerBone} from '../rider/fingers.js';
import {eulerQuaternion} from '../rider/sample.js';
import {capsule} from '../mounted-combat/geometry.js';
// MAZAT's existing src/weapons.js generates a single-joint skin, socket
// Weapon_R / Weapon_L, and fitted curl/thumb metadata for each equipped item.
// Reuse those instead of adding a second skeleton or deforming the avatar.
export class AvatarEquipment{
 constructor(vrm){
  this.vrm=vrm;this.items=new Map();this.initialVisibility=new Map();
  vrm?.scene.traverse(o=>{
   const info=o.userData?.mazatWeapon??o.parent?.userData?.mazatWeapon;
   if(!info||!o.isSkinnedMesh||!['left','right'].includes(info.hand)||o.skeleton.bones.length!==1)return;
   const socket=o.skeleton.bones[0],inv=o.skeleton.boneInverses[0],pos=o.geometry.attributes.position;
   if(!socket||!inv||!pos)return;
   let low=Infinity,high=-Infinity,radial=0;const v=new T.Vector3();
   for(let i=0;i<pos.count;i++){v.fromBufferAttribute(pos,i).applyMatrix4(inv);low=Math.min(low,v.y);high=Math.max(high,v.y);radial=Math.max(radial,Math.hypot(v.x,v.z))}
   this.items.set(info.hand,{mesh:o,info,socket,low,high,radial});
   this.initialVisibility.set(o,o.visible);
  });
 }
 match(name){
  const side=name==='leftSword'?'left':'right',id=name==='leftSword'?'sword':name,item=this.items.get(side);
  return item?.info.id===id?item:null;
 }
 fitted(side){
  const info=this.items.get(side)?.info;if(!info||!Array.isArray(info.curl)||!Array.isArray(info.thumb))return null;
  const result={};
  for(let i=0;i<3;i++){
   const q=info.thumb[i];if(Array.isArray(q)&&q.length===4)result[side+'Thumb'+['Metacarpal','Proximal','Distal'][i]]=side==='left'?[...q]:[q[0],-q[1],-q[2],q[3]];
  }
  for(const [i,f] of ['Index','Middle','Ring','Little'].entries())for(const [k,j] of ['Proximal','Intermediate','Distal'].entries()){
   const angle=info.curl[i]?.[k];if(Number.isFinite(angle))result[side+f+j]=eulerQuaternion([0,0,side==='left'?-angle:angle]);
  }
  return result;
 }
 show(name,mounted){
  // Existing props are only temporarily hidden during mounted preview if
  // incompatible with the selected action. Exported VRM is never changed.
  const active=this.match(name);for(const [mesh,visible] of this.initialVisibility)mesh.visible=mounted?active?.mesh===mesh&&visible:visible;
 }
 sample(name){
  const item=this.match(name);if(!item)return null;
  // The normalized skeleton has already been posed. Sync raw humanoid bones
  // before reading the actual fitted Weapon_R/L attachment.
  this.vrm.humanoid.update?.();this.vrm.scene.updateMatrixWorld(true);
  const {socket,high,radial}=item;
  const origin=socket.getWorldPosition(new T.Vector3()),axis=new T.Vector3(0,1,0).applyQuaternion(socket.getWorldQuaternion(new T.Quaternion())).normalize();
  const a=name==='shield'?origin.clone():origin.clone().addScaledVector(axis,Math.min(.09,high*.25));
  const b=origin.clone().addScaledVector(axis,name==='shield'?Math.min(.08,high):high);
  const radius=name==='shield'?Math.min(.45,radial):Math.min(.11,Math.max(.035,radial*.65));
  return {shape:capsule(a.toArray(),b.toArray(),radius),origin:b.toArray(),hand:origin.toArray(),direction:axis.toArray(),existing:true};
 }
 restore(){for(const [mesh,visible] of this.initialVisibility)mesh.visible=visible}
}
