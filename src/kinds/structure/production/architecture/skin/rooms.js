import {Quaternion,Vector3} from 'three';
import {NavigationGrid} from '../../navigation.js';
import {validateSupport,collapse,initialHealth} from '../../../advanced/support-graph.js';
import {squaredPlan} from '../outline-building.js';
import {motionPose} from '../mechanisms.js';
import {STOREY} from './openings.js';
// Rooms are read from the finished pieces, never declared, so furniture, stairs
// and damage all count. The body matches the Godot walker's capsule.
export const BODY={radius:.3,height:1.7,step:.05,ceiling:.25};
const MARGIN=3.6,MIN_ROOM=.75;
const strip=id=>id.replace(/^p\d+_/,'');
const round=n=>Math.round(n*1000)/1000+0;
const spread=(q,half)=>{const e=[0,0,0];for(let i=0;i<3;i++){const v=new Vector3().setComponent(i,half[i]).applyQuaternion(q);e[0]+=Math.abs(v.x);e[1]+=Math.abs(v.y);e[2]+=Math.abs(v.z)}return e};
export function frame(options){
 const {plan}=squaredPlan(options),turn=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),-plan.angle);
 return {plan,turn,back:turn.clone().invert()};
}
// One part of a composite piece, so a door frame leaves its doorway open.
function partBox(p,row){
 const lo=[0,0,0],hi=[0,0,0],set=(k,a)=>{lo[k]=Math.min(...a);hi[k]=Math.max(...a)};
 if(p.p==='turn'){const r=Math.max(...p.line.map(l=>l[1])),[x,z]=p.at??[0,0];set(0,[x-r,x+r]);set(1,p.line.map(l=>l[0]));set(2,[z-r,z+r])}
 else if(p.p==='pleat'){const l=[...p.low,...p.high];set(0,l.map(q=>q[0]));set(1,p.y);set(2,[p.back,...l.map(q=>q[1])])}
 else{set(0,p.pts.map(q=>q[0]));set(1,p.pts.map(q=>q[1]));set(2,p.z)}
 const map=v=>p.ax==='x'?[v[2],v[1],v[0]]:p.ax==='y'?[v[0],v[2],v[1]]:v,a=map(lo),b=map(hi);
 return {size:a.map((v,k)=>b[k]-v),center:new Vector3(...a.map((v,k)=>(b[k]+v)/2)).applyQuaternion(new Quaternion(...row.rotation)).add(new Vector3(...row.center)).toArray(),rotation:row.rotation};
}
// Bounds in the building's own frame. Sloped pieces become short steps.
export function solids(row,back){
 if(row.form?.kind==='parts')return row.form.parts.filter(p=>!p.fine).flatMap(p=>solids({id:row.id,...partBox(p,row)},back));
 const q=back.clone().multiply(new Quaternion(...row.rotation)),c=new Vector3(...row.center).applyQuaternion(back);
 const flat=Math.abs(new Vector3(0,1,0).applyQuaternion(q).y)>.999,axis=flat?1:row.size[1]>row.size[2]?1:2,n=flat?1:Math.max(8,Math.ceil(row.size[axis]/.12));
 const half=row.size.map((v,i)=>i===axis?v/2/n:v/2),e=spread(q,half),out=[];
 for(let i=0;i<n;i++){
  const p=new Vector3().setComponent(axis,row.size[axis]*((i+.5)/n-.5)).applyQuaternion(q).add(c).toArray();
  out.push({id:strip(row.id),flat,min:p.map((v,k)=>v-e[k]),max:p.map((v,k)=>v+e[k])});
 }
 return out;
}
// An open leaf still takes up room beside its doorway.
function opened(row){
 const p=motionPose(row.motion,row.center,row.rotation,1);
 return {...row,center:p.position.toArray(),rotation:p.quaternion.toArray()};
}
function slope(row,back){
 const q=back.clone().multiply(new Quaternion(...row.rotation)),c=new Vector3(...row.center).applyQuaternion(back);
 // Steps rise from their outer edge to the wall.
 const stepped=Math.abs(new Vector3(0,1,0).applyQuaternion(q).y)>.999;
 const [a,b]=[-1,1].map(s=>new Vector3(0,(stepped?-s:1)*row.size[1]/2,s*row.size[2]/2).applyQuaternion(q).add(c).toArray()).sort((p,r)=>p[1]-r[1]);
 const l=Math.hypot(b[0]-a[0],b[2]-a[2]);
 return {low:a,high:b,dir:[(b[0]-a[0])/l,(b[2]-a[2])/l]};
}
const near=(s,x,z,r)=>Math.hypot(Math.max(s.min[0]-x,0,x-s.max[0]),Math.max(s.min[2]-z,0,z-s.max[2]))<r;
export function roomPlan(rows,options,{standing=()=>true,reach=[]}={}){
 const {plan,turn,back}=frame(options),r=BODY.radius-.01,floors=options.floors;
 const lo=[0,1].map(k=>Math.min(...plan.rects.map(q=>(k?q.v:q.u)[0]))-MARGIN),hi=[0,1].map(k=>Math.max(...plan.rects.map(q=>(k?q.v:q.u)[1]))+MARGIN);
 const cell=(hi[0]-lo[0])*(hi[1]-lo[1])/.01<=65000?.1:.2,nx=Math.ceil((hi[0]-lo[0])/cell),nz=Math.ceil((hi[1]-lo[1])/cell);
 const live=rows.filter(x=>standing(x.id)),boxes=live.flatMap(x=>solids(x.motion?opened(x):x,back));
 const point=i=>[lo[0]+(i%nx+.5)*cell,lo[1]+(Math.floor(i/nx)+.5)*cell],index=(x,z)=>{const i=Math.floor((x-lo[0])/cell),j=Math.floor((z-lo[1])/cell);return i<0||j<0||i>=nx||j>=nz?-1:j*nx+i};
 const cells=(b,pad,fn)=>{
  const i0=Math.max(0,Math.floor((b.min[0]-pad-lo[0])/cell)),i1=Math.min(nx-1,Math.floor((b.max[0]+pad-lo[0])/cell)),j0=Math.max(0,Math.floor((b.min[2]-pad-lo[1])/cell)),j1=Math.min(nz-1,Math.floor((b.max[2]+pad-lo[1])/cell));
  for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const k=j*nx+i;fn(k,...point(k))}
 };
 const world=(x,y,z)=>new Vector3(x,y,z).applyQuaternion(turn).toArray().map(round);
 // Doors and doorways stay in the plan after their own pieces are destroyed.
 const portals=[],groups=new Map();
 for(const row of rows){
  const id=strip(row.id),m=/^f(\d+)_part_(.+)_head$/.exec(id);
  if(m)portals.push({id:'way_'+m[2],kind:'doorway',floor:Number(m[1]),pieces:[row.id],box:solids(row,back)[0]});
  // A leaf in an interior wall belongs to that wall's doorway.
  const inner=/^f\d+_part_(.+)_door$/.exec(id),way=inner&&portals.find(p=>p.id==='way_'+inner[1]);
  if(way){way.kind='door';way.pieces.unshift(row.id);continue}
  if(row.motion?.kind==='hinge'){
   const floor=Number(/^f(\d+)_/.exec(id)?.[1]??0),b=solids(row,back)[0],g=groups.get(row.motion.group);
   if(!g){const p={id:strip(row.motion.group),kind:'door',floor,pieces:[row.id],box:b};groups.set(row.motion.group,p);portals.push(p)}
   else{g.pieces.push(row.id);for(const k of [0,1,2]){g.box.min[k]=Math.min(g.box.min[k],b.min[k]);g.box.max[k]=Math.max(g.box.max[k],b.max[k])}}
  }
 }
 for(const p of portals){const t=p.box.max[0]-p.box.min[0]<p.box.max[2]-p.box.min[2]?0:2,c=(p.box.min[t]+p.box.max[t])/2;p.box.min[t]=c-.12;p.box.max[t]=c+.12}
 const nodes=new Map([['outside',{links:[]}]]),levels=[],rooms=[],problems=[];
 const link=(a,b,via)=>{nodes.get(a).links.push({to:b,via});nodes.get(b).links.push({to:a,via})};
 for(const p of portals)nodes.set(p.id,{links:[],portal:p});
 for(let f=0;f<floors;f++){
  const y=STOREY.foundation+STOREY.rise*f,block=new Uint8Array(nx*nz).fill(1),label=new Int32Array(nx*nz).fill(-1),gate=new Map();
  for(const b of boxes)if(b.flat&&Math.abs(b.max[1]-y)<.05)cells(b,0,(k,x,z)=>{if(x>b.min[0]&&x<b.max[0]&&z>b.min[2]&&z<b.max[2])block[k]=0});
  for(const b of boxes)if(b.max[1]>y+BODY.step&&b.min[1]<y+BODY.height)cells(b,r,(k,x,z)=>{if(near(b,x,z,r))block[k]=1});
  const grid=new NavigationGrid(nx,nz);grid.replace(block);
  for(const p of portals)if(p.floor===f)cells(p.box,0,(k,x,z)=>{if(!block[k]&&x>p.box.min[0]&&x<p.box.max[0]&&z>p.box.min[2]&&z<p.box.max[2])gate.set(k,p.id)});
  const parts=grid.regions(k=>gate.has(k)),level={y,grid,label,gate};levels.push(level);
  const inside=k=>{const [x,z]=point(k);return plan.rects.some(q=>x>q.u[0]&&x<q.u[1]&&z>q.v[0]&&z<q.v[1])};
  let count=0,pockets=0;
  for(const list of parts){
   const room=list.filter(inside).length*2>list.length,area=list.length*cell*cell;
   if(room&&area<MIN_ROOM){pockets+=area;continue}
   const id=(room?'room_':'porch_')+f+'_'+count++,mean=[0,1].map(k=>list.reduce((s,i)=>s+point(i)[k],0)/list.length);
   const heart=list.reduce((best,i)=>{const p=point(i),d=Math.hypot(p[0]-mean[0],p[1]-mean[1]);return d<best.d?{i,d}:best},{i:-1,d:Infinity}).i;
   nodes.set(id,{links:[],room,floor:f,heart});for(const i of list)label[i]=nodes.size-1;
   if(room)rooms.push({id,floor:f,walkable:round(area),center:world(point(heart)[0],y,point(heart)[1]),heart});
  }
  level.names=[...nodes.keys()];level.pockets=round(pockets);
  for(const [k,id] of gate)for(const n of [k-1,k+1,k-nx,k+nx])if(label[n]>=0){const to=level.names[label[n]];if(!nodes.get(id).links.some(l=>l.to===to))link(id,to,{kind:'portal'})}
  if(!rooms.some(x=>x.floor===f))problems.push('Floor '+f+' has no usable room');
 }
 // A slope is usable when a body fits along it and both ends meet open floor.
 const clear=(s,own)=>{
  const l=Math.hypot(s.high[0]-s.low[0],s.high[2]-s.low[2]);
  for(let i=0,n=Math.ceil(l/.1);i<=n;i++){
   const [x,y,z]=s.low.map((v,k)=>v+(s.high[k]-v)*i/n),b=boxes.find(b=>b.id!==own&&b.max[1]>y+BODY.ceiling&&b.min[1]<y+BODY.height&&near(b,x,z,r));
   if(b)return b.id;
  }
  return null;
 };
 const land=(level,p,dir)=>{for(let d=0;d<=1;d+=.05){const k=index(p[0]+dir[0]*d,p[2]+dir[1]*d);if(k<0)continue;if(level.label[k]>=0)return {k,node:level.names[level.label[k]]};if(level.gate.has(k))return {k,node:level.gate.get(k)}}return null};
 const stairs=[];
 for(const row of live){
  const id=strip(row.id),flight=/^flight(\d+)$/.exec(id),ramp=/^(entrance_ramp|ramp_.+)$/.test(id);
  if(!flight&&!ramp)continue;
  const s=slope(row,back),blocked=clear(s,id),down=s.dir.map(v=>-v),f=flight?Number(flight[1]):0;
  const top=land(levels[flight?f+1:0],s.high,s.dir),foot=flight?land(levels[f],s.low,down):null;
  const name=flight?'stair_'+f:id;
  if(blocked){problems.push((flight?'Stair ':'Ramp ')+id+' is blocked by '+blocked);continue}
  if(!top||flight&&!foot){problems.push((flight?'Stair ':'Ramp ')+id+' does not meet open floor');continue}
  if(ramp){
   const x=s.low[0]+down[0]*.4,z=s.low[2]+down[1]*.4,b=boxes.find(b=>b.max[1]>BODY.step&&b.min[1]<BODY.height&&near(b,x,z,r));
   if(b){problems.push('Ramp '+id+' ends against '+b.id);continue}
  }
  const via={kind:flight?'stair':'ramp',piece:row.id,s,top,foot,floor:f};
  link(flight?foot.node:'outside',top.node,via);
  stairs.push({id:name,kind:via.kind,piece:row.id,from:flight?foot.node:'outside',to:top.node});
 }
 // Shortest chain of rooms from outside, then real waypoints along it.
 const came=new Map([['outside',null]]),queue=['outside'];
 for(const at of queue)for(const l of nodes.get(at).links)if(!came.has(l.to)){came.set(l.to,{at,via:l.via});queue.push(l.to)}
 const walk=(f,a,b)=>{
  const g=levels[f],path=g.grid.route([a%nx,Math.floor(a/nx)],[b%nx,Math.floor(b/nx)],nx*nz);
  if(!path)throw Error('Room graph and floor grid disagree');
  const keep=path.filter((p,i)=>i===0||i===path.length-1||(p[0]-path[i-1][0])!==(path[i+1][0]-p[0])||(p[1]-path[i-1][1])!==(path[i+1][1]-p[1]));
  return keep.map(([i,j])=>world(lo[0]+(i+.5)*cell,g.y,lo[1]+(j+.5)*cell));
 };
 for(const room of rooms){
  room.reachable=came.has(room.id);
  if(!room.reachable){problems.push('Room '+room.id+' has no way out');delete room.heart;continue}
  const chain=[],through=[];
  for(let at=room.id;came.get(at);at=came.get(at).at){through.unshift(at);if(came.get(at).via.kind!=='portal')chain.unshift({...came.get(at).via,up:came.get(at).at!==came.get(at).via.top.node})}
  const route=[];let floor=0,cellAt=null;
  for(const v of chain){
   const {s}=v,out=[s.low[0]-s.dir[0]*.4,s.low[2]-s.dir[1]*.4];
   if(v.kind==='ramp')route.push(world(out[0],0,out[1]),world(...s.low),world(...s.high));
   else if(v.up){route.push(...walk(floor,cellAt,v.foot.k),world(...s.low),world(...s.high));floor=v.floor+1}
   else{route.push(...walk(floor,cellAt,v.top.k),world(...s.high),world(...s.low));floor=v.floor}
   cellAt=v.kind==='ramp'||v.up?v.top.k:v.foot.k;
  }
  route.push(...walk(floor,cellAt,room.heart));
  room.through=through;room.route=route;delete room.heart;
 }
 // Whether a body can walk from outside to each requested point.
 const access=new Map(reach.map(({id,floor,at})=>{
  const {label,gate,names}=levels[floor],k=index(...at),node=k<0?null:label[k]>=0?names[label[k]]:gate.get(k);
  return [id,!!node&&came.has(node)];
 }));
 return {...(reach.length?{access}:{}),version:1,kind:'mazat-room-plan',body:BODY,rooms,
  portals:portals.map(({id,kind,floor,pieces})=>({id,kind,floor,pieces,connects:nodes.get(id).links.map(l=>l.to)})),
  stairs,pockets:levels.map(l=>l.pockets),problems};
}
// Rooms that keep a way out after the named pieces are lost and the support
// graph has settled. Uses the same collapse rule as the live runtime.
export function roomsAfterLoss(kit,options,lost){
 const main=kit.sections?.[0]?.kit??kit,graph=validateSupport(main.manifest,main.profile),health=initialHealth(graph,main.manifest.damagedAt);
 for(const id of lost){if(!health.has(id))throw Error('Unknown piece '+id);health.set(id,0)}
 const {broken}=collapse(graph,health,main.manifest.damagedAt),gone=broken.map(b=>b.id),rows=[...main.rows];
 // Fixtures and services fall when every piece that carries them is gone.
 for(const {kit:part,links} of kit.sections?.slice(1)??[]){
  const own=validateSupport(part.manifest,part.profile),left=initialHealth(own,part.manifest.damagedAt),held=new Map();
  for(const l of links)held.set(l.id,held.get(l.id)||health.get(l.source)>0);
  for(const [id,ok] of held)if(!ok){left.set(id,0);gone.push(id)}
  gone.push(...collapse(own,left,part.manifest.damagedAt).broken.map(b=>b.id));
  for(const [id,h] of left)health.set(id,h);rows.push(...part.rows);
 }
 return {collapsed:gone,plan:roomPlan(rows,options,{standing:id=>health.get(id)>0})};
}
