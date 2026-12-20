import {ATTACKS,WEAPONS,PROJECTILES} from './catalog.js';
import {ProjectileSystem} from './projectiles.js';
import {sweepCapsules,targetCapsule,interpolateCapsule} from './geometry.js';
import {eligible,resolveDamage,validMedium,mediumAt} from './damage.js';
import {clamp,finite,mix,unit,dot,sub} from '../core.js';
const phase=(t,x)=>clamp((t-x.at)/x.duration,0,1);
export class MountedCombat {
 constructor(){this.move=null;this.serial=0;this.cooldown=0;this.projectiles=new ProjectileSystem();this.events=[];this.previous={};this.buffer=null;this.lastHits=[]}
 canStart(name,c){
  const m=ATTACKS[name];if(!m||!m.modes.includes(c.mode)||c.transitioning||c.maneuver||c.stamina+1e-9<m.cost||m.mounted&&!c.mounted)return false;
  return m.tracks.every(t=>t.actor==='creature'?!!c.clips[t.clip]&&!!c.sockets[t.socket]:c.weaponAvailable(t.weapon)&&(!t.projectile||(!c.surfaceMismatch&&c.medium===PROJECTILES[t.projectile].medium)));
 }
 start(name,c){
  if(this.move||this.cooldown>0||!this.canStart(name,c))return false;
  const m=ATTACKS[name];this.move={...m,name,id:++this.serial,time:0,old:0,mode:c.mode,requiresRider:!!m.mounted,hit:new Set(),released:new Set()};
  this.previous={};this.events.push({type:'start',name,attack:this.serial});c.consume(m.cost);return true;
 }
 request(name,c){
  if(this.start(name,c))return true;
  const m=this.move;if(!m||m.time/m.duration<.52||!m.chains?.includes(name)||!this.canStart(name,c))return false;
  this.buffer=name;return true;
 }
 cancel(reason='cancel',purge=false){
  if(this.move)this.events.push({type:reason,name:this.move.name,attack:this.move.id});
  this.move=null;this.previous={};this.buffer=null;this.cooldown=.14;if(purge)this.projectiles.clear();
 }
 reset(){this.cancel('reset',true);this.cooldown=0;this.events=[];this.lastHits=[]}
 // Begin once after simulation changes creature position/mode, before either mixer.
 begin(dt,c){
  finite(dt,0,.1);this.cooldown=Math.max(0,this.cooldown-dt);
  if(!this.move)return;
  const m=this.move;
  if(c.mode!==m.mode||c.transitioning||c.maneuver||m.requiresRider&&!c.mounted){this.cancel('interrupted');return}
  m.old=m.time;m.time=Math.min(m.duration,m.time+dt);
 }
 frame(actor){
  const m=this.move;if(!m)return null;
  const t=m.tracks.find(x=>x.actor===actor&&m.time>=x.at&&m.old<x.at+x.duration);
  return t?{name:t.clip,phase:phase(m.time,t),weapon:t.weapon,track:t}:null;
 }
 weapon(){return this.move?.tracks.find(t=>t.actor==='rider')?.weapon??null}
 defense(){
  const m=this.move,t=m?.tracks.find(x=>x.guard);if(!t)return {guard:false,parry:false};
  const p=phase(m.time,t),guard=p>=t.guard[0]&&p<=t.guard[1];return {guard,parry:guard&&!!t.parry};
 }
 activeInterval(t,dt){
  const m=this.move;if(!t.active||dt<=0)return null;
  const s=t.at+t.duration*t.active[0],e=t.at+t.duration*t.active[1],a=Math.max(m.old,s),b=Math.min(m.time,e);
  return b>a?[clamp((a-m.old)/dt,0,1),clamp((b-m.old)/dt,0,1)]:null;
 }
 // volumes are sampled AFTER creature mixer and rider IK on every fixed step.
 finish(dt,c,volumes,targets,world){
  const m=this.move,hits=[];if(m){
   const pending=[];
   for(const t of m.tracks){
    const cur=volumes[t.name],prev=this.previous[t.name]??cur;if(!cur||!prev)continue;
    if(t.projectile&&!m.released.has(t.name)){
     const marker=t.at+t.release*t.duration;
     if(m.old<marker&&m.time>=marker){
      m.released.add(t.name);const f=clamp((marker-m.old)/dt,0,1),position=mix(prev.origin,cur.origin,f),direction=unit(mix(prev.direction,cur.direction,f));
      const v=mix(prev.velocity??[0,0,0],cur.velocity??[0,0,0],f);
      if(!cur.blocked&&!prev.blocked&&mediumAt(world,position)===PROJECTILES[t.projectile].medium&&world.clear(cur.hand??position,position,PROJECTILES[t.projectile].radius)){
       const p=this.projectiles.spawn({kind:t.projectile,position,direction,velocity:v,attack:m.id,strike:t.name,owner:c.owner,team:c.team,damage:t.damage,delay:f*dt});
       if(p)this.events.push({type:'release',id:p.id,attack:m.id});
      }
     }
    }
    const active=this.activeInterval(t,dt);if(!active||!cur.shape||!prev.shape||cur.blocked||prev.blocked)continue;
    for(const target of targets){
     const key=t.name+':'+target.id;if(m.hit.has(key)||!eligible(target,c.team,c.owner))continue;
     const hit=sweepCapsules(prev.shape,cur.shape,targetCapsule(target,true),targetCapsule(target),{from:active[0],to:active[1]});
     if(!hit)continue;
     const shape=interpolateCapsule(prev.shape,cur.shape,hit.t),source=shape.a;
     if(!validMedium(m.mode,world,hit.a,hit.b)||!world.clear(source,hit.b,Math.min(shape.r,.09)))continue;
     pending.push({hit,t,key,target,source});
    }
   }
   pending.sort((a,b)=>a.hit.t-b.hit.t||a.key.localeCompare(b.key));
   for(const {hit,t,key,target,source} of pending){
    if(m.hit.has(key))continue;
    const result=resolveDamage(target,{target:target.id,attack:m.id,strike:t.name,move:m.name,source,point:hit.b,damage:t.damage,stagger:t.stagger,team:c.team,owner:c.owner});
    if(result){m.hit.add(key);hits.push(result)}
   }
   this.previous=volumes;
   if(m.time>=m.duration-1e-9){
    this.events.push({type:'complete',name:m.name,attack:m.id});const queued=this.buffer;
    this.move=null;this.previous={};this.buffer=null;this.cooldown=.12;
    if(queued){this.cooldown=0;if(!this.start(queued,c))this.cooldown=.12}
   }
  }
  hits.push(...this.projectiles.step(dt,targets,world));this.lastHits=hits;return hits;
 }
 drain(){return this.events.splice(0)}
 status(){const m=this.move;return {move:m?.name??null,phase:m?m.time/m.duration:0,tracks:m?.tracks.map(t=>({name:t.name,clip:t.clip,phase:phase(m.time,t)}))??[],guard:this.defense(),queued:this.buffer,projectiles:this.projectiles.items.length,lastHits:this.lastHits}}
}
