import {AUDIO_RATE,MATERIAL_AUDIO,synthImpact} from './impact-audio-bank.js';
// Explicit preparation outside gameplay. Native hosts can replace with recorded Foley.
export class DestructionAudio{
 constructor(context,{destination=context.destination,maxVoices=12}={}){
  if(!Number.isInteger(maxVoices)||maxVoices<1||maxVoices>12)throw Error('Invalid audio voice count');
  this.context=context;this.bank=new Map();this.voices=[];this.serial=0;
  this.master=context.createGain();this.master.gain.value=.65;this.master.connect(destination);
  for(let i=0;i<maxVoices;i++){
   const gain=context.createGain(),panner=context.createPanner();
   panner.panningModel='equalpower';panner.distanceModel='inverse';panner.refDistance=4;panner.maxDistance=65;panner.rolloffFactor=1.5;
   gain.connect(panner);panner.connect(this.master);this.voices.push({gain,panner,source:null});
  }
 }
 prepare(){
  if(this.bank.size)return;
  for(const material of Object.keys(MATERIAL_AUDIO)){
   const variants=[];
   for(let v=0;v<3;v++){const pcm=synthImpact(material,v),buffer=this.context.createBuffer(1,pcm.length,AUDIO_RATE);buffer.copyToChannel(pcm,0);variants.push(buffer)}
   this.bank.set(material,variants);
  }
 }
 get active(){return this.voices.filter(v=>v.source).length}
 play(event,limit){
  if(this.context.state!=='running'||!this.bank.size||this.active>=limit)return false;
  const voice=this.voices.slice(0,limit).find(v=>!v.source);if(!voice)return false;
  const c=this.context,source=c.createBufferSource(),bank=this.bank.get(event.kind)??this.bank.get('stone'),i=++this.serial;
  source.buffer=bank[i%bank.length];source.playbackRate.value=Math.max(.78,Math.min(1.22,1.13-event.damage*.23+Math.sin(i*2.1)*.055));
  voice.gain.gain.setValueAtTime(Math.min(.67,.17+event.damage*.5)/Math.sqrt(1+this.active),c.currentTime);
  const [x,y,z]=event.point;voice.panner.positionX.setValueAtTime(x,c.currentTime);voice.panner.positionY.setValueAtTime(y,c.currentTime);voice.panner.positionZ.setValueAtTime(z,c.currentTime);
  voice.source=source;source.connect(voice.gain);source.onended=()=>{source.disconnect();if(voice.source===source)voice.source=null};source.start();return true;
 }
 dispose(){for(const v of this.voices){if(v.source){v.source.onended=null;try{v.source.stop()}catch{}v.source.disconnect();v.source=null}v.gain.disconnect();v.panner.disconnect()}this.master.disconnect();this.bank.clear()}
}
