import {Quaternion,Vector3} from 'three';
import {planner} from './plan.js';
import {outlinePlan,inRoof} from './outline-building.js';
import {buildDetails} from './details.js';
import {roomPlan,solids} from './skin/rooms.js';
import {FIXTURES,USES} from './interior-fixtures.js';
import {space,onFace,facePoint,arcMeets,hits} from './interior-space.js';
import {bayParts,portColumn,routeFloor,routable} from './interior-services.js';
// Reviewed room uses. Each row is {id, use, floor, at:[x,z]} with `at` any
// point of the room in outline coordinates. `fixtures` may replace the use's
// own list; every fixture named there must fit.
const STEP=.1,TRIES=40;
const grow=(b,e)=>({min:b.min.map(v=>v-e),max:b.max.map(v=>v+e)});
const spot=(face,part,t,y)=>onFace(face,[t+part[1]-part[4]/2,t+part[1]+part[4]/2],[part[2]-part[5]/2,part[2]+part[5]/2],[y+part[3],y+part[3]+part[6]]);
export function validateRooms(rooms,floors){
 if(!Array.isArray(rooms)||!rooms.length||rooms.length>16)throw Error('List 1–16 rooms');
 const ids=new Set();
 for(const r of rooms){
  if(typeof r?.id!=='string'||!/^[a-z][a-z0-9_]{0,15}$/.test(r.id)||/^(bay|run|drop)(_|$)/.test(r.id)||ids.has(r.id))throw Error('Room '+(r?.id??'?')+': use a unique ID of up to 16 characters');
  ids.add(r.id);
  if(!Object.hasOwn(USES,r.use))throw Error('Room '+r.id+': choose a use from '+Object.keys(USES).join(', '));
  if(!Number.isInteger(r.floor)||r.floor<0||r.floor>=floors)throw Error('Room '+r.id+': unknown floor');
  if(!Array.isArray(r.at)||r.at.length!==2||!r.at.every(Number.isFinite))throw Error('Room '+r.id+': needs a point [x,z] inside it');
  if(r.fixtures!==undefined&&(!Array.isArray(r.fixtures)||r.fixtures.length>8||new Set(r.fixtures).size!==r.fixtures.length||r.fixtures.some(k=>!Object.hasOwn(FIXTURES,k)||['bay','lamp'].includes(k))))
   throw Error('Room '+r.id+': list up to 8 different fixtures from '+Object.keys(FIXTURES).filter(k=>!['bay','lamp'].includes(k)).join(', '));
 }
}
function assign(rooms,sp){
 const found=rooms.map(r=>{
  const [u,v]=sp.local(r.at),level=sp.levels[r.floor],i=level.at(u,v);
  if(i<0)throw Error('Room '+r.id+': its point is not on open floor');
  return {...r,level,region:level.regions[i]};
 });
 for(const [i,a] of found.entries())for(const b of found.slice(0,i))if(a.region===b.region)throw Error('Rooms '+b.id+' and '+a.id+' are the same space. Add an interior wall or remove one');
 for(const l of sp.levels)for(const g of l.regions)if(!found.some(r=>r.region===g))
  throw Error('Floor '+l.f+' has a room without a use at ['+sp.outline(g.heart).map(v=>v.toFixed(2)).join(', ')+']');
 return found;
}
// Suggest a use for every room, largest first. The reviewer corrects these.
export function draftRooms(s,options){
 const {rooms:_,...rest}=options,sp=space(outlinePlan(s,rest),rest),out=[],count={};
 for(const l of sp.levels){
  const list=[...l.regions].sort((a,b)=>b.area-a.area||a.index-b.index);
  for(const [i,g] of list.entries()){
   const small=g.area<4;
   const use=l.f===0?(list.length===1?'open_plan':['living','kitchen'][i]??(small?'storage':'study')):i===0?'bedroom':i===list.length-1&&!small?'bathroom':small?'storage':'bedroom';
   count[use]=(count[use]??0)+1;
   out.push({id:use+(count[use]>1?'_'+count[use]:''),use,floor:l.f,at:sp.outline(g.heart).map(v=>Math.round(v*100)/100+0)});
  }
 }
 return out;
}
function furnish(s,options,main){
 validateRooms(options.rooms,options.floors);
 const sp=space(main,options),rooms=assign(options.rooms,sp),{turn}=sp;
 const state=sp.levels.map(()=>({taken:[],parts:[]})),fixtures=[],roles=sp.levels.map(()=>({})),links=sp.levels.map(()=>[]),pads=[];
 const plans=sp.levels.map(()=>planner({...s,size:'standard'})),interior=()=>plans.flatMap(p=>p.rows);
 const before=sp.levels.map(l=>roomPlan(main,options).rooms.filter(r=>r.floor===l.f).length);
 const add=(f,id,box,on,mat,x={})=>{
  const c=new Vector3(...box.min.map((v,i)=>(v+box.max[i])/2)).applyQuaternion(turn),size=box.min.map((v,i)=>box.max[i]-v);
  const rows=plans[f].rows;
  plans[f].box(id,c.toArray(),size,typeof on==='string'?[on]:[],mat,x.pattern??'plain',new Quaternion().copy(turn).toArray(),x.shape??'box');
  if(x.tint)rows.at(-1).tint=x.tint;
  if(Array.isArray(on)){
   if(!on.length)throw Error('Nothing holds '+id);
   for(const source of on.slice(0,8))links[f].push({id,source});
  }
  if(x.role)(roles[f][x.role]??=[]).push(id);
  return id;
 };
 // Structure that touches a piece from below, or the wall beside it.
 const floorUnder=(l,b)=>[...new Set(l.ground.filter(g=>g.min[0]<b.max[0]&&g.max[0]>b.min[0]&&g.min[2]<b.max[2]&&g.max[2]>b.min[2]).map(g=>g.row))];
 const wallBeside=(l,b,e=.07)=>[...new Set(l.boxes.filter(g=>/^f\d+_(w\d+|part)_/.test(g.row)&&!/glass|shutter|beam|tie|_head$/.test(g.row)&&hits(grow(b,e),g)).map(g=>g.row)),
  ...new Set(l.boxes.filter(g=>/_head$/.test(g.row)&&hits(grow(b,e),g)).map(g=>g.row))];
 const clearOf=(l,b,own=[])=>!l.boxes.some(g=>hits(b,g))&&!state[l.f].taken.some(g=>!own.includes(g)&&hits(b,g));
 const boxesFor=(l,kind,face,t,parts)=>parts.map(p=>spot(face,p,t,l.y));
 function fits(l,region,kind,face,t,parts){
  const d=FIXTURES[kind],[w,depth]=d.size,area=onFace(face,[t-w/2,t+w/2],[.01,depth],[l.y+.02,l.y+2]);
  if(!face.free&&(t-w/2<face.from+.02||t+w/2>face.to-.02))return null;
  if(!d.wall){
   for(let a=t-w/2+.05;a<t+w/2;a+=.1)for(let n=.05;n<depth;n+=.1){const p=facePoint(face,a,n),g=l.at(...p);if(region?g!==region.index:g<0)return null}
   if(l.keep.some(k=>hits(area,k))||l.arcs.some(a=>arcMeets(a,area)))return null;
  }else if(region&&l.at(...facePoint(face,t,.15))!==region.index)return null;
  const boxes=boxesFor(l,kind,face,t,parts);
  if(boxes.some(b=>!clearOf(l,grow(b,.01))))return null;
  // Nothing stands across a window, and no pipe crosses one.
  const ports=['power','water'].filter(k=>d[k]).map(k=>({kind:k,t:t+d[k][0],y:d[k][1]}));
  const columns=ports.map(p=>portColumn(face,p.t,p.kind,p.y,l.y));
  if(kind==='bay')columns.push(onFace(face,[t-.5,t+.5],[0,.13],[l.y+1,l.y+2.6]));
  const seen=[...boxes,...columns].map(b=>{const o={min:[...b.min],max:[...b.max]},i=face.axis==='u'?2:0;if(face.free)return o;face.dir>0?o.min[i]-=.4:o.max[i]+=.4;return o});
  if(seen.some(b=>l.glass.some(g=>hits(b,g)))||columns.some(b=>!clearOf(l,b)))return null;
  return {boxes,columns,ports};
 }
 // Structure only: fixtures end below the lanes and the two services keep separate heights.
 const blockedOn=l=>(b,skip)=>l.boxes.some(g=>!skip.some(p=>g.row.startsWith(p))&&hits(b,g));
 const reach=(list=[])=>roomPlan([...main,...interior()],options,{reach:[...pads,...list]});
 const usable=(plan,extra=[])=>!plan.problems.length&&sp.levels.every(l=>plan.rooms.filter(r=>r.floor===l.f).length===before[l.f])&&
  [...fixtures,...extra].every(f=>{
   const ok=f.stands.map((_,i)=>plan.access.get(f.id+'/'+i));
   if(!ok.length)return true;
   return ok.some(Boolean)&&Object.values(f.seats).every(list=>list.some(i=>ok[i]));
  });
 function put(l,room,kind,face,t,parts,found,id){
  const d=FIXTURES[kind],mark=plans[l.f].rows.length,linked=links[l.f].length,held=state[l.f].taken.length,keepRoles=structuredClone(roles[l.f]);
  const pieces=parts.map((p,i)=>add(l.f,kind==='bay'?p[0]:id+'_'+p[0],found.boxes[i],p[8]==='floor'?floorUnder(l,found.boxes[i]):p[8]==='wall'?wallBeside(l,found.boxes[i],.25):id+'_'+p[8],p[7],p[9]));
  state[l.f].taken.push(...found.boxes,...found.columns);
  const seats={};for(const [part,i] of d.seats??[])(seats[id+'_'+part]??=[]).push(i);
  const stands=d.stands.map(([a,n])=>facePoint(face,t+a,n)),f={id,room,kind,floor:l.f,pieces,face,t,ports:found.ports,stands,seats};
  const points=stands.map((p,i)=>({id:id+'/'+i,floor:l.f,at:p}));
  return {f,points,commit(){fixtures.push(f);pads.push(...points)},undo(){plans[l.f].rows.length=mark;links[l.f].length=linked;state[l.f].taken.length=held;roles[l.f]=keepRoles}};
 }
 // One bay position that is clear on every floor, close to the wet rooms.
 const wet=rooms.filter(r=>['kitchen','open_plan','bathroom','laundry'].includes(r.use)||r.fixtures?.some(k=>FIXTURES[k].water));
 const spots=[];
 for(let i=0;i<4;i++){
  const face=sp.levels[0].faces[i];
  for(let t=face.from+.55;t<face.to-.5;t+=STEP){
   const at=Math.round(t*1000)/1000,found=sp.levels.map(l=>fits(l,null,'bay',l.faces[i],at,bayParts(l.f)));
   if(found.every(Boolean)){const p=facePoint(face,at,.5);spots.push({i,t:at,found,score:wet.reduce((q,r)=>q+Math.hypot(p[0]-r.region.mean[0],p[1]-r.region.mean[1]),0)})}
  }
 }
 spots.sort((a,b)=>a.score-b.score||a.i-b.i||a.t-b.t);
 let bays=null;
 for(const q of spots.slice(0,TRIES)){
  const placed=sp.levels.map((l,f)=>put(l,null,'bay',l.faces[q.i],q.t,bayParts(f),q.found[f],'bay_'+f));
  if(usable(reach(placed.flatMap(p=>p.points)),placed.map(p=>p.f))){placed.forEach(p=>p.commit());bays=placed.map(p=>p.f);break}
  [...placed].reverse().forEach(p=>p.undo());
 }
 if(!bays)throw Error('No wall has space for the service panel on every floor. It needs 1 m without a window');
 function place(room,kind){
  const l=room.level,d=FIXTURES[kind],list=[],mates=fixtures.filter(f=>f.room===room.id&&f.ports.length),bay=facePoint(bays[l.f].face,bays[l.f].t,.4);
  const consider=(face,t)=>{
   t=Math.round(t*1000)/1000;const [u,v]=facePoint(face,t,d.size[1]/2);
   if(!d.wall&&l.at(u,v)!==room.region.index)return;
   const far=p=>Math.hypot(u-p[0],v-p[1]);
   const door=Math.min(4,...l.keep.map(k=>far([(k.min[0]+k.max[0])/2,(k.min[2]+k.max[2])/2])));
   const score=d.free||d.wall?far(room.region.mean):d.water||kind==='stove'||kind==='fridge'?Math.min(far(bay),...mates.map(m=>far(facePoint(m.face,m.t,.4)))):d.apart?-door:far(room.region.mean)*-.2;
   list.push({face,t,score,order:list.length});
  };
  if(d.free){for(const axis of ['u','v'])for(let a=Math.min(sp.lo[0],sp.lo[1]);a<Math.max(sp.hi[0],sp.hi[1]);a+=.2)for(let t=Math.min(sp.lo[0],sp.lo[1]);t<Math.max(sp.hi[0],sp.hi[1]);t+=.2)consider({axis,at:a,dir:1,free:true},t)}
  else for(const face of l.faces)for(let t=face.from+d.size[0]/2+.03;t<=face.to-d.size[0]/2-.02;t+=STEP)consider(face,t);
  list.sort((a,b)=>a.score-b.score||a.order-b.order);
  let tries=0;const id=room.id+'_'+kind;
  for(const c of list){
   const found=fits(l,room.region,kind,c.face,c.t,d.parts);if(!found||!found.ports.every(p=>routable(l,bays[l.f],{...p,face:c.face},blockedOn(l))))continue;
   const placed=put(l,room.id,kind,c.face,c.t,d.parts,found,id);
   if(d.wall||usable(reach(placed.points),[placed.f])){placed.commit();return true}
   placed.undo();if(++tries>=TRIES)break;
  }
  return false;
 }
 const suppressed=[],extras=[];
 for(const room of rooms){
  const own=room.fixtures,need=own??USES[room.use][0],mark=fixtures.length,padMark=pads.length;
  const orders=[need,[...need].reverse(),[...need].sort((a,b)=>FIXTURES[b].size[0]*FIXTURES[b].size[1]-FIXTURES[a].size[0]*FIXTURES[a].size[1])];
  const f=room.floor,saved={rows:plans[f].rows.length,links:links[f].length,taken:state[f].taken.length,roles:structuredClone(roles[f])};
  let failed=null;
  for(const order of orders){
   failed=order.find(kind=>!place(room,kind))??null;if(!failed)break;
   fixtures.length=mark;pads.length=padMark;plans[f].rows.length=saved.rows;links[f].length=saved.links;state[f].taken.length=saved.taken;roles[f]=structuredClone(saved.roles);
  }
  if(failed)throw Error('Room '+room.id+' has no reachable space for '+failed.replace('_',' ')+'. Make it larger or change its use');
  if(!own)extras.push(...USES[room.use][1].map(kind=>[room,kind]));
 }
 for(const [room,kind] of extras)if(!place(room,kind))suppressed.push(kind.replace('_',' ')+' in '+room.id);
 for(const room of rooms)if(!place(room,'lamp'))throw Error('Room '+room.id+' has no wall space for a lamp');
 const connections=[];
 for(const l of sp.levels){
  const ports=fixtures.filter(f=>f.floor===l.f&&f.kind!=='bay').flatMap(f=>f.ports.map(p=>({...p,fixture:f.id,face:f.face})));
  connections.push(...routeFloor(l,bays[l.f],ports,{
   blocked:blockedOn(l),
   put:(id,b,run)=>add(l.f,id,b,wallBeside(l,b),run.material,{tint:run.tint,role:run.role})
  }));
 }
 const clash=interiorClash(main,interior(),sp.back,fixtures);
 if(clash)throw Error(clash.join(' cuts into '));
 const plan=reach();
 if(!usable(plan))throw Error('Furnished rooms are not usable. '+plan.problems.join('. '));
 const size=[sp.hi[0]-sp.lo[0],sp.hi[1]-sp.lo[1]],zones=sp.levels.map(l=>{
  const c=new Vector3(0,l.y,0).applyQuaternion(turn),side=Math.abs(Math.sin(sp.plan.angle))>.7071?[size[1],size[0]]:size;
  return {id:'home_'+l.f,grid:'home',floor:l.f,center:c.toArray(),size:side};
 });
 const sections=[{id:'main',rows:main,links:[],utilityZones:zones.map((z,f)=>({...z,roles:{deck:[f?'deck'+f+'_0':'fnd0']}}))}];
 for(const [f,p] of plans.entries()){
  if(p.rows.length>96)throw Error('Floor '+f+' needs '+p.rows.length+' interior modules. Use fewer fixtures');
  // Steel starts to creep at 55 % of capacity, so carry less than half.
  sections.push({id:'interior_'+f,reserve:2.2,rows:p.rows,links:links[f],utilityZones:[{...zones[f],roles:roles[f]}]});
 }
 const world=(l,[u,v])=>new Vector3(u,l.y,v).applyQuaternion(turn).toArray().map(v=>Math.round(v*1000)/1000+0);
 return {sections,suppressed,rooms:rooms.map(({id,use,floor,region,level})=>({id,use,floor,inside:c=>{const p=new Vector3(...c).applyQuaternion(sp.back);return level.at(p.x,p.z)===region.index}})),
  zones:zones.map(({id,grid,floor})=>({id,grid,floor})),connections,
  fixtures:fixtures.map(f=>({id:f.id,kind:f.kind,room:f.room,floor:f.floor,pieces:f.pieces,needs:f.ports.map(p=>p.kind),
   stand:f.stands.length?world(sp.levels[f.floor],f.stands[f.stands.findIndex((_,i)=>plan.access.get(f.id+'/'+i))]):null,
   seats:Object.entries(f.seats).map(([piece,list])=>({piece,stand:world(sp.levels[f.floor],f.stands[list.find(i=>plan.access.get(f.id+'/'+i))])}))}))};
}
// First pair of pieces that share space, other than joints inside one fixture.
export function interiorClash(main,rows,back,fixtures=[]){
 const group=new Map(fixtures.flatMap(f=>f.pieces.map(p=>[p,f.id]))),flat=list=>list.flatMap(r=>solids(r,back).map(b=>({...b,row:r.id})));
 const a=flat(rows),b=flat(main.filter(r=>!r.motion));
 for(const [i,p] of a.entries()){
  for(const q of b)if(hits(p,q))return [p.row,q.row];
  for(const q of a.slice(i+1))if(p.row!==q.row&&(!group.has(p.row)||group.get(p.row)!==group.get(q.row))&&hits(p,q,.0051)){
   // Runs of one service join each other and the bay's own feeder.
   const kind=r=>/^(?:run|drop)_(power|water)_|^bay_\d+_(wire|pipe)$/.exec(r)?.slice(1).find(Boolean)?.replace('wire','power').replace('pipe','water');
   if(!kind(p.row)||kind(p.row)!==kind(q.row))return [p.row,q.row];
  }
 }
 return null;
}
let last=null;
// Sections of an outline building: the shell, one per furnished floor, then ornament.
export function outlineSections(s,options={}){
 const key=JSON.stringify([s.type,s.style,s.size,s.material,options]);
 if(last?.key===key)return last.value;
 const main=outlinePlan(s,options);
 const lost=main.suppressed??[];
 if(options.rooms===undefined&&options.details===undefined)return {sections:[{id:'main',rows:main,links:[]}],suppressed:lost};
 const {suppressed,...rest}=options.rooms===undefined?{sections:[{id:'main',rows:main,links:[]}],suppressed:[]}:furnish(s,{floors:2,...options},main);
 const value={...rest,suppressed:[...lost,...suppressed]};
 if(options.details!==undefined){
  if(options.skin===undefined)throw Error('Regional details need a profile');
  const made=buildDetails(s,{floors:2,roof:'gable',front:null,...options},main);
  // The roof leaves the shell's section, held up by links to the walls.
  const base=made.shell.filter(r=>!inRoof(r.id)),up=new Set(made.shell.filter(r=>inRoof(r.id)).map(r=>r.id)),region=q=>up.has(q)?'roof':'main';
  if(base.some(r=>r.supports.some(id=>up.has(id))))throw Error('A wall rests on the roof');
  const roof={id:'roof',rows:made.shell.filter(r=>up.has(r.id)).map(r=>({...r,supports:r.supports.filter(id=>up.has(id))})),links:made.shell.filter(r=>up.has(r.id)).flatMap(r=>r.supports.filter(id=>!up.has(id)).slice(0,8).map(source=>({id:r.id,source,region:'main'})))};
  value.sections=[{...value.sections[0],rows:base},roof,...value.sections.slice(1),...made.sections.map(s=>({...s,links:s.links.map(l=>({...l,region:region(l.source)}))}))];
  value.suppressed.push(...made.suppressed.map(q=>(q.group??q.piece??q.feature).replaceAll('_',' ')+': '+q.reason));
  value.details={...made.details,suppressed:made.suppressed};
 }
 last={key,value};
 return value;
}
