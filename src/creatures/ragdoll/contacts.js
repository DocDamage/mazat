import {V,Q,clamp,capsuleNear} from './math.js';
import {effective,project,impulse} from './body.js';
const capAt=(body,p,q)=>{const d=body.axis.clone().applyQuaternion(q).multiplyScalar(body.half);return {a:p.clone().sub(d),b:p.clone().add(d)}};
function ground(world,p,r){
 const h=world.groundHeight(p.toArray());if(!Number.isFinite(h)||p.y-r>=h)return [];
 const e=.01,x=p.toArray(),dx=(world.groundHeight([x[0]+e,x[1],x[2]])-world.groundHeight([x[0]-e,x[1],x[2]]))/(2*e);
 const dz=(world.groundHeight([x[0],x[1],x[2]+e])-world.groundHeight([x[0],x[1],x[2]-e]))/(2*e);
 const normal=V(-dx,1,-dz).normalize();return [{normal,depth:(h+r-p.y)*normal.y,material:'ground'}];
}
export function environmentContacts(body,world,ccd){
 if(world.ragdollRegionClear?.(body.p,ccd?body.oldP:null,body.contactExtent))return [];
 const c=body.capsule(),old=ccd?capAt(body,body.oldP,body.oldQ):null,out=[];
 const n=Math.max(1,Math.min(6,Math.ceil(body.half/body.radius)));
 const samples=Array.from({length:n+1},(_,i)=>({p:c.a.clone().lerp(c.b,i/n),from:old?old.a.clone().lerp(old.b,i/n):null,r:body.radius}));
 for(const local of body.supportPoints??[])samples.push({p:body.point(local),from:ccd?local.clone().applyQuaternion(body.oldQ).add(body.oldP):null,r:body.pointRadius});
 for(let i=0;i<samples.length;i++){
  const {p,from,r}=samples[i],raw=world.ragdollContacts?.(p.toArray(),r)??ground(world,p,r);
  if(ccd&&world.ragdollSweep){
   const hit=world.ragdollSweep(from.toArray(),p.toArray(),r);
   if(hit&&hit.t<1){
    const normal=Array.isArray(hit.normal)?V(...hit.normal):hit.normal.clone();
    const stop=V(...hit.center),depth=Math.max(0,stop.clone().sub(p).dot(normal));
    if(depth>.001)raw.push({normal,depth,material:hit.material??'solid',swept:true});
   }
  }
  for(const x of raw){
   const normal=Array.isArray(x.normal)?V(...x.normal):x.normal.clone();
   if(!Number.isFinite(x.depth)||x.depth<=0||normal.lengthSq()<1e-8)continue;normal.normalize();
   out.push({a:body,b:null,pa:p.clone().addScaledVector(normal,-r),pb:null,n:normal,depth:x.depth,material:x.material??'solid',key:body.id+':'+(x.material??'solid')+':'+i});
  }
 }
 return out;
}
export function pairContact(a,b){
 const broad=a.radius+a.half+b.radius+b.half;if(a.p.distanceToSquared(b.p)>broad*broad)return null;
 const x=a.capsule(),y=b.capsule(),near=capsuleNear(x.a,x.b,y.a,y.b),depth=x.r+y.r-near.distance;if(depth<=0)return null;
 const n=near.a.clone().sub(near.b);if(n.lengthSq()<1e-10)n.copy(a.p).sub(b.p);if(n.lengthSq()<1e-10)n.set(1,0,0);n.normalize();
 return {a,b,pa:near.a.addScaledVector(n,-x.r),pb:near.b.addScaledVector(n,y.r),n,depth,material:'actor',key:a.id+'|'+b.id};
}
function relative(c){return c.a.pointVelocity(c.pa).sub(c.b?c.b.pointVelocity(c.pb):V())}
export function projectContact(c){
 const {a,b,pa,pb,n}=c,w=effective(a,pa,n)+effective(b,pb,n);
 if(w<1e-10)return;
 const j=Math.max(0,c.depth-.0008)*.85/w;
 project(a,pa,n,j);project(b,pb,n,-j);
 if(!b&&n.y>.45)a.support=true;
}
export function contactSpeed(c){return Math.max(0,-relative(c).dot(c.n))}
export function finishContact(c,incoming,{friction=.68,restitution=.08}={}){
 const {a,b,pa,pb,n}=c,w=effective(a,pa,n)+effective(b,pb,n);
 if(w<1e-10)return;
 const rel=relative(c),speed=rel.dot(n),goal=incoming>1.4?incoming*restitution:0;
 // Positional correction can inject energy. Remove artificial separating
 // speed beyond the restitution target, while not pulling a free body inward.
 const change=clamp(goal-speed,-3,55),j=change/w;
 if(speed<goal||speed>goal+1.0){impulse(a,pa,n,j);impulse(b,pb,n,-j)}
 const tangent=relative(c);tangent.addScaledVector(n,-tangent.dot(n));const l=tangent.length();if(l<1e-7)return;
 const t=tangent.divideScalar(l),wt=effective(a,pa,t)+effective(b,pb,t);
 if(wt<1e-10)return;
 const jt=Math.min(l/wt,friction*Math.max(Math.abs(j),incoming/w,.04/w));
 impulse(a,pa,t,-jt);impulse(b,pb,t,jt);
}
