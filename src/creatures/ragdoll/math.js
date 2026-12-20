import * as T from 'three';
export const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
export const Q=()=>new T.Quaternion();
export const clamp=T.MathUtils.clamp;
export const finiteVec=v=>v.toArray().every(Number.isFinite);
export const up=()=>V(0,1,0);
export function quatVector(q){
 q=q.clone().normalize();if(q.w<0)q.set(-q.x,-q.y,-q.z,-q.w);
 const a=2*Math.acos(clamp(q.w,-1,1)),s=Math.hypot(q.x,q.y,q.z);
 return s<1e-8?V():V(q.x,q.y,q.z).multiplyScalar(a/s);
}
export function applyRotation(q,delta,limit=.3){
 const n=delta.length();if(n<1e-9)return q;
 return q.premultiply(Q().setFromAxisAngle(delta.clone().divideScalar(n),Math.min(n,limit))).normalize();
}
export function angularVelocity(old,next,dt){return quatVector(next.clone().multiply(old.clone().invert())).divideScalar(dt)}
export function setWorldPosition(node,p,children=true){
 node.position.copy(node.parent?node.parent.worldToLocal(p.clone()):p);node.updateWorldMatrix(false,children);
}
export function setWorldRotation(node,q,children=true){
 node.quaternion.copy(node.parent?node.parent.getWorldQuaternion(Q()).invert().multiply(q):q).normalize();node.updateWorldMatrix(false,children);
}
export function worldPose(node){return {p:node.getWorldPosition(V()),q:node.getWorldQuaternion(Q())}}
export function capsuleNear(a,b,c,d){
 const u=b.clone().sub(a),v=d.clone().sub(c),w=a.clone().sub(c),A=u.lengthSq(),E=v.lengthSq(),F=v.dot(w);let s=0,t=0;
 if(A<1e-10&&E<1e-10)return {a:a.clone(),b:c.clone(),distance:a.distanceTo(c)};
 if(A<1e-10)t=clamp(F/E,0,1);
 else{const C=u.dot(w);if(E<1e-10)s=clamp(-C/A,0,1);else{const B=u.dot(v),den=A*E-B*B;s=den>1e-10?clamp((B*F-C*E)/den,0,1):0;t=(B*s+F)/E;if(t<0){t=0;s=clamp(-C/A,0,1)}else if(t>1){t=1;s=clamp((B-C)/A,0,1)}}}
 const p=a.clone().addScaledVector(u,s),q=c.clone().addScaledVector(v,t);return {a:p,b:q,distance:p.distanceTo(q)};
}
export function yawQuaternion(direction,fallback=0){
 const a=Math.hypot(direction.x,direction.z)>1e-5?Math.atan2(direction.x,direction.z):fallback;
 return Q().setFromAxisAngle(up(),a);
}
