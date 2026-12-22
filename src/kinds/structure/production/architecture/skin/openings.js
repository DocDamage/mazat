import {digest,isId} from './contract.js';
// Reviewed doors and windows. Every opening is addressed by one outline edge:
// `from` and `to` are metres from the edge's first vertex, `bottom` and `top`
// are metres above that storey's finished floor. `hinge` names the end of the
// opening, `from` or `to`, that carries a single door's hinges. Doorways wider
// than one leaf get a pair that opens together.
export const STOREY={rise:2.8,slab:.16,foundation:.3};
export const OPENING={max:48,corner:.25,pier:.2,top:2.4,sill:.1,window:[.3,3.2],door:[.8,2.4],leaf:1.2,doorHeight:1.9,windowHeight:.3};
const EPS=1e-6,CELLS=250000;
const round=n=>Math.round(n*1000)/1000+0;
const signed=p=>p.reduce((s,[x,z],i)=>s+x*p[(i+1)%p.length][1]-z*p[(i+1)%p.length][0],0)/2;
function edges(ring){
 const turn=signed(ring)<0?-1:1;
 return ring.map((a,i)=>{
  const b=ring[(i+1)%ring.length],length=Math.hypot(b[0]-a[0],b[1]-a[1]),d=[(b[0]-a[0])/length,(b[1]-a[1])/length];
  return {a,d,length,out:[d[1]*turn,-d[0]*turn]};
 });
}
// Uncovered rectangles in one flat facade. The grid follows the real vertices,
// so box-built walls are measured exactly instead of being sampled.
function holes(faces){
 const ts=[...new Set(faces.flat().map(p=>round(p[0])))].sort((a,b)=>a-b),ys=[...new Set(faces.flat().map(p=>round(p[1])))].sort((a,b)=>a-b);
 const nt=ts.length-1,ny=ys.length-1;
 if(nt<1||ny<1)return [];
 if(nt*ny>CELLS)return null;
 const full=new Uint8Array(nt*ny),first=(list,v)=>{let lo=0,hi=list.length;while(lo<hi){const m=lo+hi>>1;if(list[m]<v-EPS)lo=m+1;else hi=m}return lo};
 for(const [p,q,r] of faces){
  const area=(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
  if(Math.abs(area)<1e-9)continue;
  const s=Math.sign(area),side=(a,b,x,y)=>s*((b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0]))>=-1e-7;
  const i1=first(ts,round(Math.max(p[0],q[0],r[0]))),j1=first(ys,round(Math.max(p[1],q[1],r[1])));
  for(let j=first(ys,round(Math.min(p[1],q[1],r[1])));j<j1;j++)for(let i=first(ts,round(Math.min(p[0],q[0],r[0])));i<i1;i++){
   const x=(ts[i]+ts[i+1])/2,y=(ys[j]+ys[j+1])/2;
   if(side(p,q,x,y)&&side(q,r,x,y)&&side(r,p,x,y))full[j*nt+i]=1;
  }
 }
 const found=[];
 for(let start=0;start<full.length;start++){
  if(full[start])continue;
  const stack=[start];full[start]=1;
  let area=0,i0=nt,i1=0,j0=ny,j1=0;
  while(stack.length){
   const k=stack.pop(),i=k%nt,j=(k-i)/nt;
   area+=(ts[i+1]-ts[i])*(ys[j+1]-ys[j]);
   i0=Math.min(i0,i);i1=Math.max(i1,i+1);j0=Math.min(j0,j);j1=Math.max(j1,j+1);
   for(const [n,ok] of [[k-1,i>0],[k+1,i<nt-1],[k-nt,j>0],[k+nt,j<ny-1]])if(ok&&!full[n]){full[n]=1;stack.push(n)}
  }
  // Regions reaching a side or the top are outside the wall, not openings.
  if(i0===0||i1===nt||j1===ny)continue;
  const from=ts[i0],to=ts[i1],bottom=ys[j0],top=ys[j1];
  if(to-from<.3||to-from>4||top-bottom<.3||top-bottom>3.2)continue;
  found.push({from,to,bottom,top,open:j0===0,rectangular:area>=.98*(to-from)*(top-bottom)});
 }
 return found.sort((a,b)=>a.bottom-b.bottom||a.from-b.from);
}
// Read openings from the facade that stands on each outline edge. `ring` is in
// source XZ metres and `floor` is the source height of the base.
export function inferOpenings(triangles,ring,floor){
 const openings=[],notes=[];
 for(const [index,e] of edges(ring).entries()){
  const planes=new Map();
  for(const [a,b,c] of triangles){
   const ux=b.x-a.x,uy=b.y-a.y,uz=b.z-a.z,vx=c.x-a.x,vy=c.y-a.y,vz=c.z-a.z;
   const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,l=Math.hypot(nx,ny,nz);
   if(l<1e-9||Math.abs(ny)>.04*l||(nx*e.out[0]+nz*e.out[1])<.99*l)continue;
   const face=[a,b,c].map(p=>{const x=p.x-e.a[0],z=p.z-e.a[1];return [x*e.d[0]+z*e.d[1],p.y-floor,x*e.out[0]+z*e.out[1]]});
   const depth=(face[0][2]+face[1][2]+face[2][2])/3;
   if(Math.abs(depth)>.6||Math.max(...face.map(p=>p[0]))<-EPS||Math.min(...face.map(p=>p[0]))>e.length+EPS)continue;
   const key=Math.round(depth*50);
   if(!planes.has(key))planes.set(key,{key,area:0,faces:[]});
   const plane=planes.get(key);plane.area+=l/2;plane.faces.push(face);
  }
  const main=[...planes.values()].sort((a,b)=>b.area-a.area||b.key-a.key)[0];
  if(!main)continue;
  // Thin siding relief shares the facade. Glass, leaves and frames sit deeper.
  const list=holes([...planes.values()].filter(p=>Math.abs(p.key-main.key)<=1).flatMap(p=>p.faces));
  if(!list){notes.push('Facade '+index+' is too detailed to trace. Enter its openings by hand.');continue}
  const at=t=>[round(e.a[0]+e.d[0]*t),round(e.a[1]+e.d[1]*t)];
  for(const h of list)openings.push({normal:e.out.map(round),from:at(h.from),to:at(h.to),bottom:h.bottom,top:h.top,open:h.open,rectangular:h.rectangular});
 }
 if(openings.some(o=>!o.rectangular))notes.push('Shaped openings were measured by their bounding rectangle.');
 return {openings,notes};
}
// Turn traced openings into editable rows on the reviewed outline. Nothing is
// clamped to fit; validation names any row the reviewer has to correct.
export function draftOpenings(scan,review){
 const rows=[],unplaced=[],list=edges(review.outline),[ox,oy,oz]=review.origin;
 const base=scan.bounds[0][1];
 for(const o of scan.openings??[]){
  const p=[o.from[0]-ox,o.from[1]-oz],q=[o.to[0]-ox,o.to[1]-oz];
  let best=null;
  for(const [edge,e] of list.entries()){
   if(e.out[0]*o.normal[0]+e.out[1]*o.normal[1]<.99)continue;
   const s=[p,q].map(v=>[(v[0]-e.a[0])*e.d[0]+(v[1]-e.a[1])*e.d[1],Math.abs((v[0]-e.a[0])*e.out[0]+(v[1]-e.a[1])*e.out[1])]);
   const from=Math.min(s[0][0],s[1][0]),to=Math.max(s[0][0],s[1][0]),gap=Math.max(s[0][1],s[1][1]);
   if(gap>.35||from<-EPS||to>e.length+EPS||best&&best.gap<=gap)continue;
   best={edge,from,to,gap};
  }
  if(!best){unplaced.push(o);continue}
  const y0=o.bottom+base-oy,y1=o.top+base-oy;
  const floor=Math.max(0,Math.min(review.floors-1,Math.floor(((y0+y1)/2-STOREY.foundation)/STOREY.rise)));
  const zero=STOREY.foundation+STOREY.rise*floor;
  const door=floor===0&&y1-y0>=1.8&&(o.open||y0-zero<=.15);
  rows.push({edge:best.edge,floor,kind:door?'door':'window',from:round(best.from),to:round(best.to),
   bottom:door?0:round(y0-zero),top:round(y1-zero),...(door&&best.to-best.from<=OPENING.leaf+EPS?{hinge:'from'}:{})});
 }
 rows.sort((a,b)=>a.floor-b.floor||a.edge-b.edge||a.from-b.from);
 const count=new Map();
 return {unplaced,openings:rows.map(r=>{
  const key='e'+r.edge+'_f'+r.floor+'_',n=count.get(key)??0;count.set(key,n+1);
  return {id:key+n,...r};
 })};
}
export function validateOpenings(openings,outline,floors,front){
 if(!Array.isArray(openings)||!openings.length||openings.length>OPENING.max)throw Error('List 1–'+OPENING.max+' reviewed openings');
 const list=edges(outline),ids=new Set(),groups=new Map();
 for(const o of openings){
  const fail=m=>{throw Error('Opening '+(o?.id??'?')+': '+m)};
  if(!isId(o?.id)||o.id.length>16||ids.has(o.id))fail('use a unique ID of up to 16 characters');
  ids.add(o.id);
  if(!Number.isInteger(o.edge)||!list[o.edge])fail('unknown outline edge');
  if(!Number.isInteger(o.floor)||o.floor<0||o.floor>=floors)fail('unknown floor');
  if(![o.from,o.to,o.bottom,o.top].every(Number.isFinite))fail('needs finite measurements');
  const door=o.kind==='door',width=o.to-o.from,height=o.top-o.bottom;
  if(!door&&o.kind!=='window')fail('must be a door or a window');
  const [low,high]=OPENING[o.kind];
  if(width<low-EPS||width>high+EPS)fail(o.kind+' width must be '+low+'–'+high+' m');
  if(o.top>OPENING.top+EPS)fail('needs its top at or below '+OPENING.top+' m to leave a lintel');
  if(o.from<OPENING.corner-EPS||o.to>list[o.edge].length-OPENING.corner+EPS)fail('is within '+OPENING.corner+' m of a corner');
  if(door){
   if(o.floor!==0)fail('upper doors need a balcony, which is not supported');
   if(Math.abs(o.bottom)>EPS)fail('doors start at the floor');
   if(height<OPENING.doorHeight-EPS)fail('door is below '+OPENING.doorHeight+' m high');
   if(width>OPENING.leaf+EPS){if(o.hinge!==undefined)fail('is wide enough for paired leaves, so remove its hinge')}
   else if(!['from','to'].includes(o.hinge))fail('choose hinge "from" or "to"');
  }else{
   if(o.hinge!==undefined)fail('windows have no hinge');
   if(o.bottom<OPENING.sill-EPS)fail('window needs a sill of at least '+OPENING.sill+' m');
   if(height<OPENING.windowHeight-EPS)fail('window is too low');
  }
  const key=o.floor+'/'+o.edge;
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(o);
 }
 for(const group of groups.values()){
  group.sort((a,b)=>a.from-b.from);
  for(let i=1;i<group.length;i++)if(group[i].from-group[i-1].to<OPENING.pier-EPS)
   throw Error('Openings '+group[i-1].id+' and '+group[i].id+' overlap or leave less than '+OPENING.pier+' m of wall');
 }
 if(!openings.some(o=>o.kind==='door'&&(front==null||o.edge===front)))throw Error('The front edge needs a door');
 return openings;
}
// Compare what was traced with what was approved. The revision covers both, so
// changing the source, outline or any opening makes an earlier sign-off stale.
export async function openingOverlay(scan,review){
 const {openings:traced,unplaced}=draftOpenings(scan,review),left=new Set(traced),rows=[];
 const shared=(a,b)=>Math.max(0,Math.min(a.to,b.to)-Math.max(a.from,b.from))*Math.max(0,Math.min(a.top,b.top)-Math.max(a.bottom,b.bottom));
 for(const o of review.openings??[]){
  let match=null,best=0;
  for(const t of left)if(t.edge===o.edge&&t.floor===o.floor&&shared(o,t)>best){best=shared(o,t);match=t}
  if(match)left.delete(match);
  const change=match&&['from','to','bottom','top'].map(k=>round(o[k]-match[k]));
  const status=!match?'added':match.kind!==o.kind?'retyped':change.some(x=>Math.abs(x)>.01)?'moved':'kept';
  rows.push({id:o.id,status,traced:match,approved:o,change});
 }
 const removed=[...left];
 const revision=await digest({source:scan.source.sha256,outline:review.outline,origin:review.origin,floors:review.floors,rows,removed,unplaced});
 return {revision,rows,removed,unplaced};
}
