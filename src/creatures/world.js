import {registerWorkerWorld} from './physics-workers/world-registry.js';
import {add,clamp,mul,sub,len,vec,finite,dot,unit} from './core.js';
// Deterministic preview environment. Not a replacement for game-engine physics.
export function arena({floor=0,water=null,bounds=100,obstacles=[]}={}){
 finite(floor);if(water!==null)finite(water,floor);finite(bounds,2,10000);
 obstacles.forEach(o=>{vec(o.center);finite(o.radius,.01)});
 function clear(a,b,radius=0){
   vec(a);vec(b);finite(radius,0);
   const d=sub(b,a),dd=d.reduce((s,x)=>s+x*x,0);
   return obstacles.every(o=>{
     const t=dd?clamp(sub(o.center,a).reduce((s,x,i)=>s+x*d[i],0)/dd,0,1):0;
     return len(sub(o.center,add(a,mul(d,t))))>o.radius+radius;
   });
 }
 function ragdollContacts(p,r){
   const out=[];if(p[1]-r<floor)out.push({normal:[0,1,0],depth:floor+r-p[1],material:'ground'});
   for(const i of [0,2])for(const sign of [-1,1]){const depth=sign*p[i]+r-bounds;if(depth>0){const n=[0,0,0];n[i]=-sign;out.push({normal:n,depth,material:'wall'})}}
   for(const o of obstacles){const d=sub(p,o.center),depth=r+o.radius-len(d);if(depth>0)out.push({normal:unit(d,[0,1,0]),depth,material:'obstacle'})}
   return out;
 }
 function ragdollSweep(a,b,r){
   const d=sub(b,a),dd=dot(d,d);let best=null;
   const hit=(t,normal,material)=>{if(t>=0&&t<=1&&(!best||t<best.t))best={t,normal,material,center:add(a,mul(d,t))}};
   if(a[1]>=floor+r&&b[1]<floor+r)hit((floor+r-a[1])/d[1],[0,1,0],'ground');
   for(const i of [0,2])for(const sign of [-1,1])if(sign*a[i]<=bounds-r&&sign*b[i]>bounds-r){const n=[0,0,0];n[i]=-sign;hit((sign*(bounds-r)-a[i])/d[i],n,'wall')}
   if(dd>1e-10)for(const o of obstacles){
     const q=sub(a,o.center),rad=r+o.radius,c=dot(q,q)-rad*rad;if(c<=0)continue;
     const b0=dot(q,d),disc=b0*b0-dd*c;if(disc<0)continue;
     const t=(-b0-Math.sqrt(disc))/dd;if(t>=0&&t<=1)hit(t,unit(sub(add(a,mul(d,t)),o.center),[0,1,0]),'obstacle');
   }
   return best;
 }
 const world={
   ragdollContacts,ragdollSweep,
   // Conservative clear envelope includes all support points and both swept
   // endpoints. Only the uniform arena owns this guarantee.
   ragdollRegionClear(p,old,r){
     if(obstacles.length)return false;
     const inside=v=>v.y-r>=floor&&Math.abs(v.x)+r<=bounds&&Math.abs(v.z)+r<=bounds;
     return inside(p)&&(!old||inside(old));
   },
   flatFloor:floor, floorHeight:()=>floor, groundHeight:()=>floor, waterHeight:()=>water,
   clear,
   move(from,to,radius){
     const p=[clamp(to[0],-bounds,bounds),Math.max(floor,to[1]),clamp(to[2],-bounds,bounds)];
     return clear(from,p,radius)?{position:p,blocked:false}:{position:[...from],blocked:true};
   }
 };
 return registerWorkerWorld(world,()=>({kind:"arena",floor,water,bounds,obstacles:obstacles.map(o=>({center:o.center.slice(),radius:o.radius}))}));
}
