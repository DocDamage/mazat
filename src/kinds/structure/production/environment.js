import {material} from './materials.js';
const clamp=n=>Math.max(0,Math.min(1,n));
export class Environment {
 constructor({budget=32}={}){if(!Number.isInteger(budget)||budget<1||budget>128)throw Error('Invalid environment budget');this.budget=budget;this.rain=0;this.wind=[0,0];this.wet=new Map();this.cursor=0;this.clock=0}
 weather({rain=0,wind=[0,0]}={}){if(!Number.isFinite(rain)||!Array.isArray(wind)||wind.length!==2||!wind.every(Number.isFinite))throw Error('Invalid weather');this.rain=clamp(rain);this.wind=wind.map(x=>Math.max(-1,Math.min(1,x)))}
 splash(id,amount){if(typeof id!=='string'||!Number.isFinite(amount)||amount<0||(!this.wet.has(id)&&this.wet.size>=2000))return false;this.wet.set(id,clamp((this.wet.get(id)??0)+amount));return true}
 step(dt,runtime,{exposed=()=>true,materialFor=()=> 'concrete'}={}){
  if(!Number.isFinite(dt)||dt<0)throw Error('Invalid dt');this.clock=Math.min(1,this.clock+dt);if(this.clock<.25||runtime.inFlight)return 0;
  const elapsed=this.clock;this.clock=0;const ids=runtime.graph?.order??[];if(!ids.length)return 0;
  for(let i=0;i<Math.min(ids.length,this.budget);i++){
   const id=ids[this.cursor++%ids.length];if(runtime.health.get(id)<=0){this.wet.delete(id);continue}
   const p=material(materialFor(id));const wet=clamp((this.wet.get(id)??0)+(exposed(id)?this.rain*p.absorption*elapsed:0)-(.035+.04*Math.hypot(...this.wind))*elapsed);
   if(wet>.001){this.wet.set(id,wet);if(runtime.thermal?.states.has(id))runtime.coolHeat(id,wet*elapsed*.35)}
   else this.wet.delete(id);
  }
  this.cursor%=ids.length;return Math.min(ids.length,this.budget)
 }
 save(){return {rain:this.rain,wind:[...this.wind],wet:[...this.wet]}}
 restore(data){const next=new Environment({budget:this.budget});next.weather(data);if(!Array.isArray(data.wet)||data.wet.length>2000)throw Error('Invalid wetness');for(const [id,v] of data.wet){if(!Number.isFinite(v)||v<0||v>1||!next.splash(id,v))throw Error('Invalid wetness')}this.weather(next);this.wet=next.wet}
}
