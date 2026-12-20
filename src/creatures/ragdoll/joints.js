import {V,Q,clamp,quatVector,applyRotation} from './math.js';
import {effective,project} from './body.js';
const rad=Math.PI/180,axes=[V(1,0,0),V(0,1,0),V(0,0,1)];
export class Joint{
 constructor(a,b,anchor,rest,spec){
  this.a=a;this.b=b;this.localA=a.local(anchor);this.localB=b.local(anchor);this.rest=rest.clone();
  this.spec=spec;this.axis=b.axis.clone();this.swing=spec.swing*rad;this.twist=spec.twist*rad;this.hingeAxis=spec.hinge?V(...spec.hinge).normalize():null;this.inverseRest=this.rest.clone().invert();
 }
 error(){return this.a.point(this.localA).distanceTo(this.b.point(this.localB))}
 solveAnchor(){
  // Three orthogonal Jacobian projections; anchors stay coherent even for
  // branched skeletons. Rotate bodies using their approximate inverse inertia.
  for(const n of axes){
   const a=this.a.point(this.localA),b=this.b.point(this.localB),d=(b.x-a.x)*n.x+(b.y-a.y)*n.y+(b.z-a.z)*n.z,w=effective(this.a,a,n)+effective(this.b,b,n);
   if(w<1e-10)continue;const j=clamp(d,-.25,.25)*.92/w;
   project(this.a,a,n,j);project(this.b,b,n,-j);
  }
 }
 limit(){
  const relative=this.a.q.clone().invert().multiply(this.b.q),delta=this.inverseRest.clone().multiply(relative).normalize();
  let target;
  if(this.spec.hinge){
   const axis=this.hingeAxis,raw=quatVector(delta).dot(axis);
   target=Q().setFromAxisAngle(axis,clamp(raw,this.spec.hingeMin*rad,this.spec.hingeMax*rad));
   // Small off-axis cone for actual retargeted rigs, not a hard 1DOF snap.
   const remainder=target.clone().invert().multiply(delta),rv=quatVector(remainder);
   if(rv.length()>.34)rv.setLength(.34);target.multiply(Q().setFromAxisAngle(rv.lengthSq()?rv.clone().normalize():V(1,0,0),rv.length()));
  }else{
   const axis=this.axis,amount=V(delta.x,delta.y,delta.z).dot(axis),t=Q().set(axis.x*amount,axis.y*amount,axis.z*amount,delta.w).normalize();
   const s=delta.clone().multiply(t.clone().invert()),sv=quatVector(s),tw=quatVector(t).dot(axis);
   const swingAngle=Math.min(sv.length(),this.swing);
   const swingQ=Q().setFromAxisAngle(sv.lengthSq()?sv.normalize():V(1,0,0),swingAngle);
   target=swingQ.multiply(Q().setFromAxisAngle(axis,clamp(tw,-this.twist,this.twist)));
  }
  return this.a.q.clone().multiply(this.rest).multiply(target);
 }
 solveLimit(stiffness=.65){
  const wanted=this.limit(),error=quatVector(wanted.multiply(this.b.q.clone().invert())),wa=this.a.invInertia,wb=this.b.invInertia,w=wa+wb;
  if(w<1e-10)return;if(error.length()>.35)error.setLength(.35);error.multiplyScalar(stiffness);
  applyRotation(this.a.q,error.clone().multiplyScalar(-wa/w),.18);applyRotation(this.b.q,error.multiplyScalar(wb/w),.18);
 }
}
