// Server decides all outcomes. Clients send only semantic game intents.
export class Authority{
 constructor(apply,snapshot,{maxPeers=32,authorize=()=>true,historyLimit=128}={}){if(typeof apply!=='function'||typeof snapshot!=='function')throw Error('Missing authority handlers');this.apply=apply;this.snapshot=snapshot;this.peers=new Map();this.maxPeers=maxPeers;this.revision=0;this.busy=false;this.authorize=authorize;this.historyLimit=Math.max(1,Math.min(256,historyLimit|0));this.history=[];this.lastPublished=null}
 connect(peer){if(typeof peer!=='string'||this.peers.has(peer)||this.peers.size>=this.maxPeers)return false;this.peers.set(peer,{seq:0,times:[],last:null});return true}
 disconnect(peer){this.peers.delete(peer)}
 async receive(peer,message,now=Date.now()){
  const p=this.peers.get(peer);if(!p||!message||Object.keys(message).length!==3||!Number.isSafeInteger(message.seq)||!['interact','restore'].includes(message.action)||typeof message.target!=='string'||!/^[\w-]{1,80}$/.test(message.target))throw Error('Rejected intent');
  if(p.last?.seq===message.seq&&p.last.action===message.action&&p.last.target===message.target)return structuredClone(p.last.packet);
  if(this.busy||message.seq!==p.seq+1||!this.authorize(peer,message.action,message.target))throw Error('Rejected intent');
  p.times=p.times.filter(t=>now-t<1000);if(p.times.length>=8)throw Error('Rate limit');p.times.push(now);this.busy=true;
  try{const delta=await this.apply(peer,message.action,message.target);if(delta===undefined)throw Error('Missing authoritative result');const packet={version:1,revision:++this.revision,delta:structuredClone(delta)};p.seq=message.seq;p.last={...message,packet};this.history.push(packet);if(this.history.length>this.historyLimit)this.history.shift();return structuredClone(packet)}finally{this.busy=false}
 }
 publish(){
  if(this.busy)return null;const state=structuredClone(this.snapshot()),signature=JSON.stringify(state);if(signature===this.lastPublished)return null;
  this.lastPublished=signature;const packet={version:1,revision:++this.revision,delta:state};this.history.push(packet);if(this.history.length>this.historyLimit)this.history.shift();return structuredClone(packet)
 }
 since(revision){if(this.busy||!Number.isSafeInteger(revision)||revision<0||revision>this.revision)throw Error('Invalid revision');return this.history.length&&revision<this.history[0].revision-1?{snapshot:this.state()}:{packets:structuredClone(this.history.filter(p=>p.revision>revision))}}
 state(){if(this.busy)throw Error('Authority busy');return {version:1,revision:this.revision,state:structuredClone(this.snapshot())}}
}
export class Replica{
 constructor(apply,restore){this.apply=apply;this.restore=restore;this.revision=0}
 receive(packet){if(packet?.version!==1||!Number.isSafeInteger(packet.revision))throw Error('Invalid packet');if(packet.revision<=this.revision)return 'duplicate';if(packet.revision!==this.revision+1)return 'resync';this.apply(structuredClone(packet.delta));this.revision=packet.revision;return 'applied'}
 sync(packet){if(packet?.version!==1||!Number.isSafeInteger(packet.revision)||packet.revision<this.revision||packet.state===undefined)throw Error('Invalid snapshot');this.restore(structuredClone(packet.state));this.revision=packet.revision}
}

// Predicted presentation only; health/physics remain authoritative. Pending
// intents are bounded and replayed on top of the latest authoritative state.
export class IntentPrediction{
 constructor({render,predict,limit=16}){this.render=render;this.predict=predict;this.limit=limit;this.pending=new Map();this.base=null}
 sync(state){this.base=structuredClone(state);this.draw()}
 enqueue(intent){if(this.pending.size>=this.limit||this.pending.has(intent.seq))throw Error('Pending intent budget');this.pending.set(intent.seq,structuredClone(intent));this.draw()}
 acknowledge(seq,state){this.pending.delete(seq);this.sync(state)}
 reject(seq){this.pending.delete(seq);this.draw()}
 draw(){if(this.base===null)return;let preview=structuredClone(this.base);for(const intent of this.pending.values())preview=this.predict(preview,intent);this.render(preview)}
}

// Bind the transport to actual gameplay, not an independent demo health counter.
// Target table is server-owned; callers cannot supply damage values or geometry.
export function createSessionAuthority(session,targets,{authorize=()=>false,...options}={}){
 if(!(targets instanceof Map)||targets.size>512)throw Error('Invalid gameplay target table');
 const snapshot=()=>({rooms:[...session.rooms].map(([id,e])=>({id,health:Object.fromEntries(e.rt.health),door:session.gameplay.save(e)}))});
 const authority=new Authority(async(peer,action,target)=>{
  const t=targets.get(target);if(!t||!session.rooms.has(t.room)||session.streaming)throw Error('Target unavailable');
  let changed=false;if(action==='interact'&&t.kind==='door')changed=session.gameplay.toggleDoor(t.room);else if(action==='restore'&&t.kind==='piece')changed=await session.repair(t.room,t.piece);
  if(!changed)throw Error('Gameplay action rejected');return snapshot()
 },snapshot,{...options,authorize:(peer,action,id)=>targets.has(id)&&authorize(peer,action,targets.get(id))});
 let clock=0;authority.advance=dt=>{clock+=dt;if(clock<.1||session.streaming||authority.busy)return null;clock=0;return authority.publish()};
 session.authority=authority;return authority
}
