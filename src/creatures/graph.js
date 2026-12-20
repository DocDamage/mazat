import {finite,clamp} from './core.js';
// Weights maintain continuity across interrupted crossfades and sum to one.
export class BlendGraph {
 constructor(initial='idle',duration=.22){this.current=initial;this.weights={[initial]:1};this.from={...this.weights};this.time=duration;this.duration=finite(duration,.001,5)}
 choose(name,duration=this.duration){if(name===this.current)return;this.current=name;this.from={...this.weights};this.time=0;this.duration=finite(duration,.001,5)}
 step(dt){finite(dt,0,.25);this.time+=dt;const t=clamp(this.time/this.duration,0,1),u=t*t*(3-2*t),weights={};
 for(const [k,w] of Object.entries(this.from))if(w*(1-u)>1e-8)weights[k]=w*(1-u);
 weights[this.current]=(weights[this.current]??0)+u;const sum=Object.values(weights).reduce((a,b)=>a+b,0);
 this.weights=Object.fromEntries(Object.entries(weights).map(([k,w])=>[k,w/sum]));return this.weights}
}
// Events crossing a time-window including loop wrap, multiple wraps and exact endpoint.
export function eventsBetween(markers,from,to,duration,loop){
 finite(from,0);finite(to,from);finite(duration,.001);const result=[];
 for(const m of markers){finite(m.time,0,duration);if(loop&&m.time===duration)throw Error('Use zero for loop boundary');
  const start=loop?Math.max(0,Math.floor((from-m.time)/duration)+1):0;
  const end=loop?Math.floor((to-m.time)/duration):0;
  if(end-start>1000)throw Error('Too many event crossings');
  for(let i=start;i<=end;i++){const at=m.time+i*duration;if(at>from&&at<=to)result.push({...m,at})}
 }
 return result.sort((a,b)=>a.at-b.at);
}
