import {V,Q,clamp,finiteVec,applyRotation,angularVelocity} from './math.js';
export class RigidCapsule{
 constructor({id,actor,region,p,q,axis,half,radius,mass,kinematic=false,supportPoints=[],pointRadius=.012}){
  if(!finiteVec(p)||!finiteVec(axis)||!q.toArray().every(Number.isFinite)||![half,radius,mass].every(Number.isFinite)||half<0||radius<=0||mass<=0)throw Error('Invalid rigid capsule '+id);
  Object.assign(this,{id,actor,region,p:p.clone(),q:q.clone().normalize(),axis:axis.clone().normalize(),half,radius,mass,kinematic});
  this.invMass=kinematic?0:1/mass;this.invInertia=kinematic?0:1/(mass*(radius*radius*.4+half*half/3));
  this.supportPoints=supportPoints.map(p=>p.clone());this.pointRadius=pointRadius;this.contactExtent=Math.max(half+radius,...this.supportPoints.map(p=>p.length()+pointRadius));this.v=V();this.w=V();this.oldP=this.p.clone();this.oldQ=this.q.clone();this.support=false;
 }
 point(local){return local.clone().applyQuaternion(this.q).add(this.p)}
 local(world){return world.clone().sub(this.p).applyQuaternion(this.q.clone().invert())}
 capsule(){const d=this.axis.clone().applyQuaternion(this.q).multiplyScalar(this.half);return {a:this.p.clone().sub(d),b:this.p.clone().add(d),r:this.radius}}
 pointVelocity(p){return this.v.clone().add(this.w.clone().cross(p.clone().sub(this.p)))}
 begin(h,world){
  this.support=false;if(this.kinematic)return;
  this.oldP.copy(this.p);this.oldQ.copy(this.q);
  const water=world.waterHeight?.(this.p.toArray()),fraction=water==null?0:clamp((water-this.p.y+this.radius)/(2*this.radius),0,1);
  // Low buoyancy for dense bodies, slightly positive for breathing torso.
  const buoyancy=['torso','pelvis','head'].includes(this.region)?1.18:.86;
  this.v.y+=(-9.81+9.81*fraction*buoyancy)*h;
  this.v.multiplyScalar(Math.exp(-(.16+fraction*3.2)*h)).clampLength(0,55);
  this.w.multiplyScalar(Math.exp(-(1.2+fraction*4.5)*h)).clampLength(0,24);
  this.p.addScaledVector(this.v,h);this.trackEnvelope?.(this);applyRotation(this.q,this.w.clone().multiplyScalar(h),.4);
 }
 end(h){
  if(this.kinematic)return;
  this.v.copy(this.p).sub(this.oldP).divideScalar(h).clampLength(0,55);
  this.w.copy(angularVelocity(this.oldQ,this.q,h)).clampLength(0,24);
  if(!finiteVec(this.p)||!finiteVec(this.v)||!finiteVec(this.w)||!this.q.toArray().every(Number.isFinite))throw Error('Non-finite ragdoll state '+this.id);
 }
}
export function effective(body,point,n){
 if(!body||body.kinematic)return 0;
 const x=point.x-body.p.x,y=point.y-body.p.y,z=point.z-body.p.z,cx=y*n.z-z*n.y,cy=z*n.x-x*n.z,cz=x*n.y-y*n.x;return body.invMass+body.invInertia*(cx*cx+cy*cy+cz*cz);
}
export function project(body,point,n,lambda){
 if(!body||body.kinematic)return;
 const arm=point.clone().sub(body.p);
 body.p.addScaledVector(n,lambda*body.invMass);body.trackEnvelope?.(body);
 applyRotation(body.q,arm.cross(n).multiplyScalar(lambda*body.invInertia),.16);
}
export function impulse(body,point,n,j){
 if(!body||body.kinematic)return;
 body.v.addScaledVector(n,j*body.invMass);
 body.w.addScaledVector(point.clone().sub(body.p).cross(n),j*body.invInertia);
}
