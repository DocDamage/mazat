// Normalized game parameters. Volumes are kept in m³, depth in scene metres.
// Water crosses a floor boundary once per tick, independently of map iteration order.
export const STEP=.1, MAX_DEPTH=.38, SHORT_DEPTH=.08, FAULT=.8;
export const roles=['panel','wire','pipe','valve','sprinkler','drain','supply','pump',
 'generator','lamp','fuel','deck','load','tap'];
export const flags=['tripped','isolated','waterOff','backup','mainOff','overload','tapOpen',
 'draining','valveClosed','manualSpray','pendingIgnition','leaking','spraying'];
export const limits={depth:MAX_DEPTH,arcTime:.56,sprayTime:3,overloadTime:1.5,soak:2};
export function ratio(ref){
 const r=ref.entry.rt;
 return (r.health.get(ref.id)??0)/r.maximum.get(ref.id);
}
function health(z,role){
 let min=1;
 for(const ref of z.roles[role])min=Math.min(min,ratio(ref));
 return min;
}
export function fault(z){
 return health(z,'wire')<FAULT||health(z,'panel')<FAULT||z.depth>=SHORT_DEPTH;
}
export function makeZone(row,key,grid,center){
 return {key,grid,floor:row.floor,center,size:row.size.slice(),area:row.size[0]*row.size[1],
  roles:Object.fromEntries(roles.map(name=>[name,[]])),owners:new Set(),members:[],
  ...Object.fromEntries(flags.map(k=>[k,false])),...Object.fromEntries(Object.keys(limits).map(k=>[k,0])),
  pressure:1,depth:0,lit:true,powered:true,upstream:true,flow:0,inflow:0,arcing:false,
  drainFlow:0,loadOn:false,wetCursor:0};
}
function hot(zone){
 for(const ref of zone.members){
  const t=ref.entry.rt.thermal;
  if(!t?.active.size)continue;
  const cell=t.states.get(ref.id);
  if(cell&&(cell.heat>=.50||cell.burning))return true;
 }
 return false;
}
export function energize(grid,dt,metrics){
 const base=grid[0];
 const standby=base.backup&&health(base,'generator')>=FAULT;
 let live=!base.mainOff||standby;
 for(const z of grid){
  z.upstream=live;
  z.arcTime=Math.max(0,z.arcTime-dt);
  const connected=live&&!z.isolated&&!z.tripped;
  z.overloadTime=z.overload&&connected?Math.min(1.5,z.overloadTime+dt):0;
  if(connected&&(fault(z)||z.overloadTime>=1.5)){
   z.tripped=true;z.arcTime=.55;z.pendingIgnition=true;
   metrics.trips++;metrics.arcs++;
  }
  z.arcing=z.arcTime>0;
  live=live&&!z.tripped&&health(z,'panel')>=FAULT&&health(z,'wire')>=FAULT;
  z.powered=live&&!z.isolated;
  z.lit=z.powered&&health(z,'lamp')>0;
  z.loadOn=z.powered&&health(z,'load')>0;
 }
}
export function distribute(grid,dt,metrics){
 const base=grid[0];
 const booster=base.powered&&health(base,'pump')>=FAULT;
 let feed=!base.waterOff&&health(base,'supply')>=FAULT?1:0;
 for(const z of grid){
  if(health(z,'supply')<FAULT)feed=0;
  const branch=!z.valveClosed&&health(z,'valve')>=FAULT;
  z.pressure=branch?feed*Math.max(.4,1-z.floor*.025)*(booster||z.floor<4?1:.6):0;
  const intact=health(z,'pipe'),loss=intact<FAULT?1-intact:0;
  if(z.pressure>0&&loss>0&&!z.leaking)metrics.bursts++;
  z.leaking=z.pressure>0&&loss>0;
  z.flow=z.pressure*loss*.48;
  if(branch)feed*=1-loss*.18;
  if(z.roles.sprinkler.length&&hot(z))z.sprayTime=3;
  else z.sprayTime=Math.max(0,z.sprayTime-dt);
  const spray=z.pressure>0&&(z.manualSpray||z.sprayTime>0)&&
   z.roles.sprinkler.length>0&&health(z,'sprinkler')>=FAULT;
  if(spray&&!z.spraying)metrics.sprays++;
  z.spraying=spray;
  const tap=z.tapOpen&&health(z,'tap')>=FAULT;
  z.inflow=z.flow+z.pressure*((tap?.09:0)+(spray?.08:0));
  const drain=z.roles.drain.length&&health(z,'drain')>0?.012:0;
  z.drainFlow=drain+(z.draining?(z.powered&&health(z,'pump')>=FAULT?.25:.10):0);
 }
}
// Incoming overflow is processed from top to bottom. Ordinary runoff is
// limited by the previous depth so water cannot travel instantly down a tower.
export function flood(grid,dt,metrics){
 let spill=0;
 for(let i=grid.length-1;i>=0;i--){
  const z=grid[i],added=z.inflow*dt;
  if(z.depth===0&&!added&&!spill)continue;
  let v=z.area*z.depth+added+spill;
  const removed=Math.min(v,z.drainFlow*dt);v-=removed;
  const open=health(z,'deck')<=0;
  const runoff=open?z.depth*1.5:i?Math.max(0,z.depth-.035)*.55:0;
  spill=Math.min(v,Math.max(0,runoff*z.area*dt,v-z.area*MAX_DEPTH));
  z.depth=Math.max(0,Math.min(MAX_DEPTH,(v-spill)/z.area));
  z.soak=z.depth>=.06?Math.min(2,z.soak+dt):0;
  metrics.maxDepth=Math.max(metrics.maxDepth,z.depth);
  metrics.delivered+=added;metrics.removed+=removed;
 }
 metrics.removed+=spill;
}
