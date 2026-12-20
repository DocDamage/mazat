import * as T from 'three';
import {BlendGraph} from '../graph.js';
export class CreatureAnimator{
 constructor(asset){
  this.asset=asset;this.mixer=new T.AnimationMixer(asset.gltf.scene);
  this.graph=new BlendGraph('idle');this.actions={};this.active=new Set();
  for(const [k,c] of Object.entries(asset.clips)){
    const a=this.mixer.clipAction(c.clip);a.setLoop(c.loop?T.LoopRepeat:T.LoopOnce,c.loop?Infinity:1);a.clampWhenFinished=!c.loop;
    a.setEffectiveTimeScale(c.speed??1);this.actions[k]=a;
  }
 }
 step(name,dt,phase,speed,lockedPhase=null){
  if(!this.actions[name])throw Error('Unavailable animation '+name);
  this.graph.choose(name);const weights=this.graph.step(dt);
  for(const [k,a] of Object.entries(this.actions)){
    const w=weights[k]??0;
    if(w>0){
      if(!this.active.has(k)){
        a.reset();a.enabled=true;
        if(['walk','trot','gallop'].includes(k))a.time=phase*a.getClip().duration;
        a.play();this.active.add(k);
      }
      a.paused=k===name&&lockedPhase!==null;
      if(a.paused)a.time=Math.max(0,Math.min(1,lockedPhase))*a.getClip().duration;
      a.setEffectiveWeight(w);
    }else if(this.active.delete(k))a.stop();
  }
  const gait=this.asset.manifest.gaits?.[name],action=this.actions[name];
  if(gait&&Number.isFinite(speed))action.setEffectiveTimeScale(Math.max(.15,Math.min(3,speed/gait.cycleDistance*action.getClip().duration)));
  this.mixer.update(dt);
  return lockedPhase!==null?lockedPhase:action.getClip().duration>0?Math.max(0,Math.min(1,action.time/action.getClip().duration)):0;
 }
 dispose(){this.mixer.stopAllAction();this.mixer.uncacheRoot(this.asset.gltf.scene);this.active.clear()}
}
export class SocketSampler{
 constructor(sockets){this.sockets=sockets;this.previous=new Map()}
 sample(dt){
  const out={};
  for(const [id,s] of Object.entries(this.sockets)){
    s.node.updateWorldMatrix(true,false);
    const p=s.node.localToWorld(new T.Vector3().fromArray(s.offset));
    const q=s.node.getWorldQuaternion(new T.Quaternion()).multiply(new T.Quaternion().fromArray(s.rotation)).normalize();
    const prev=this.previous.get(id);
    out[id]={position:p.toArray(),rotation:q.toArray(),velocity:prev&&dt>0?p.clone().sub(prev).divideScalar(dt).toArray():[0,0,0]};
    this.previous.set(id,p);
  }return out;
 }
 reset(){this.previous.clear()}
}
