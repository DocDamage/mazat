import { clamp, finite, vec, cross, add, mul } from './core.js';
export const identity = () => [0,0,0,1];
export function quat(q) {
  if (!Array.isArray(q) || q.length !== 4) throw Error('Expected quaternion');
  q.forEach(v => finite(v));
  const n = Math.hypot(...q);
  if (n < 1e-9) throw Error('Zero quaternion');
  return q.map(v=>v/n);
}
export function product(a,b) {
  const [x,y,z,w]=a,[X,Y,Z,W]=b;
  return quat([w*X+x*W+y*Z-z*Y,w*Y-x*Z+y*W+z*X,w*Z+x*Y-y*X+z*W,w*W-x*X-y*Y-z*Z]);
}
export const inverse=q=>[-q[0],-q[1],-q[2],q[3]];
export function axisAngle(axis,angle) {
  vec(axis); finite(angle);
  const n=Math.hypot(...axis); if(n<1e-8) throw Error('Zero axis');
  return [...axis.map(v=>v/n*Math.sin(angle/2)),Math.cos(angle/2)];
}
export function rotate(q,v) {
  const u=q.slice(0,3), t=mul(cross(u,v),2);
  return add(v,add(mul(t,q[3]),cross(u,t)));
}
export function slerp(a,b,t) {
  t=clamp(t,0,1); a=quat(a);b=quat(b);
  let d=a.reduce((s,v,i)=>s+v*b[i],0);
  if(d<0){b=b.map(v=>-v);d=-d}
  if(d>.9995)return quat(a.map((v,i)=>v+(b[i]-v)*t));
  const theta=Math.acos(clamp(d,-1,1)),s=Math.sin(theta);
  return quat(a.map((v,i)=>(v*Math.sin((1-t)*theta)+b[i]*Math.sin(t*theta))/s));
}
export function orientation(yaw,pitch=0,bank=0){
  return product(product(axisAngle([0,1,0],yaw),axisAngle([1,0,0],-pitch)),axisAngle([0,0,1],bank));
}
