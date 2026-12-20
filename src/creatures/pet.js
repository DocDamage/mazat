import {add,sub,mul,len,unit,finite,vec} from './core.js';
export class PetBrain {
 constructor({distance=2,stuckTime=1.5}={}){this.distance=finite(distance,.1,10);this.stuckTime=finite(stuckTime,.1,10);this.command='follow';this.last=null;this.stuck=0;this.state='idle';this.target=null}
 order(command,target=null){if(!['follow','stay','recall','attack','play','heel'].includes(command))throw Error('Unknown pet command');this.command=command;this.target=target;this.stuck=0}
 step(dt,{position,owner,forward=[0,0,1],health=1,threat=null,navigate}){
  finite(dt,0,.1);vec(position);vec(owner);finite(health,0,1);
  let destination=null; const d=len(sub(owner,position));
  if(health===0)this.state='down';
  else if(health<.2&&threat){this.state='retreat';destination=add(position,mul(unit(sub(position,threat.position)),4))}
  else if(this.command==='stay')this.state='stay';
  else if(this.command==='attack'&&this.target?.alive){destination=this.target.position;this.state=len(sub(destination,position))<1.5?'attack':'pursue'}
  else if(this.command==='play'){this.state='play'}
  else if(this.command==='recall'||d>this.distance+1||this.command==='heel'){
    destination=add(owner,mul(unit(forward),-this.distance));this.state=d>8?'catchUp':'follow';
    if(len(sub(destination,position))<.4){this.state='idle';destination=null}
  }else this.state='idle';
  if(this.state==='attack')destination=null;
  if(destination&&this.last&&len(sub(position,this.last))<.02*dt)this.stuck+=dt;else this.stuck=0;
  this.last=[...position];let waypoint=null;
  if(destination){waypoint=navigate(position,destination,this.stuck>=this.stuckTime);if(this.stuck>=this.stuckTime)this.state='repath';if(waypoint)vec(waypoint)}
  return {state:this.state,waypoint,attack:this.state==='attack'};
 }
}
