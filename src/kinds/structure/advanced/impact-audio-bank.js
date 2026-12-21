// Original procedural Foley: filtered noise, modal resonances and delayed grit.
// All render parameters are artistic, not measured acoustic responses.
export const MATERIAL_AUDIO={
 stone:{duration:.82,body:[71,126,211],ring:.12,grit:.8,decay:8},
 concrete:{duration:1.02,body:[48,93,163],ring:.10,grit:1,decay:6},
 wood:{duration:.64,body:[119,242,473],ring:.22,grit:.65,decay:10},
 glass:{duration:.91,body:[650,1337,2691,4380],ring:.65,grit:.75,decay:11},
 steel:{duration:1.26,body:[191,437,971,1823,3217],ring:.85,grit:.30,decay:3.8}
};
export const AUDIO_RATE=24000;
export function synthImpact(material,variant=0,rate=AUDIO_RATE){
 const p=MATERIAL_AUDIO[material];if(!p||!Number.isInteger(variant)||variant<0||variant>2)throw Error('Invalid impact sound');
 let state=(material.split('').reduce((n,c)=>Math.imul(n,31)+c.charCodeAt(0),17)+variant*7919)>>>0;
 const rng=()=>{state^=state<<13;state^=state>>>17;state^=state<<5;return (state>>>0)/4294967296};
 const len=Math.floor(p.duration*rate),out=new Float32Array(len);
 const pitch=.93+rng()*.14,phases=p.body.map(()=>rng()*6.283),taps=Array.from({length:12},(_,i)=>({t:.025+i*p.duration*.053+rng()*.025,g:(.12+rng()*.24)*Math.exp(-i*.19)}));
 let slow=0,mid=0,peak=0;
 for(let i=0;i<len;i++){
  const t=i/rate,n=rng()*2-1;slow+=.045*(n-slow);mid+=.32*(n-mid);
  const attack=Math.min(1,t/.002),tail=Math.min(1,(p.duration-t)/.025);
  let y=(slow*2.6+(mid-slow)*.7)*Math.exp(-t*p.decay*2.2);
  y+=(n-mid)*p.grit*.5*Math.exp(-t*48);
  for(let j=0;j<p.body.length;j++)y+=Math.sin(6.283*p.body[j]*pitch*t+phases[j])*p.ring/(1+j*.65)*Math.exp(-t*(p.decay+j*1.3));
  for(const tap of taps){const dt=t-tap.t;if(dt>=0&&dt<.095)y+=(mid*.85+(n-mid)*.36)*tap.g*p.grit*Math.exp(-dt*52)}
  out[i]=y*attack*tail;peak=Math.max(peak,Math.abs(out[i]));
 }
 for(let i=0;i<len;i++)out[i]*=.78/Math.max(peak,.001);
 return out;
}
