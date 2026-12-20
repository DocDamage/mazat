import {finite,vec,add,sub,mul,clamp,len} from './core.js';
import {sweptCatch} from './paired.js';
// Times are seconds, tuned per authored clip in production.
export const MOVES={
 bite:{socket:'mouth',windup:.25,active:.18,recovery:.4,damage:20,radius:.3,modes:['ground','flight']},
 claw:{socket:'clawR',windup:.3,active:.22,recovery:.45,damage:25,radius:.3,modes:['ground','flight']},
 tailSwipe:{socket:'tailTip',windup:.4,active:.3,recovery:.55,damage:30,radius:.45,modes:['ground']},
 diveStrike:{socket:'clawR',windup:.3,active:.24,recovery:.5,damage:40,radius:.5,modes:['flight']},
 swimBite:{socket:'mouth',windup:.2,active:.24,recovery:.35,damage:20,radius:.3,modes:['swim']}
};
export class CombatMotion{
 constructor(){this.move=null;this.time=0;this.cooldown=0;this.hit=new Set();this.serial=0}
 start(name,mode,clips,sockets,stamina=1){
   const spec=MOVES[name];if(!spec||!spec.modes.includes(mode)||this.move||this.cooldown>0||stamina<.12||!clips[name]||!sockets[spec.socket])return false;
   this.move={name,...spec};this.time=0;this.hit.clear();this.serial++;return true;
 }
 cancel(){this.move=null;this.time=0;this.cooldown=.25}
 step(dt,previous,current,targets,mode){
   finite(dt,.00001,.1);this.cooldown=Math.max(0,this.cooldown-dt);
   const m=this.move;if(!m)return [];
   if(!m.modes.includes(mode)||!previous?.[m.socket]||!current?.[m.socket]){this.cancel();return []}
   const old=this.time;this.time+=dt;
   const from=Math.max(old,m.windup),to=Math.min(this.time,m.windup+m.active);const hits=[];
   if(to>from){
    const a=(from-old)/dt,b=(to-old)/dt,lerp=(p,q,u)=>add(p,mul(sub(q,p),u));
    const tip0=previous[m.socket].position,tip1=current[m.socket].position;
    for(const target of targets){
      if(!target.id||target.friendly||target.health<=0||this.hit.has(target.id))continue;
      const p=vec(target.previous??target.position),q=vec(target.position),r=finite(target.radius,0,20);
      if(sweptCatch(lerp(tip0,tip1,a),lerp(tip0,tip1,b),lerp(p,q,a),lerp(p,q,b),m.radius+r,Number.MAX_VALUE,to-from)){
        this.hit.add(target.id);hits.push({target:target.id,damage:m.damage,attack:this.serial});
      }
    }
   }
   if(this.time>=m.windup+m.active+m.recovery)this.cancel();
   return hits;
 }
}
