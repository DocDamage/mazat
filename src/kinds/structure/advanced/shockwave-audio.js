// Original stylized low-frequency game Foley, not a recorded explosion.
export const WAVE_AUDIO_RATE=24000;
export function synthShockwave(variant=0){
 if(!Number.isInteger(variant)||variant<0||variant>2)throw Error('Invalid wave Foley variant');
 const rate=WAVE_AUDIO_RATE,duration=1.6+variant*.13,out=new Float32Array(Math.floor(rate*duration));
 let seed=98231+variant*8371,slow=0,mid=0,phase=0,peak=0;
 for(let i=0;i<out.length;i++){
  seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
  const n=(seed>>>0)/2147483648-1,t=i/rate;
  slow+=.018*(n-slow);mid+=.18*(n-mid);phase+=Math.PI*2*(36+78*Math.exp(-t*15))/rate;
  const body=Math.sin(phase)*Math.exp(-t*6)*.75+slow*Math.exp(-t*2.8)*2.0;
  const snap=(n-mid)*Math.exp(-t*60)*.45,tail=(mid-slow)*Math.exp(-t*4.2)*.55;
  const y=(body+snap+tail)*Math.min(1,t/.003)*Math.min(1,(duration-t)/.055);
  out[i]=y;peak=Math.max(peak,Math.abs(y));
 }
 for(let i=0;i<out.length;i++)out[i]*=.8/Math.max(.001,peak);
 return out;
}
export function prepareShockwaveAudio(audio){
 if(!audio?.context||!audio.bank)throw Error('Existing DestructionAudio required');
 const variants=[];
 for(let i=0;i<3;i++){const pcm=synthShockwave(i),buffer=audio.context.createBuffer(1,pcm.length,WAVE_AUDIO_RATE);buffer.copyToChannel(pcm,0);variants.push(buffer)}
 audio.bank.set('shockwave',variants);
}
