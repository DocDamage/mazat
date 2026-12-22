import {Vector3} from 'three';
import {NavigationGrid} from '../navigation.js';
import {motionPose} from './mechanisms.js';
import {frame,solids} from './skin/rooms.js';
import {STOREY} from './skin/openings.js';
import {interiorWalls} from './interior-walls.js';
// The free space of a planned building, in its squared (u,v) frame.
const WALL=.2,CELL=.1,HALF=.06;
export const hits=(a,b,eps=.005)=>a.min.every((v,i)=>v<b.max[i]-eps&&a.max[i]>b.min[i]+eps);
export const axes=(plan,options)=>{
 const c=Math.cos(plan.angle),s=Math.sin(plan.angle),[su,sv]=plan.shift;
 return {local:([x,z])=>[x*c+z*s-su,-x*s+z*c-sv],outline:([u,v])=>[(u+su)*c-(v+sv)*s,(u+su)*s+(v+sv)*c]};
};
// The quarter circle that a hinged leaf passes through.
export function doorArcs(rows,back){
 return rows.filter(r=>r.motion?.kind==='hinge').map(r=>{
  const p=new Vector3(...r.motion.pivot).applyQuaternion(back),points=[],y=r.center[1];
  for(let i=1;i<=12;i++){
   const q=motionPose(r.motion,r.center,r.rotation,i/12).position.applyQuaternion(back),l=Math.hypot(q.x-p.x,q.z-p.z),d=[(q.x-p.x)/l,(q.z-p.z)/l],reach=l+r.size[0]/2;
   for(let k=1;k<=10;k++)points.push([p.x+d[0]*reach*k/10,p.z+d[1]*reach*k/10]);
  }
  return {id:r.id,group:r.motion.group,points,low:y-r.size[1]/2+.05,high:y+r.size[1]/2-.05};
 });
}
export const arcMeets=(arc,b,pad=.02)=>b.min[1]<arc.high&&b.max[1]>arc.low&&arc.points.some(([u,v])=>u>b.min[0]-pad&&u<b.max[0]+pad&&v>b.min[2]-pad&&v<b.max[2]+pad);
export function checkArcs(rows,back){
 const arcs=doorArcs(rows,back);
 for(const [i,a] of arcs.entries())for(const b of arcs.slice(i+1))
  if(a.group!==b.group&&a.low<b.high&&b.low<a.high&&a.points.some(p=>b.points.some(q=>Math.hypot(p[0]-q[0],p[1]-q[1])<.09)))throw Error('Doors '+a.id+' and '+b.id+' swing into each other');
 for(const r of rows)if(!r.motion)for(const s of solids(r,back))for(const a of arcs)if(arcMeets(a,s))throw Error('Door '+a.id+' is blocked by '+r.id);
}
export function space(rows,options){
 const {plan,turn,back}=frame(options);
 if(plan.rects.length!==1)throw Error('Room uses need a single rectangular plan');
 const r=plan.rects[0],lo=[r.u[0]+WALL,r.v[0]+WALL],hi=[r.u[1]-WALL,r.v[1]-WALL],ax=axes(plan),arcs=doorArcs(rows,back);
 const walls=options.partitions?interiorWalls(options,plan,ax.local):[],nx=Math.round((hi[0]-lo[0])/CELL),nz=Math.round((hi[1]-lo[1])/CELL);
 const all=rows.filter(q=>!q.motion).flatMap(q=>solids(q,back).map(s=>({...s,row:q.id})));
 const leaves=rows.filter(q=>q.motion).map(q=>({...solids(q,back)[0],row:q.id})),levels=[];
 for(let f=0;f<options.floors;f++){
  const y=STOREY.foundation+STOREY.rise*f,mine=walls.filter(w=>w.floor===f);
  const boxes=all.filter(b=>b.max[1]>y-.3&&b.min[1]<y+STOREY.rise),grid=new NavigationGrid(nx,nz),block=new Uint8Array(nx*nz).fill(1);
  const point=k=>[lo[0]+(k%nx+.5)*CELL,lo[1]+(Math.floor(k/nx)+.5)*CELL];
  const ground=boxes.filter(b=>b.flat&&Math.abs(b.max[1]-y)<.05);
  for(let k=0;k<block.length;k++){
   const [u,v]=point(k);
   if(ground.some(b=>u>b.min[0]&&u<b.max[0]&&v>b.min[2]&&v<b.max[2]))block[k]=0;
   if(mine.some(w=>{const [a,c]=w.axis==='u'?[u,v]:[v,u];return Math.abs(c-w.line)<HALF&&a>w.low&&a<w.high}))block[k]=1;
  }
  grid.replace(block);
  const label=new Int16Array(nx*nz).fill(-1),regions=[];
  for(const list of grid.regions()){
   if(list.length*CELL*CELL<.75)continue;
   const mean=[0,1].map(i=>list.reduce((s,k)=>s+point(k)[i],0)/list.length);
   const heart=list.reduce((b,k)=>{const p=point(k),d=Math.hypot(p[0]-mean[0],p[1]-mean[1]);return d<b.d-1e-9?{p,d}:b},{d:Infinity}).p;
   for(const k of list)label[k]=regions.length;
   regions.push({index:regions.length,floor:f,area:list.length*CELL*CELL,mean,heart});
  }
  const at=(u,v)=>{const i=Math.floor((u-lo[0])/CELL+1e-6),j=Math.floor((v-lo[1])/CELL+1e-6);return i<0||j<0||i>=nx||j>=nz?-1:label[j*nx+i]};
  const face=(axis,c,dir,from,to,wall=null)=>({axis,at:c,dir,from,to,wall});
  const faces=[face('u',lo[1],1,lo[0],hi[0]),face('v',hi[0],-1,lo[1],hi[1]),face('u',hi[1],-1,lo[0],hi[0]),face('v',lo[0],1,lo[1],hi[1]),
   ...mine.flatMap(w=>[-1,1].map(d=>face(w.axis,w.line+d*HALF,d,w.low,w.high,w.id)))];
  // Keep the floor on both sides of every door and doorway open.
  const keep=[...leaves.filter(b=>b.min[1]<y+1&&b.max[1]>y+1),...boxes.filter(b=>/_part_.+_head$/.test(b.row))].map(b=>{
   const t=b.max[0]-b.min[0]<b.max[2]-b.min[2]?0:2,min=[...b.min],max=[...b.max];min[1]=y;max[1]=y+2;min[t]-=.8;max[t]+=.8;return {min,max};
  });
  levels.push({f,y,boxes:boxes.filter(b=>b.max[1]>y+.02),ground,walls:mine,faces,regions,at,keep,arcs:arcs.filter(a=>a.low<y+1&&a.high>y+1),glass:boxes.filter(b=>/glass/.test(b.row))});
 }
 return {plan,turn,back,lo,hi,levels,...ax};
}
// Place a box given along a wall face: t along it, n into the room.
export function onFace(face,t,n,y){
 const c=n.map(v=>face.at+face.dir*v).sort((a,b)=>a-b);
 return face.axis==='u'?{min:[t[0],y[0],c[0]],max:[t[1],y[1],c[1]]}:{min:[c[0],y[0],t[0]],max:[c[1],y[1],t[1]]};
}
export const facePoint=(face,t,n)=>face.axis==='u'?[t,face.at+face.dir*n]:[face.at+face.dir*n,t];
