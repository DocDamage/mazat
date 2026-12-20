import {V,clamp,capsuleNear} from './math.js';
import {environmentContacts,pairContact,projectContact,contactSpeed,finishContact} from './contacts.js';
import {effective} from './body.js';
const resetBox=g=>{g.minX=g.minY=g.minZ=Infinity;g.maxX=g.maxY=g.maxZ=-Infinity};
function expand(g,b){const r=b.half+b.radius,p=b.p;g.minX=Math.min(g.minX,p.x-r);g.minY=Math.min(g.minY,p.y-r);g.minZ=Math.min(g.minZ,p.z-r);g.maxX=Math.max(g.maxX,p.x+r);g.maxY=Math.max(g.maxY,p.y+r);g.maxZ=Math.max(g.maxZ,p.z+r)}
function outside(g,b){const r=b.half+b.radius,p=b.p;return p.x+r<g.minX||p.x-r>g.maxX||p.y+r<g.minY||p.y-r>g.maxY||p.z+r<g.minZ||p.z-r>g.maxZ}
export const bodyEnergy=b=>b.kinematic?0:.5*b.mass*b.v.lengthSq()+.5/b.invInertia*b.w.lengthSq();
export const pairKey=(a,b)=>a.id<b.id?a.id+'|'+b.id:b.id+'|'+a.id;
export class RagdollSolver{
 constructor({iterations=10,substeps=2,maxBodies=512}={}){
  this.iterations=clamp(Math.round(iterations),4,24);this.substeps=clamp(Math.round(substeps),1,8);this.maxBodies=maxBodies;this.time=0;
 }
 step(dt,world,actors,{deferEnergy=false}={}){
  if(deferEnergy&&this.substeps!==1)throw Error("Deferred energy requires one substep");
  if(!Number.isFinite(dt)||dt<=0||dt>.1)throw Error('Invalid ragdoll timestep');
  const bodies=actors.flatMap(a=>a.bodies),joints=actors.filter(a=>a.active).flatMap(a=>a.joints),ignore=new Set(actors.flatMap(a=>[...a.ignore]));
  if(bodies.length>this.maxBodies)throw Error('Ragdoll body budget exceeded; use inspected LOD rigs');
  const impacts=[],ordered=[],h=dt/this.substeps;
  // Lossless local LOD: actor-level broad boxes, rebuilt after joints/world
  // projections and expanded after EACH peer projection. Preserve pair order.
  let offset=0;const groups=actors.map(a=>{const start=offset;offset+=a.bodies.length;return {start,end:offset,kinematic:a.bodies.every(b=>b.kinematic)}}),owner=new Int32Array(bodies.length);
  for(let i=0;i<groups.length;i++)owner.fill(i,groups[i].start,groups[i].end);
  if(new Set(bodies.map(b=>b.id)).size!==bodies.length)throw Error('Duplicate ragdoll body ID');
  for(let s=0;s<this.substeps;s++){
   this.time+=h;const contacts=new Map(),wet=new Map();
   for(const b of bodies){
    if(b.kinematic)continue;
    const surface=world.waterHeight?.(b.p.toArray());
    const was=surface!=null&&b.p.y-b.radius>surface;
    const vy=Math.max(0,-b.v.y);b.begin(h,world);
    if(was&&surface!=null&&b.p.y-b.radius<=surface&&vy>3)wet.set(b.id,{actor:b.actor,region:b.region,body:b.id,speed:vy,impulse:b.mass*vy*.32,material:'water',time:this.time});
   }
   const energyBefore=deferEnergy?bodies.map(b=>bodyEnergy(b)):null;
   const energyBudget=bodies.reduce((sum,b)=>sum+bodyEnergy(b),0),dynamicMass=bodies.reduce((sum,b)=>sum+(b.kinematic?0:b.mass),0);
   const remember=(c,order)=>{
    const speed=contactSpeed(c),w=effective(c.a,c.pa,c.n)+effective(c.b,c.pb,c.n);
    const prior=contacts.get(c.key);if(!prior||prior.speed<speed)contacts.set(c.key,{c,speed,impulse:w>1e-9?speed/w:0,order:prior?.order??order});
    projectContact(c);
   };
   for(let i=0;i<this.iterations;i++){
    for(const j of joints){j.solveAnchor();j.solveLimit()}
    for(let x=0;x<bodies.length;x++){const a=bodies[x];if(!a.kinematic){let k=0;for(const c of environmentContacts(a,world,i===0))remember(c,deferEnergy?[i,0,a.workerOrder,k++]:null)}}
    for(const g of groups){resetBox(g);for(let x=g.start;x<g.end;x++)expand(g,bodies[x])}
    for(let x=0;x<bodies.length;x++){
     const a=bodies[x],gx=owner[x];
     for(let gy=gx;gy<groups.length;gy++){
      const g=groups[gy];if(a.kinematic&&g.kinematic||outside(g,a))continue;
      for(let y=Math.max(x+1,g.start);y<g.end;y++){
       const b=bodies[y];if(a.kinematic&&b.kinematic)continue;
       const reach=a.radius+a.half+b.radius+b.half;
       if(a.p.distanceToSquared(b.p)>reach*reach||ignore.has(pairKey(a,b)))continue;
       const c=pairContact(a,b);if(c){remember(c,deferEnergy?[i,1,a.workerOrder,b.workerOrder]:null);expand(groups[gx],a);expand(g,b)}
      }
     }
    }
   }
   for(const b of bodies)b.end(h);
   for(const {c,speed,impulse,order} of contacts.values()){
    const start=impacts.length;
    finishContact(c,speed);
    if(speed>2.5){
     if(!c.a.kinematic)impacts.push({actor:c.a.actor,region:c.a.region,body:c.a.id,speed,impulse,material:c.material,time:this.time});
     if(c.b&&!c.b.kinematic)impacts.push({actor:c.b.actor,region:c.b.region,body:c.b.id,speed,impulse,material:c.material,time:this.time});
     for(const [body,dir] of [[c.a,1],[c.b,-1]])if(body?.kinematic){
       const transferred=Math.min(speed,impulse/Math.max(body.mass,1));
       if(transferred>3)impacts.push({actor:body.actor,region:body.region,body:body.id,speed:transferred,impulse,material:'actor',time:this.time,kinematic:true,push:c.n.clone().multiplyScalar(dir*transferred).toArray()});
     }
    }
    if(deferEnergy)for(let k=start;k<impacts.length;k++)ordered.push({order:[...order,k-start],event:impacts[k]});
   }
   if(deferEnergy)for(const [id,event] of wet)ordered.push({order:[this.iterations,2,bodies.find(b=>b.id===id).workerOrder,0,0],event});
   impacts.push(...wet.values());
   // Post-contact damping at joints reduces high-frequency velocity jitter.
   for(const j of joints){
    const {a,b}=j;if(a.kinematic||b.kinematic)continue;
    const rel=b.v.clone().sub(a.v).multiplyScalar(.08),total=a.invMass+b.invMass;
    a.v.addScaledVector(rel,a.invMass/total);b.v.addScaledVector(rel,-b.invMass/total);
   }
   // Bound numerical energy created by positional/angle projections.
   // Moving kinematic obstacles may transfer energy: allow a small contact
   // work budget in addition to gravity-predicted kinetic energy.
   const terms=[...contacts.values()].map(({c,impulse,order})=>({order,value:c.a.kinematic?Math.abs(c.a.v.dot(c.n))*impulse:c.b?.kinematic?Math.abs(c.b.v.dot(c.n))*impulse:0}));
   const work=terms.reduce((sum,x)=>sum+x.value,0);
   const after=bodies.reduce((sum,b)=>sum+bodyEnergy(b),0),ceiling=energyBudget*1.08+dynamicMass*.025+work;
   if(deferEnergy)return {ordered,energyBefore,energyAfter:bodies.map(b=>bodyEnergy(b)),work:terms};
   const factor=after>ceiling&&after>1e-8?Math.sqrt(ceiling/after):1;
   for(const b of bodies)if(!b.kinematic){b.v.multiplyScalar(factor).clampLength(0,55);b.w.multiplyScalar(factor).clampLength(0,24)}
  }
  return impacts;
 }
}
