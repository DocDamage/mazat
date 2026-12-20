import {finite,vec} from './core.js';
import {quat} from './quaternion.js';
export const CLIPS={
  ground:['idle','walk','trot','gallop','jump','land'],
  flight:['takeoff','flap','glide','bankLeft','bankRight','dive','recover','land','rollLeft','rollRight','loop'],
  swim:['enterWater','surfaceIdle','surfaceSwim','submergedIdle','submergedSwim','swimDive','swimAscend','exitWater'],
  attack:['bite','claw','tailSwipe','diveStrike','swimBite'],
  pet:['idle','walk','trot','alert','sit','lie','play']
};
const id=(s)=>typeof s==='string' && /^[a-zA-Z][a-zA-Z0-9_.-]{0,79}$/.test(s);
const req=(ok,msg)=>{if(!ok)throw Error(msg)};
export function validateManifest(raw){
  const m=structuredClone(raw);
  req(m?.version===1,'Unsupported creature manifest version');
  req(id(m.id),'Invalid creature id');
  req(typeof m.name==='string'&&m.name.trim()&&m.name.length<=100,'Invalid name');
  req(m.capabilities&&['ground','flight','swim','mount'].every(k=>typeof m.capabilities[k]==='boolean'),'Invalid capabilities');
  req(m.capabilities.ground||m.capabilities.flight||m.capabilities.swim,'No movement mode');
  req(m.config&&typeof m.config==='object','Missing config');
  for(const [k,lo,hi] of [
    ['walkSpeed',.1,20],['runSpeed',.1,60],['flightSpeed',1,120],['swimSpeed',.1,40],
    ['acceleration',.1,80],['turnSpeed',.1,10],['radius',.05,10],['maxRiderMass',1,1000],
    ['stallSpeed',.1,60],['takeoffSpeed',.1,60]
  ]) finite(m.config[k],lo,hi);
  req(m.config.runSpeed>=m.config.walkSpeed,'Run slower than walk');
  req(m.config.flightSpeed>m.config.stallSpeed && m.config.flightSpeed>=m.config.takeoffSpeed,'Invalid flight speeds');
  req(typeof m.config.hover==='boolean','Invalid hover flag');
  req(m.sockets&&typeof m.sockets==='object','Missing sockets');
  for(const [key,s] of Object.entries(m.sockets)){
    req(id(key)&&id(s.node),'Invalid socket node');
    vec(s.offset); const n=Math.hypot(...s.rotation);req(Math.abs(n-1)<1e-4,'Non-unit socket rotation');quat(s.rotation);
  }
  if(m.capabilities.mount)for(const k of ['seat','gripL','gripR','footL','footR','entryL','entryR','exitL','exitR','catchL','catchR']) req(m.sockets[k], 'Missing socket '+k);
  if(m.legs!==undefined){
    req(Array.isArray(m.legs)&&m.legs.length<=8,'Invalid leg definitions');
    const all=new Set();
    for(const leg of m.legs){
      req(id(leg.id)&&!all.has(leg.id),'Invalid or duplicate leg id');all.add(leg.id);
      for(const key of ['upper','lower','end'])req(id(leg[key]),'Invalid leg bone');
      vec(leg.pole);finite(leg.phase,0,1);finite(leg.duty,.1,.95);
    }
  }
  if(m.gaits!==undefined){
    req(m.gaits&&typeof m.gaits==='object','Invalid gait metadata');
    for(const [name,g] of Object.entries(m.gaits)){
      req(id(name)&&m.clips?.[name],'Missing gait clip '+name);
      finite(g.duty,.1,.95);finite(g.cycleDistance,.05,30);
      for(const leg of m.legs??[])finite(g.phases[leg.id],0,1);
    }
  }
  req(m.clips&&typeof m.clips==='object' ,'Missing clips');
  const required=['idle',...['ground','flight','swim'].filter(k=>m.capabilities[k]).flatMap(k=>CLIPS[k])];
  for(const k of new Set(required))req(m.clips[k],'Missing required clip '+k);
  for(const [k,c] of Object.entries(m.clips)){
    req(id(k)&&typeof c.name==='string'&&c.name.length>0&&c.name.length<=200,'Invalid clip');
    req(typeof c.loop==='boolean','Invalid loop flag');
    if(c.speed!==undefined)finite(c.speed,.05,5);
  }
  req(m.license&&['author','license','source'].every(k=>typeof m.license[k]==='string'&&m.license[k].trim()),'Missing provenance');
  return m;
}
export function resolveAsset(manifest,gltf){
  const nodes=new Map();
  gltf.scene.traverse(n=>{if(n.name){const list=nodes.get(n.name)??[];list.push(n);nodes.set(n.name,list)}});
  const sockets={};
  for(const [id,s] of Object.entries(manifest.sockets)){
    const matches=nodes.get(s.node);
    req(matches?.length===1,'Missing or ambiguous node '+s.node);
    sockets[id]={node:matches[0],offset:s.offset,rotation:s.rotation};
  }
  const clips={};
  for(const [k,c] of Object.entries(manifest.clips)){
    const matches=gltf.animations.filter(v=>v.name===c.name);
    req(matches.length===1&&Number.isFinite(matches[0].duration)&&matches[0].duration>0,'Missing or invalid animation '+c.name);
    clips[k]={...c,clip:matches[0]};
  }
  const legs=(manifest.legs??[]).map(leg=>{
    const resolved={...leg};
    for(const k of ['upper','lower','end']){
      const n=nodes.get(leg[k]);req(n?.length===1&&n[0].isBone,'Missing or ambiguous leg bone '+leg[k]);resolved[k]=n[0];
    }
    req(resolved.lower.parent===resolved.upper&&resolved.end.parent===resolved.lower,'Expected direct two-link chain '+leg.id);
    return resolved;
  });
  return {sockets,clips,legs};
}
