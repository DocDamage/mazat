// Fictional normalized game heat/fuel values. No temperatures, real ignition
// measurements, physical heat transfer, or building-engineering predictions.
export const FIRE_MATERIALS=Object.freeze({
 wood:{fuel:1,ignite:.48,cool:.10,consume:.20,wear:.15,soft:.52,warp:.20,damage:.22},
 steel:{fuel:0,ignite:2,cool:.23,consume:0,wear:.075,soft:.72,warp:.65,damage:.035},
 concrete:{fuel:0,ignite:2,cool:.18,consume:0,wear:.10,soft:.38,warp:.12,damage:.066},
 stone:{fuel:0,ignite:2,cool:.21,consume:0,wear:.055,soft:.28,warp:.07,damage:.035},
 glass:{fuel:0,ignite:2,cool:.25,consume:0,wear:.12,soft:.48,warp:.035,damage:.12}
});
export const FIRE_LIMITS=[{interval:.20,newCells:24},{interval:.28,newCells:16},{interval:.4,newCells:8},{interval:.6,newCells:4}];
const clamp=(v,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v));
export const freshThermal=kind=>({heat:0,fuel:FIRE_MATERIALS[kind].fuel,wear:0,burning:false});
export const validThermal=(s,kind)=>s&&Object.keys(s).length===4&&['heat','fuel','wear'].every(k=>Number.isFinite(s[k])&&s[k]>=0&&s[k]<=1)&&s.fuel<=FIRE_MATERIALS[kind].fuel&&typeof s.burning==='boolean'&&(!s.burning||s.fuel>0&&FIRE_MATERIALS[kind].fuel>0);
export function thermalFactor(s,kind){const m=FIRE_MATERIALS[kind];return clamp(1-m.soft*s.heat-.37*s.wear,.16,1)}
export function thermalDamage(s,kind){const m=FIRE_MATERIALS[kind];return clamp((s.burning?m.damage:0)+m.damage*Math.max(0,s.heat-.58)*.7,0,.35)}
export function thermalDeform(old,s,kind,dt){
 const m=FIRE_MATERIALS[kind],d={...old,direction:[...old.direction]},ex=Math.max(0,s.heat-.35)*m.warp*dt;
 d.elastic=clamp(d.elastic+ex*.20,0,.45);d.plastic=clamp(d.plastic+ex*.32,0,.64);d.buckle=clamp(d.buckle+ex*.38,0,.60);d.tear=clamp(d.tear+ex*.14+s.wear*dt*.015,0,1);
 return d;
}
export class ThermalModel{
 constructor(nodes,kinds,{maxActive=128}={}){
  if(!Number.isInteger(maxActive)||maxActive<1||maxActive>128)throw Error('Invalid thermal budget');
  this.kinds=kinds;this.maxActive=maxActive;this.states=new Map();this.active=new Set();this.links=new Map([...nodes.keys()].map(id=>[id,new Set()]));
  // Authored topological links only; bounded degree, no world geometry searches.
  for(const [id,node] of nodes){
   const links=node.fireLinks??[];
   if(!Array.isArray(links)||links.length>12||new Set(links).size!==links.length)throw Error('Invalid fire links');
   for(const target of links){
    if(typeof target!=='string'||target===id||!this.links.has(target))throw Error('Invalid fire link target');
    if(!this.links.get(id).has(target)&&(this.links.get(id).size>=12||this.links.get(target).size>=12))throw Error('Fire link degree exceeded');
    this.links.get(id).add(target);this.links.get(target).add(id);
   }
  }
  for(const [id,node] of nodes)for(const e of node.supports)if(this.links.has(e.id)&&this.links.get(id).size<12&&this.links.get(e.id).size<12){this.links.get(id).add(e.id);this.links.get(e.id).add(id)}
  this.metrics={steps:0,peakActive:0,dropped:0,transfers:0};
 }
 excite(id,value,health){
  if(!this.kinds.has(id)||health.get(id)<=0||!Number.isFinite(value)||value<=0||value>1)return false;
  if(!this.active.has(id)&&this.active.size>=this.maxActive){this.metrics.dropped++;return false}
  const s={...(this.states.get(id)??freshThermal(this.kinds.get(id)))};s.heat=Math.max(s.heat,value);this.states.set(id,s);this.active.add(id);this.metrics.peakActive=Math.max(this.metrics.peakActive,this.active.size);return true;
 }
 cool(id,value){
  if(!this.states.has(id)||!Number.isFinite(value)||value<=0||value>1)return false;
  const s={...this.states.get(id)};s.heat=clamp(s.heat-value);if(s.heat<.35)s.burning=false;this.states.set(id,s);return true;
 }
 reset(id){this.states.delete(id);this.active.delete(id)}
 step(dt,health,quality=0){
  dt=clamp(dt,0,.6);const lim=FIRE_LIMITS[clamp(quality|0,0,3)],incoming=new Map();
  for(const id of this.active){
   if(health.get(id)<=0)continue;
   const s=this.states.get(id),m=FIRE_MATERIALS[this.kinds.get(id)];
   if(s.heat<.06)continue;
   const output=(s.burning || (s.fuel>0 && s.heat>=m.ignite) ? .62 : s.heat*.12)*dt;
   for(const target of this.links.get(id))if(health.get(target)>0){incoming.set(target,Math.min(1,(incoming.get(target)??0)+output));this.metrics.transfers++}
  }
  let admitted=0;
  for(const [id,v] of incoming)if(v>.005&&!this.active.has(id)){
   if(admitted>=lim.newCells||this.active.size>=this.maxActive){this.metrics.dropped++;continue}
   this.active.add(id);admitted++;
  }
  for(const id of this.active){
   if(health.get(id)<=0){this.reset(id);continue}
   const kind=this.kinds.get(id),m=FIRE_MATERIALS[kind],s={...(this.states.get(id)??freshThermal(kind))};
   s.heat=clamp(s.heat+(incoming.get(id)??0)-m.cool*dt);
   s.burning=s.fuel>0&&(s.burning?s.heat>.32:s.heat>=m.ignite);
   if(s.burning){s.fuel=clamp(s.fuel-m.consume*dt);s.heat=clamp(s.heat+.54*dt);if(s.fuel===0)s.burning=false}
   s.wear=clamp(s.wear+m.wear*Math.max(0,s.heat-.28)*dt);
   this.states.set(id,s);
   if(s.heat<.006&&!s.burning){s.heat=0;this.active.delete(id);if(s.wear===0&&s.fuel===m.fuel)this.states.delete(id)}
  }
  this.metrics.steps++;this.metrics.peakActive=Math.max(this.metrics.peakActive,this.active.size);
 }
 snapshot(){return new Map([...this.states].map(([id,s])=>[id,{...s}]))}
 save(){return [...this.states].map(([id,s])=>[id,{...s}])}
 restore(data,health){
  if(!Array.isArray(data)||data.length>this.kinds.size)throw Error('Invalid thermal save');
  const next=new Map(),active=new Set();
  for(const row of data){if(!Array.isArray(row)||row.length!==2)throw Error('Invalid heat row');const [id,s]=row;if(!this.kinds.has(id)||next.has(id)||!validThermal(s,this.kinds.get(id))||!Number.isFinite(health.get(id))||health.get(id)<=0)throw Error('Invalid heat state');next.set(id,{...s});if(s.heat>0||s.burning)active.add(id)}
  if(active.size>this.maxActive)throw Error('Thermal active budget exceeded');
  this.states=next;this.active=active;
 }
}
