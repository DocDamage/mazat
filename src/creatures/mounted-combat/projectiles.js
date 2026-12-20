import {PROJECTILES} from './catalog.js';
import {sphere,sweepCapsules,targetCapsule} from './geometry.js';
import {eligible,resolveDamage,mediumAt} from './damage.js';
import {add,mul,unit,mix,len,sub,finite} from '../core.js';
export class ProjectileSystem{
 constructor(){this.items=[];this.serial=0}
 clear(){this.items=[]}
 spawn(spec){
  const p=PROJECTILES[spec.kind];if(!p||this.items.length>=64)return null;
  const direction=unit(spec.direction),inherited=spec.velocity??[0,0,0];
  const item={...spec,...p,id:'projectile-'+(++this.serial),position:[...spec.position],velocity:add(mul(direction,p.speed),inherited),age:0};this.items.push(item);
  return item;
 }
 step(dt,targets,world){
  finite(dt,0,.1);const hits=[],alive=[];
  for(const p of this.items){
   // New projectiles can begin partway through a tick; consume only remainder.
   const skip=p.delay??0,h=Math.min(Math.max(0,dt-skip),p.life-p.age);delete p.delay;
   if(h<=0){if(p.age<p.life)alive.push(p);continue}
   const old=p.position,vel=add(mul(p.velocity,Math.exp(-p.drag*h)),[0,-p.gravity*h,0]),next=add(old,mul(add(p.velocity,vel),h*.5));
   const a=sphere(old,p.radius),b=sphere(next,p.radius);
   const candidates=[];
   for(const target of targets){
    if(!eligible(target,p.team,p.owner))continue;
    const prev=targetCapsule(target,true),curr=targetCapsule(target);
    // Restrict target path to same post-release fraction of fixed tick.
    const x={a:mix(prev.a,curr.a,skip/dt),b:mix(prev.b,curr.b,skip/dt),r:prev.r};
    const end=Math.min(1,(skip+h)/dt),y={a:mix(prev.a,curr.a,end),b:mix(prev.b,curr.b,end),r:curr.r};
    const hit=sweepCapsules(a,b,x,y);if(hit)candidates.push({target,hit});
   }
   candidates.sort((a,b)=>a.hit.t-b.hit.t||String(a.target.id).localeCompare(String(b.target.id)));
   const clearTo=t=>{const point=mix(old,next,t);return mediumAt(world,point)===p.medium&&point[1]>=world.groundHeight(point)&&world.clear(old,point,p.radius)};
   const nearest=candidates[0];
   if(nearest&&clearTo(nearest.hit.t)){
    const result=resolveDamage(nearest.target,{target:nearest.target.id,attack:p.attack,strike:p.strike,source:old,point:nearest.hit.b,damage:p.damage,projectile:p.id,owner:p.owner,team:p.team});
    if(result)hits.push(result);continue
   }
   // World obstruction or crossing the waterline terminates this projectile.
   if(!clearTo(1))continue;
   p.position=next;p.velocity=vel;p.age+=h;if(p.age<p.life&&len(vel)>.1)alive.push(p);
  }
  this.items=alive;return hits;
 }
}
