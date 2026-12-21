import {STEP,roles,flags,limits,makeZone,ratio,fault,energize,distribute,flood} from './utility-flow.js';
const vector=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(x=>Number.isFinite(x)&&Math.abs(x)<=1024);
const valid=s=>typeof s==='string'&&/^[a-zA-Z0-9_]{1,64}$/.test(s);
const switches=new Map([['main','mainOff'],['water','waterOff'],['backup','backup'],
 ['breaker','isolated'],['valve','valveClosed'],['overload','overload'],['tap','tapOpen'],
 ['drain','draining'],['sprinkler','manualSpray']]);
const shared=new Set(['main','water','backup']);
const validate=ok=>{if(!ok)throw Error('Invalid utility topology or state')};
const counters=()=>({trips:0,arcs:0,bursts:0,maxDepth:0,ignitions:0,sprays:0,waterDamage:0,delivered:0,removed:0});
const original=[{id:'room_0',grid:'room',floor:0,center:[0,0,0],size:[6,6],
 roles:{deck:['floor'],lamp:['ceiling'],wire:['ceiling'],pipe:['back_sill'],fuel:['cabinet','table'],tap:['back_sill']}}];
const free=r=>!r.entry.rt.inFlight&&!r.entry.task;
const live=r=>ratio(r)>0;
// Bind only known piece IDs, never names supplied by the player during a save restore.
export function validateZone(row,known){
 validate(row&&valid(row.id)&&valid(row.grid)&&Number.isInteger(row.floor)&&row.floor>=0&&row.floor<20&&
  vector(row.center,3)&&vector(row.size,2)&&row.size.every(x=>x>.005)&&row.roles&&typeof row.roles==='object'&&!Array.isArray(row.roles));
 for(const [role,ids] of Object.entries(row.roles)){
  validate(roles.includes(role)&&Array.isArray(ids)&&ids.length<=96&&new Set(ids).size===ids.length&&ids.every(id=>known.has(id)));
 }
 return true;
}
export class UtilityNetwork {
 constructor(session){
  this.session=session;this.zones=new Map();this.grids=new Map();this.scope=new Map();
  this.metrics=counters();this.clock=0;this.cursor=0;this.ordered=[];this.drives=[];
 }
 configure(regions){
  if(!regions?.length)return;
  for(const r of regions)this.scope.set(r.key,regions[0].key);
 }
 attach(key,entry,manifest){
  const rows=entry.authored?manifest.utilityZones??[]:original;
  validate(Array.isArray(rows)&&rows.length<=120);
  const namespace=this.scope.get(key)??key;
  const seen=new Set();
  for(const row of rows){
   validateZone(row,entry.rt.maximum);
   const id=namespace+'/'+row.id,grid=namespace+'/'+row.grid;
   validate(!seen.has(id));seen.add(id);
   const center=row.center.map((v,i)=>v+entry.offset[i]);
   let z=this.zones.get(id);
   if(!z){
    validate(this.zones.size<256);
    const levels=this.grids.get(grid)??[];
    validate(!levels.some(a=>a.floor===row.floor));
    z=makeZone(row,id,grid,center);levels.push(z);levels.sort((a,b)=>a.floor-b.floor);
    this.zones.set(id,z);this.grids.set(grid,levels);
   }else validate(z.grid===grid&&z.floor===row.floor);
   z.owners.add(key);
   for(const [role,ids] of Object.entries(row.roles)){
    for(const item of ids)z.roles[role].push({key,id:item,entry});
   }
   if(!entry.authored)entry.utility=z;
  }
  // Spatial association is done at admission, never during a render pass.
  if(seen.size)for(const [id,m] of entry.meshes){
   const p=m.position,o=entry.offset;
   let best,distance=Infinity;
   for(const name of seen){
    const z=this.zones.get(name),c=z.center;
    const dx=p.x+o[0]-c[0],dz=p.z+o[2]-c[2],dy=p.y+o[1]-c[1]-1;
    const d=dx*dx+dz*dz+dy*dy;
    if(d<distance){best=z;distance=d}
   }
   best.members.push({key,id,entry});
  }
  for(const g of entry.mechanisms.order){
   if(!g.car&&(g.deck||g.kind==='loop'||g.automatic||g.kind==='slide'||g.id.endsWith('rotor')))
    this.drives.push({key,g,namespace});
  }
  this.ordered=Array.from(this.zones.values());
  this.bindDrives();
 }
 bindDrives(){
  for(const drive of this.drives){
   const {g,key,namespace}=drive;
   const entry=this.session.rooms.get(key),mesh=entry?.meshes.get(g.members[0].id);
   if(!mesh)continue;
   const p=mesh.position,o=entry.offset;
   let best=null,distance=Infinity;
   for(const z of this.ordered){
    if(!z.grid.startsWith(namespace+'/')||(g.deck&&z.floor!==0))continue;
    const [x,y,t]=z.center,d=(p.x+o[0]-x)**2+(p.z+o[2]-t)**2+(p.y+o[1]-y-1)**2;
    if(d<distance){best=z;distance=d}
   }
   g.supply=best;
  }
 }
 detach(key){
  this.drives=this.drives.filter(d=>d.key!==key);
  for(const z of this.zones.values()){
   if(!z.owners.delete(key))continue;
   if(!z.owners.size){
    this.zones.delete(z.key);
    const rows=this.grids.get(z.grid).filter(v=>v!==z);
    if(rows.length)this.grids.set(z.grid,rows);else this.grids.delete(z.grid);
   }else{
    for(const r of roles)z.roles[r]=z.roles[r].filter(f=>f.key!==key);
    z.members=z.members.filter(f=>f.key!==key);
   }
  }
  this.ordered=Array.from(this.zones.values());
  if(!this.session.closed)this.bindDrives();
 }
 command(key,action){
  const z=this.zones.get(key);if(!z||this.session.closed||this.session.streaming)return false;
  const grid=this.grids.get(z.grid);
  if(action==='reset'){
   if(!z.tripped||!z.upstream||fault(z)||z.overload)return false;
   z.tripped=false;z.overloadTime=0;z.arcTime=0;z.arcing=false;
  }else{
   const field=switches.get(action);
   if(!field||action==='sprinkler'&&!z.roles.sprinkler.length||action==='tap'&&!z.roles.tap.length)return false;
   const next=!z[field];
   if(shared.has(action))for(const peer of grid)peer[field]=next;
   else z[field]=next;
   if(action==='tap')for(const r of z.roles.tap)if(!r.entry.authored)r.entry.waterOn=next;
  }
  this.refresh(grid);return true;
 }
 refresh(grid){
  energize(grid,0,this.metrics);distribute(grid,0,this.metrics);
  for(const z of grid)for(const r of z.roles.lamp)if(!r.entry.authored)r.entry.lamp.visible=z.lit&&r.entry.rt.utilities.online.has('lamp');
 }
 async strike(key,role,repair=false){
  const z=this.zones.get(key);if(!z||!roles.includes(role))return false;
  const target=z.roles[role].find(r=>repair?ratio(r)<1:live(r));if(!target)return false;
  const {entry:e,id}=target,session=this.session;
  // Admit a UI strike between worker transactions. A room can be busy on most render frames.
  for(let i=0;i<4&&!free(target);i++){
   if(!e.task)return false;
   await e.task;
  }
  if(session.closed||session.rooms.get(target.key)!==e||!free(target))return false;
  const point=e.rt.resolveEffectPoint(id);
  const ok=repair?await session.repair(target.key,id):
   await session.impact(target.key,id,point,[0,0,1],Math.min(1e6,e.rt.maximum.get(id)*4));
  if(ok&&this.zones.has(key))this.refresh(this.grids.get(z.grid));
  return !!ok;
 }
 tick(dt,quality=0){
  if(!this.ordered.length||!Number.isFinite(dt)||dt<=0)return;
  this.clock=Math.min(.2,this.clock+dt);
  for(let n=0;n<2&&this.clock+1e-9>=STEP;n++){
   this.clock=Math.max(0,this.clock-STEP);this.step(quality);
  }
 }
 step(quality){
  for(const grid of this.grids.values()){
   energize(grid,STEP,this.metrics);distribute(grid,STEP,this.metrics);flood(grid,STEP,this.metrics);
  }
  let cuts=quality<2?2:1,heatBudget=quality<2?32:16,wetBudget=quality<2?48:24;
  for(let j=0;j<this.ordered.length;j++){
   const z=this.ordered[(this.cursor+j)%this.ordered.length];
   for(const r of z.roles.lamp)if(!r.entry.authored)r.entry.lamp.visible=z.lit&&r.entry.rt.utilities.online.has('lamp');
   if(z.pendingIgnition&&heatBudget>0){
    const r=z.roles.fuel.find(f=>live(f)&&f.entry.rt.kinds.get(f.id)==='wood')??z.members.find(f=>live(f)&&f.entry.rt.kinds.get(f.id)==='wood');
    if(!r)z.pendingIgnition=false;
    else if(free(r)){
     if(r.entry.rt.exposeHeat(r.id,1)){
      z.pendingIgnition=false;heatBudget--;
      // Use the actual thermal cell. The ignition pulse can arrive between
      // two fire solves, particularly on adaptive profiles.
      const state=r.entry.rt.thermal.states.get(r.id);
      if(state?.fuel>0&&!state.burning){
       state.burning=true;this.metrics.ignitions++;
      }
      z.arcTime=.55;z.arcing=true;
      r.entry.rt.updateFireVisuals?.();
     }
    }
   }
   const spray=z.spraying&&!z.arcing;
   if(spray||z.depth>.01){
    // Suppress actual hot cells first, even when the target is the last
    // fixture in a batched floor. Limit background wetting independently.
    if(heatBudget>0)for(const r of z.members){
     if(!free(r)||!r.entry.rt.thermal.states.get(r.id)?.heat)continue;
     const e=r.entry;
     if(!spray&&e.meshes.get(r.id).position.y+e.offset[1]>z.center[1]+z.depth+.2)continue;
     e.rt.coolHeat(r.id,spray?.2*z.pressure:.09);
     e.rt.environment.splash(r.id,.15);
     if(--heatBudget===0)break;
    }
    for(let k=0;k<Math.min(z.members.length,8)&&wetBudget>0;k++){
     const r=z.members[z.wetCursor++%z.members.length],e=r.entry;
     if(!free(r)||!live(r))continue;
     if(!spray&&e.meshes.get(r.id).position.y+e.offset[1]>z.center[1]+z.depth+.2)continue;
     e.rt.environment.splash(r.id,spray?.12:.06);wetBudget--;
    }
   }
   if(cuts&&z.soak>=2){
    const r=z.roles.fuel.find(live)??z.roles.deck.find(live);
    if(r&&free(r)){
     const e=r.entry;
     z.soak=0;cuts--;
     e.task=this.session.impact(r.key,r.id,e.rt.resolveEffectPoint(r.id),[0,1,0],e.rt.maximum.get(r.id)*(z.depth>=.2?.09:.04))
      .then(ok=>{if(ok)this.metrics.waterDamage++})
      .catch(error=>{if(!this.session.closed)this.session.error=error.message}).finally(()=>{e.task=null});
    }
   }
  }
  this.cursor=(this.cursor+1)%this.ordered.length;
 }
 stats(){
  let blackouts=0,flooded=0,water=0;
  for(const z of this.ordered){if(!z.powered)blackouts++;if(z.depth>.001)flooded++;water+=z.depth*z.area}
  return {...this.metrics,zones:this.zones.size,blackouts,flooded,water};
 }
 saveRoom(key){
  const rows=[];
  for(const z of this.ordered)if(z.owners.has(key)){
   const row={key:z.key};
   for(const f of flags)row[f]=z[f];
   for(const f in limits)row[f]=z[f];
   rows.push(row);
  }
  return rows;
 }
 restoreRoom(key,rows){
  if(rows==null)return;
  const expected=new Set(this.ordered.filter(z=>z.owners.has(key)).map(z=>z.key));
  validate(Array.isArray(rows)&&rows.length===expected.size);
  for(const row of rows){
   validate(row&&expected.delete(row.key));
   const z=this.zones.get(row.key);
   for(const f of flags){validate(typeof row[f]==='boolean');z[f]=row[f]}
   for(const f in limits){validate(Number.isFinite(row[f])&&row[f]>=0&&row[f]<=limits[f]);z[f]=row[f]}
  }
 }
 save(){return {version:1,clock:this.clock,metrics:{...this.metrics}}}
 restore(data){
  if(data!=null){
   validate(data.version===1&&Number.isFinite(data.clock)&&data.clock>=0&&data.clock<=.2&&data.metrics);
   for(const key in this.metrics){
    const n=data.metrics[key];validate(Number.isFinite(n)&&n>=0&&n<1e12&&
     (['removed','delivered','maxDepth'].includes(key)||Number.isSafeInteger(n)));this.metrics[key]=n;
   }
   this.clock=data.clock;
  }
  for(const grid of this.grids.values()){
   if(data)for(const z of grid)for(const f of ['mainOff','waterOff','backup'])validate(z[f]===grid[0][f]);
   this.refresh(grid);
  }
 }
}
