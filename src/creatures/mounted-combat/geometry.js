import {vec,finite,add,sub,mul,dot,len,mix,clamp} from '../core.js';
const EPS=1e-9;
// Closest points of two finite segments, including zero-length capsules.
export function closestSegments(a,b,c,d){
 const u=sub(b,a),v=sub(d,c),w=sub(a,c),A=dot(u,u),E=dot(v,v),F=dot(v,w);let s=0,t=0;
 if(A<=EPS&&E<=EPS)return {a,b:c,distance:len(w)};
 if(A<=EPS)t=clamp(F/E,0,1);
 else{
  const C=dot(u,w);
  if(E<=EPS)s=clamp(-C/A,0,1);
  else{
   const B=dot(u,v),den=A*E-B*B;s=den>EPS?clamp((B*F-C*E)/den,0,1):0;
   t=(B*s+F)/E;
   if(t<0){t=0;s=clamp(-C/A,0,1)}
   else if(t>1){t=1;s=clamp((B-C)/A,0,1)}
  }
 }
 const p=mix(a,b,s),q=mix(c,d,t);return {a:p,b:q,distance:len(sub(p,q))};
}
export function capsule(a,b,r){return {a:vec(a),b:vec(b),r:finite(r,0,20)}}
export const sphere=(p,r)=>capsule(p,p,r);
export function interpolateCapsule(a,b,t){return {a:mix(a.a,b.a,t),b:mix(a.b,b.b,t),r:mix([a.r],[b.r],t)[0]}}
const travel=(a,b)=>Math.max(len(sub(a.a,b.a)),len(sub(a.b,b.b)))+Math.abs(b.r-a.r);
function overlapsBounds(a,b,c,d){
 for(let i=0;i<3;i++){
  const lo=Math.min(a.a[i],a.b[i],b.a[i],b.b[i])-Math.max(a.r,b.r),hi=Math.max(a.a[i],a.b[i],b.a[i],b.b[i])+Math.max(a.r,b.r);
  const l=Math.min(c.a[i],c.b[i],d.a[i],d.b[i])-Math.max(c.r,d.r),h=Math.max(c.a[i],c.b[i],d.a[i],d.b[i])+Math.max(c.r,d.r);
  if(lo>h||l>hi)return false;
 }
 return true;
}
// Continuous sweep under linear endpoint motion. Conservative advancement
// uses a Lipschitz bound on distance change; adaptive fallback resolves grazing
// contacts. A 0.25 mm contact tolerance is explicit, not an arbitrary hit radius.
export function sweepCapsules(a,b,c,d,{from=0,to=1,tolerance=.00025}={}){
 if(from>to||from<0||to>1)throw Error('Bad sweep interval');
 if(!overlapsBounds(a,b,c,d))return null;
 const speed=travel(a,b)+travel(c,d);
 const evalAt=t=>{const x=interpolateCapsule(a,b,t),y=interpolateCapsule(c,d,t),near=closestSegments(x.a,x.b,y.a,y.b);return {...near,t,gap:near.distance-x.r-y.r}};
 let t=from;
 for(let i=0;i<80;i++){
  const h=evalAt(t);if(h.gap<=tolerance)return h;
  if(speed<EPS||t>=to||h.gap>speed*(to-t)+tolerance)return null;
  t=Math.min(to,t+Math.max(1e-12,(h.gap-tolerance)*.9/speed));
 }
 // Branch-and-bound catches near-tangent paths without assuming sampled endpoints overlap.
 function search(l,r,depth){
  const h=evalAt(l);if(h.gap<=tolerance)return h;
  if(h.gap>speed*(r-l)+tolerance)return null;
  const m=(l+r)/2,mid=evalAt(m);
  if((r-l)*speed<=tolerance||depth>=22){return mid.gap<=2*tolerance?mid:null}
  if(mid.gap>speed*(r-l)/2+tolerance)return null;
  return search(l,m,depth+1)??search(m,r,depth+1);
 }
 return search(t,to,0);
}
export function targetCapsule(target,previous=false){
 const p=previous?(target.previous??target.position):target.position;
 const h=target.halfHeight??0;
 if(previous&&target.previousCapsule)return capsule(target.previousCapsule.a,target.previousCapsule.b,target.previousCapsule.r);
 if(!previous&&target.capsule)return capsule(target.capsule.a,target.capsule.b,target.capsule.r);
 return capsule(add(p,[0,-h,0]),add(p,[0,h,0]),target.radius);
}
