import {add,mul,clamp,damp,finite,len,unit} from './core.js';
import {axisAngle,identity,product,rotate,orientation} from './quaternion.js';
export const MANEUVERS={rollLeft:{axis:[0,0,1],angle:Math.PI*2,duration:1.3,minSpeed:8,minHeight:5},
 rollRight:{axis:[0,0,1],angle:-Math.PI*2,duration:1.3,minSpeed:8,minHeight:5},
 loop:{axis:[1,0,0],angle:-Math.PI*2,duration:3,minSpeed:15,minHeight:12}};
export function startManeuver(state,name,clearance){
 const spec=MANEUVERS[name];
 if(!spec||state.mode!=='flight'||state.maneuver||state.speed<spec.minSpeed||clearance<spec.minHeight)return false;
 state.maneuver={name,elapsed:0,base:[...state.rotation]};return true;
}
export function stepFlight(s,i,dt,cfg){
 finite(dt,0,.1);
 const throttle=clamp(finite(i.throttle??0),0,1);
 const yaw=clamp(finite(i.turn??0),-1,1),pitch=clamp(finite(i.pitch??0),-1,1);
 const bank=clamp(finite(i.bank??yaw),-1,1);
 s.speed=clamp(damp(s.speed,Math.max(cfg.hover?0:cfg.stallSpeed*.65,throttle*cfg.flightSpeed)-pitch*4,1.6,dt),0,cfg.flightSpeed);
 if(s.maneuver){
   const m=s.maneuver,spec=MANEUVERS[m.name];
   m.elapsed=Math.min(spec.duration,m.elapsed+dt);
   const t=m.elapsed/spec.duration,u=t*t*(3-2*t);
   s.rotation=product(m.base,axisAngle(spec.axis,spec.angle*u));
   if(t===1)s.maneuver=null;
 } else {
   s.bank=damp(s.bank,-bank*.95,3,dt);
   s.pitch=damp(s.pitch,pitch*.98,3,dt);
   s.heading+=(yaw*cfg.turnSpeed*.6-Math.sin(s.bank)*.65)*dt;
   s.rotation=orientation(s.heading,s.pitch,s.bank);
 }
 const direction=rotate(s.rotation,[0,0,1]);
 const stall=!cfg.hover&&s.speed<cfg.stallSpeed;
 let target=add(mul(direction,s.speed),[0,stall?-4:cfg.hover&&throttle<.1?pitch*3:0,0]);
 s.velocity=s.velocity.map((v,k)=>damp(v,target[k],4,dt));
 s.stall=stall;return s;
}
