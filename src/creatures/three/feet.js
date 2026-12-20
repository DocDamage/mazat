import * as T from 'three';
import {FootLock} from '../foot-lock.js';
import {solveLimb} from './ik.js';
export class CreatureFootIK {
 constructor(asset){this.asset=asset;this.locks=new Map(asset.legs.map(l=>[l.id,new FootLock()]));this.errors={}}
 step(state,world,dt){
   const grounded=state.mode==='ground'&&!state.skipFootLock;
   const gait=this.asset.manifest.gaits?.[state.animation];
   for(const leg of this.asset.legs){
     const lock=this.locks.get(leg.id);
     if(!grounded){lock.reset();continue}
     const a=leg.upper.getWorldPosition(new T.Vector3()),b=leg.lower.getWorldPosition(new T.Vector3()),c=leg.end.getWorldPosition(new T.Vector3());
     const pole=a.clone().add(new T.Vector3().fromArray(leg.pole).applyQuaternion(this.asset.root.quaternion));
     const stance=state.speed<.1||((state.phase+(gait?.phases[leg.id]??leg.phase))%1)<(gait?.duty??leg.duty);
     const sol=lock.step({stance,animated:c.toArray(),root:a.toArray(),pole:pole.toArray(),upper:a.distanceTo(b),lower:b.distanceTo(c),dt,ground:p=>({point:[p[0],world.groundHeight(p),p[2]],normal:[0,1,0]})});
     this.errors[leg.id]=solveLimb(leg.upper,leg.lower,leg.end,new T.Vector3().fromArray(sol.target),pole,sol.weight);
   }
 }
 reset(){for(const l of this.locks.values())l.reset()}
}
