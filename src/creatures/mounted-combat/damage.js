import {dot,sub,unit,clamp} from '../core.js';
export function eligible(target,team,owner){
 return target?.id!=null&&target.id!==owner&&target.health>0&&!target.friendly&&!target.invulnerable&&(team==null||target.team==null||target.team!==team);
}
export function facing(target,source){
 return !target.forward||dot(unit(target.forward),unit(sub(source,target.position)))>=.25;
}
export function resolveDamage(target,hit){
 if(!eligible(target,hit.team,hit.owner))return null;
 const block=target.guard&&facing(target,hit.source);
 const parried=!!(block&&target.parry&&!hit.projectile);
 const armor=clamp(Number.isFinite(target.armor)?target.armor:0,0,.9);
 const damage=parried||hit.damage<=0?0:Math.max(1,Math.round(hit.damage*(1-armor)*(block?.25:1)));
 target.health=Math.max(0,target.health-damage);
 if(hit.stagger&&!block)target.stagger=Math.max(target.stagger??0,hit.stagger);
 return {...hit,damage,blocked:!!block,parried,remaining:target.health,defeated:target.health===0};
}
export function mediumAt(world,p){
 const h=world?.waterHeight?.(p);return h!=null&&p[1]<h-.02?'wet':'dry';
}
export function validMedium(mode,world,source,contact){
 const a=mediumAt(world,source),b=mediumAt(world,contact);
 return mode==='swim'?a===b:b==='dry'&&a==='dry';
}
