import {bodyCapsules,clearanceDepth,correctionCandidates} from './avatar-clearance.js';
import * as T from 'three';
import {WEAPONS} from '../mounted-combat/catalog.js';
import {capsule,sphere} from '../mounted-combat/geometry.js';
import {add,mul,unit,sub,dot,len} from '../core.js';
import {rotate} from '../quaternion.js';
const V=a=>new T.Vector3(...(a??[0,0,0]));
const up=new T.Vector3(0,1,0);
// Original simple game-preview weapons. Their visible striking section is built
// around exactly the same length/base/radius used by the collision capsule.
function makeWeapon(name,s){
 const root=new T.Group(),metal=new T.MeshStandardMaterial({color:0xb5c4d1,metalness:.7,roughness:.3}),wood=new T.MeshStandardMaterial({color:0x6c452a,roughness:.75});
 const addMesh=(geometry,material,y)=>{const m=new T.Mesh(geometry,material);m.position.y=y;root.add(m);return m};
 if(name==='bow'||name==='harpoon'){
  const points=[[-.04,-.42,0],[.13,-.29,0],[.2,0,0],[.13,.29,0],[-.04,.42,0]].map(V);
  addMesh(new T.TubeGeometry(new T.CatmullRomCurve3(points),24,.025,6,false),wood,0);
  addMesh(new T.TubeGeometry(new T.LineCurve3(points[0],points.at(-1)),1,.008,6,false),metal,0);
 }else if(name==='shield'){
  const m=addMesh(new T.CylinderGeometry(.26,.26,.085,24),metal,.12);m.rotation.x=Math.PI/2;
 }else{
  addMesh(new T.CylinderGeometry(.035,.035,s.length+.2,8),wood,(s.length-.2)/2);
  if(name==='hammer')addMesh(new T.BoxGeometry(.34,.24,.27),metal,s.length-.08);
  else if(name==='sword'||name==='leftSword'){
   addMesh(new T.BoxGeometry(.24,.045,.065),metal,.02);
   addMesh(new T.BoxGeometry(.075,s.length-s.base,.035),metal,(s.length+s.base)/2);
   addMesh(new T.ConeGeometry(.046,.10,4),metal,s.length-.02);
  }else addMesh(new T.ConeGeometry(.065,.27,8),metal,s.length-.135);
 }
 root.visible=false;return root;
}
function dispose(root){root.traverse(o=>{o.geometry?.dispose();if(o.material)for(const m of Array.isArray(o.material)?o.material:[o.material])m.dispose()});root.removeFromParent()}
export class CombatRig{
 constructor(scene){this.scene=scene;this.weapons=new Map();this.shots=new Map();this.weapon=null;this.aim=null;this.clearance=null;this.correction=[0,0]}
 available(rig,name){return !!rig?.bones[WEAPONS[name]?.hand]}
 aimAt(p){this.aim=p==null?null:[...p]}
 sample(name,rig,seat,velocity=[0,0,0]){
  if(!name||!this.available(rig,name))return null;
  const existing=rig.equipment?.sample(name);if(existing)return {...existing,velocity:[...velocity]};
  const spec=WEAPONS[name],hand=rig.bones[spec.hand];hand.updateWorldMatrix(true,false);
  const wrist=hand.getWorldPosition(V()),q=hand.getWorldQuaternion(new T.Quaternion()).toArray(),side=spec.hand.startsWith('left')?'left':'right';
  const knuckle=rig.bones[side+'MiddleProximal'];const size=knuckle?Math.max(.55,Math.min(1.35,wrist.distanceTo(knuckle.getWorldPosition(V()))/.0608)):1;
  const point=add(wrist.toArray(),rotate(q,[side==='left'?.046*size:-.046*size,-.014*size,0]));
  let direction=rotate(q,spec.axis);
  const ranged=name==='bow'||name==='harpoon';
  if(ranged){
   const forward=rotate(seat.rotation,[0,0,1]),wanted=this.aim?unit(sub(this.aim,point)):forward;
   // No backwards auto-aim. World direction is constrained to the rider's forward cone.
   direction=dot(wanted,forward)>.25?wanted:forward;
  }
  const shape=capsule(add(point,mul(direction,spec.base*size)),add(point,mul(direction,spec.length*size)),spec.radius*size);
  return {shape,origin:shape.b,direction:unit(direction),hand:point,size,velocity:[...velocity]};
 }
 solveClearance(name,rig,seat,velocity,dt,canCorrect,extraDepth=()=>0){
  if(!name||!rig){this.correction=[0,0];this.clearance=null;return null}
  const hand=rig.bones[WEAPONS[name].hand],rest=hand.quaternion.clone(),solids=bodyCapsules(rig,WEAPONS[name].hand);
  const ranged=name==='bow'||name==='harpoon',evaluate=angles=>{
   hand.quaternion.copy(rest).multiply(new T.Quaternion().setFromEuler(new T.Euler(0,angles[0],angles[1])));hand.updateWorldMatrix(false,true);
   const sample=this.sample(name,rig,seat,velocity),body=clearanceDepth(sample.shape,solids),mount=extraDepth(sample.shape);
   const depth=body.depth+mount;return {sample,depth,contacts:[...body.contacts,...(mount>.002?['creature surface']:[])],clear:body.clear&&mount<=.002};
  };
  let safe=null;
  if(dt>0){
   let best=[0,0],score=Infinity;
   if(canCorrect&&!ranged)for(const candidate of correctionCandidates()){const r=evaluate(candidate),cost=r.depth*10+Math.hypot(...candidate)*.07;if(cost<score){score=cost;best=candidate}if(r.clear&&(!safe||Math.hypot(...candidate)<Math.hypot(...safe)))safe=candidate}
   const step=Math.min(1,dt*10);this.correction=this.correction.map((v,i)=>v+(best[i]-v)*step);
  }
  let actual=evaluate(canCorrect&&!ranged?this.correction:[0,0]);
  // Prefer smooth correction; if interpolation crosses a collider, use the
  // nearest already validated bounded wrist pose rather than passing through.
  if(!actual.clear&&safe){this.correction=[...safe];actual=evaluate(this.correction)}
  this.clearance={clear:actual.clear,depth:actual.depth,contacts:actual.contacts,correction:[...this.correction]};
  return {...actual.sample,blocked:!actual.clear};
 }
 draw(name,sample){
  for(const [key,root] of this.weapons)root.visible=key===name&&!!sample&&!sample.existing;if(!name||!sample||sample.existing)return;
  let root=this.weapons.get(name);if(!root){root=makeWeapon(name,WEAPONS[name]);this.scene.add(root);this.weapons.set(name,root)}
  root.visible=true;root.scale.setScalar(sample.size??1);root.position.fromArray(sample.hand);if(name==='bow'||name==='harpoon'){
   const z=V(sample.direction).normalize(),y=up.clone().addScaledVector(z,-up.dot(z));if(y.lengthSq()<1e-5)y.set(1,0,0).addScaledVector(z,-z.x);y.normalize();
   const x=y.clone().cross(z).normalize();root.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z));
  }else root.quaternion.setFromUnitVectors(up,V(sample.direction).normalize());
  this.weapon=name;
 }
 updateProjectiles(items){
  const live=new Set(items.map(p=>p.id));
  for(const [id,m] of this.shots)if(!live.has(id)){dispose(m);this.shots.delete(id)}
  for(const p of items){
   let m=this.shots.get(p.id);if(!m){
    m=new T.Mesh(new T.CylinderGeometry(.012,.028,.36,8),new T.MeshStandardMaterial({color:0xdfc17c,metalness:.2,roughness:.5}));this.scene.add(m);this.shots.set(p.id,m);
   }
   m.position.fromArray(p.position);m.quaternion.setFromUnitVectors(up,V(p.velocity).normalize());
  }
 }
 clear(){for(const root of this.weapons.values())dispose(root);for(const root of this.shots.values())dispose(root);this.weapons.clear();this.shots.clear();this.weapon=null;this.aim=null;this.clearance=null;this.correction=[0,0]}
}
export function extendCombatSockets(asset,sockets){
 const hind=asset.legs.find(l=>l.id==='HindR');
 if(hind)sockets.hindFootR={position:hind.end.getWorldPosition(V()).toArray(),rotation:hind.end.getWorldQuaternion(new T.Quaternion()).toArray(),velocity:[0,0,0]};
 return sockets;
}
export function creatureVolume(track,sockets){const s=sockets[track.socket];if(!s)return null;return {shape:sphere(s.position,track.radius),origin:s.position,direction:rotate(s.rotation,[0,0,1]),velocity:s.velocity}}
