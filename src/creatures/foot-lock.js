import {twoLink,len,sub,add,mul,finite,vec,clamp} from './core.js';
export class FootLock {
 constructor(){this.target=null;this.fadeTarget=null;this.weight=0}
 step({stance,animated,root,pole,upper,lower,ground,dt,enabled=true,maxError=.18}){
  [animated,root,pole].forEach(vec);finite(dt,0,.1);
  if(enabled&&stance&&!this.target){const contact=ground(animated);if(contact&&contact.normal[1]>.55)this.target=vec(contact.point)}
  if(!stance||!enabled){if(this.target)this.fadeTarget=this.target;this.target=null;}
  if(this.target&&len(sub(this.target,root))>upper+lower+maxError)this.target=null;
  this.weight=clamp(this.weight+dt*(this.target?12:-12),0,1);
  if(this.weight===0)this.fadeTarget=null;const active=this.target??this.fadeTarget;const target=active?add(animated,mul(sub(active,animated),this.weight)):animated;
  return {...twoLink(root,target,pole,upper,lower),target,weight:this.weight};
 }
 reset(){this.target=null;this.fadeTarget=null;this.weight=0}
}
