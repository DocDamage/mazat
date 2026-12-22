import {routeRows} from './town-repairs.js';
import {planner} from './plan.js';
import {ROADS,ROAD_SIDES,CROSSING_KINDS,CROSSING_ROADS} from './road-catalog.js';
// Roads, lanes, footpaths and boardwalks that follow a drawn centre line, and
// intersections they snap onto. Each layer (asphalt, curbs, sidewalks, paint)
// is cut into convex slabs with mitred ends, so bends close without gaps or
// overlapping surfaces. Slabs stand on the ground and break like any module.
export {ROADS,ROAD_SIDES,CROSSING_KINDS,CROSSING_ROADS};
const BUDGET=96,EPS=1e-6;
const ASPHALT='#3e4045',CONCRETE='#bdb8ad',CURB='#a29d93',BRICK='#a65a42',GRAVEL='#a39a88',YELLOW='#e3b333',WHITE='#eeece4',DECK='#9c7a55',POST='#6f5a45';
// Layers as lateral ranges [from,to] across the centre line (left is +), with
// a height range and a look. Paint sits 6 mm proud of the asphalt.
function spec(type,sides='both'){
 const L=sides==='both'||sides==='left',R=sides==='both'||sides==='right';
 const walk=(w,colour,material)=>{const out=[];if(L)out.push(['curbL',[w.a,w.a+.15],[0,.25],'stone',CURB],['walkL',[w.a+.15,w.a+.15+w.w],[0,.24],material,colour]);if(R)out.push(['curbR',[-w.a-.15,-w.a],[0,.25],'stone',CURB],['walkR',[-w.a-.15-w.w,-w.a-.15],[0,.24],material,colour]);return out};
 const paint=(id,at,w,c)=>[id,[at-w/2,at+w/2],[.086,.106],'plastic',c,'paint'];
 switch(type){
  case 'street':return {half:3.2,layers:[['road',[-3.2,3.2],[0,.1],'asphalt',ASPHALT],...walk({a:3.2,w:1.8},CONCRETE,'concrete')]};
  case 'main_street':return {half:5.8,layers:[['road',[-5.8,5.8],[0,.1],'asphalt',ASPHALT],...walk({a:5.8,w:3.2},BRICK,'brick'),paint('lineA',.11,.1,YELLOW),paint('lineB',-.11,.1,YELLOW),paint('parkL',3.4,.12,WHITE),paint('parkR',-3.4,.12,WHITE)]};
  case 'country_road':return {half:3.3,layers:[['road',[-3.3,3.3],[0,.1],'asphalt',ASPHALT],['shoulderL',[3.3,4.4],[0,.08],'stone',GRAVEL],['shoulderR',[-4.4,-3.3],[0,.08],'stone',GRAVEL],paint('centre',0,.12,YELLOW),paint('edgeL',3.1,.12,WHITE),paint('edgeR',-3.1,.12,WHITE)]};
  case 'gravel_lane':return {half:1.8,layers:[['lane',[-1.8,1.8],[0,.08],'stone',GRAVEL]]};
  case 'footpath':return {half:.9,layers:[['path',[-.9,.9],[0,.1],'concrete',CONCRETE]]};
  case 'boardwalk':return {half:1.3,boardwalk:true,layers:[['deck',[-1.3,1.3],[.6,.7],'wood',DECK]]};
 }
 throw Error('Unknown road');
}
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]],len=v=>Math.hypot(v[0],v[1]),unit=v=>{const l=len(v);return [v[0]/l,v[1]/l]};
const left=d=>[-d[1],d[0]];
// A point may carry a third value: its height above the placement, so roads
// can follow the ground. Slabs between points slope to match.
export function validatePath(path){
 if(!Array.isArray(path)||path.length<2||path.length>16||path.some(p=>!Array.isArray(p)||p.length!==2&&p.length!==3||!p.every(v=>Number.isFinite(v)&&Math.abs(v)<=60)||p.length===3&&Math.abs(p[2])>30))throw Error('Draw a road of 2–16 points within 60 m of its centre');
 for(let i=0;i<path.length-1;i++){const a=path[i],b=path[i+1];if(Math.abs((b[2]??0)-(a[2]??0))>.25*len(sub(b,a)))throw Error('Road slopes are limited to 25%')}
 for(let i=0;i<path.length-1;i++)if(len(sub(path[i+1],path[i]))<1)throw Error('Road points must be at least 1 m apart');
 for(let i=1;i<path.length-1;i++){
  const a=unit(sub(path[i],path[i-1])),b=unit(sub(path[i+1],path[i]));
  if(a[0]*b[0]+a[1]*b[1]<Math.cos(100*Math.PI/180))throw Error('Road bends are limited to 100°');
 }
}
// Offset point of vertex k at lateral distance d, mitred between its segments.
// A path whose last point repeats its first is a closed loop (a lake shore):
// its first and last vertices are mitred like any other bend.
function offsetter(path){
 const dirs=path.slice(1).map((p,i)=>unit(sub(p,path[i]))),normals=dirs.map(left),loop=path.length>3&&len(sub(path[0],path.at(-1)))<EPS;
 const mitre=(p,a,b,d)=>{const m=unit([a[0]+b[0],a[1]+b[1]]),s=d/(m[0]*b[0]+m[1]*b[1]);return [p[0]+m[0]*s,p[1]+m[1]*s]};
 return (k,d)=>{
  const p=path[k];
  if(loop&&(k===0||k===path.length-1))return mitre(p,normals.at(-1),normals[0],d);
  if(k===0)return [p[0]+normals[0][0]*d,p[1]+normals[0][1]*d];
  if(k===path.length-1){const n=normals.at(-1);return [p[0]+n[0]*d,p[1]+n[1]*d]}
  return mitre(p,normals[k-1],normals[k],d);
 };
}
const convex=pts=>{let sign=0;for(let i=0;i<pts.length;i++){const a=pts[i],b=pts[(i+1)%pts.length],c=pts[(i+2)%pts.length],x=(b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);if(Math.abs(x)<1e-9)continue;if(sign&&Math.sign(x)!==sign)return false;sign=Math.sign(x)}return true};
// Split long segments so pieces break up at a believable size.
function chunked(path,max){
 const out=[path[0]];
 for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i],n=Math.max(1,Math.ceil(len(sub(b,a))/max));for(let k=1;k<=n;k++)out.push([a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n,...(a.length>2||b.length>2?[(a[2]??0)+((b[2]??0)-(a[2]??0))*k/n]:[])])}
 return out;
}
function builder(s){
 const {rows,box}=planner({...s,size:'standard'});
 // lift: optional height of each outline point; the slab keeps its thickness.
 const slab=(id,poly,y0,y1,supports,material,colour,lift=null)=>{
  const low=lift?Math.min(...lift):0,rise=lift?.map(v=>+(v-low).toFixed(4)),up=rise?Math.max(...rise):0;
  if(!convex(poly))throw Error('A bend is too tight for this road: leave about '+Math.ceil(reachOf(poly))+' m of straight road on each side of it, or soften it');
  const xs=poly.map(p=>p[0]),zs=poly.map(p=>p[1]),cx=(Math.min(...xs)+Math.max(...xs))/2,cz=(Math.min(...zs)+Math.max(...zs))/2;
  const size=[Math.max(.02,Math.max(...xs)-Math.min(...xs)),y1-y0+up,Math.max(.02,Math.max(...zs)-Math.min(...zs))];
  box(id,[cx,low+(y0+y1+up)/2,cz],size,supports,material,'plain',[0,0,0,1],'prism');
  const row=rows.at(-1);row.points=poly.map(([x,z])=>[+(x-cx).toFixed(5),+(z-cz).toFixed(5)]);if(up>1e-4)row.lift=rise;
  row.colors={mat_ext:colour,mat_int:colour,mat_trim:colour};return id;
 };
 return {rows,box,slab};
}
// Lay every layer of a road spec along a path. Returns ids of the ground slabs.
function lay(b,prefix,path,sp,{crossing=false,boardwalk=false}={}){
 const off=offsetter(path),base=[];
 for(let i=0;i<path.length-1;i++){
  const tag=prefix+i+'_',ground=new Map();
  for(const [name,[d0,d1],[y0,y1],material,colour,kind] of sp.layers){
   const poly=[off(i,d0),off(i+1,d0),off(i+1,d1),off(i,d1)],h0=path[i][2]??0,h1=path[i+1][2]??0,lift=h0||h1?[h0,h1,h1,h0]:null;
   if(kind==='paint'){if(!crossing)b.slab(tag+name,poly,y0,y1,[ground.get('road')],material,colour,lift);continue}
   ground.set(name,b.slab(tag+name,poly,y0,y1,[],material,colour,lift));base.push(tag+name);
   if(kind==='water'||kind==='ground')b.rows.at(-1).surface=kind;
  }
  if(boardwalk){
   // Posts at both edges of each span's start carry the deck and the rails.
   const deck=ground.get('deck'),row=b.rows.find(r=>r.id===deck),posts=[];
   for(const k of [0,1])for(const d of [-sp.half+.15,sp.half-.15]){
    const p=off(i+k,d),id=prefix+'post'+(i+k)+(d>0?'L':'R');
    if(!b.rows.some(r=>r.id===id)){b.box(id,[p[0],.3,p[1]],[.2,.6,.2],[],'wood','plain',[0,0,0,1],'round');b.rows.at(-1).colors={mat_ext:POST,mat_int:POST,mat_trim:POST}}
    posts.push(id);
   }
   row.supports=posts;
   for(const d of [-sp.half+.08,sp.half-.08]){
    const side=d>0?'L':'R',a=off(i,d),c=off(i+1,d),ra=tag+'rail'+side;
    const railPost=(id,p)=>{b.box(id,[p[0],1.18,p[1]],[.09,.96,.09],[deck],'wood','plain',[0,0,0,1],'round');b.rows.at(-1).colors={mat_ext:DECK,mat_int:DECK,mat_trim:DECK};return id};
    const p0=railPost(tag+'rp'+side,a);if(i===path.length-2)railPost(tag+'rpEnd'+side,c);
    const dx=c[0]-a[0],dz=c[1]-a[1],l=Math.hypot(dx,dz),q=[0,Math.sin(-Math.atan2(dz,dx)/2),0,Math.cos(-Math.atan2(dz,dx)/2)];
    b.box(ra,[(a[0]+c[0])/2,1.62,(a[1]+c[1])/2],[l,.08,.1],[p0,deck],'wood','plain',q);b.rows.at(-1).colors={mat_ext:DECK,mat_int:shade(DECK,.9),mat_trim:shade(DECK,.8)};
   }
  }
 }
 return base;
}
const reachOf=poly=>Math.max(...poly.map(p=>Math.hypot(p[0]-poly[0][0],p[1]-poly[0][1])))/2;
const shade=(hex,k)=>'#'+[1,3,5].map(i=>Math.max(0,Math.min(255,Math.round(parseInt(hex.slice(i,i+2),16)*k))).toString(16).padStart(2,'0')).join('');
// Where a drawn road should end to meet an intersection's arm.
// Half the full width of a road, sidewalks included: the straight run a bend needs.
export function roadReach(type,sides='both'){return type==='intersection'?0:outerEdge(spec(type,sides))}
export function crossingReach(road){const sp=spec(road,'both');return outerEdge(sp)+2.5}
function outerEdge(sp){return Math.max(sp.half,...sp.layers.filter(l=>l[5]!=='paint').flatMap(l=>l[1].map(Math.abs)))}
function intersection(s,o){
 const b=builder(s),sp=spec(o.road,'both'),S=sp.half*2,h=sp.half,outer=outerEdge(sp),reach=outer+2.5;
 b.slab('centre',[[-h,-h],[h,-h],[h,h],[-h,h]],0,.1,[],'asphalt',ASPHALT);
 const arms=o.kind==='tee'?[[1,0],[-1,0],[0,-1]]:[[1,0],[-1,0],[0,1],[0,-1]];
 const inner=sp.layers.filter(l=>l[5]!=='paint'&&Math.abs(l[1][0])<h+EPS&&Math.abs(l[1][1])<h+EPS);
 const edge=sp.layers.filter(l=>l[5]!=='paint'&&l[1][0]>=h-EPS).sort((a,c)=>a[1][0]-c[1][0]);
 const sideLayers=sp.layers.filter(l=>l[5]!=='paint'&&!inner.includes(l));
 for(const [k,d] of arms.entries()){
  // Asphalt starts at the centre square; kerbs and sidewalks start past the corners.
  lay(b,'arm'+k+'_',[[d[0]*h,d[1]*h],[d[0]*reach,d[1]*reach]],{...sp,layers:inner},{crossing:true});
  if(sideLayers.length)lay(b,'side'+k+'_',[[d[0]*outer,d[1]*outer],[d[0]*reach,d[1]*reach]],{...sp,layers:sideLayers},{crossing:true});
  if(!o.crosswalks)continue;
  // Zebra stripes on narrow roads, two transverse bars on wide ones.
  const road='arm'+k+'_0_road',mid=(outer+reach)/2,along=d,across=left(d);
  const put=(id,a0,a1,c0,c1)=>b.slab(id,[0,1,2,3].map(i=>{const a=[a0,a1,a1,a0][i],c=[c0,c0,c1,c1][i];return [along[0]*a+across[0]*c,along[1]*a+across[1]*c]}),.086,.106,[road],'plastic',WHITE);
  if(S<=8){const n=Math.floor(S/.9);for(let j=0;j<n;j++){const c=-h+S*(j+.5)/n;put('zebra'+k+'_'+j,mid-1,mid+1,c-.22,c+.22)}}
  else for(const j of [0,1])put('bar'+k+'_'+j,mid+(j?.9:-.9)-.1,mid+(j?.9:-.9)+.1,-h+.1,h-.1);
 }
 // Corner squares: each layer is an L-shaped band around the asphalt corner,
 // or a straight band where a tee's closed side runs past.
 const rect=(id,x0,x1,z0,z1,y0,y1,material,colour)=>{if(x1-x0>EPS&&z1-z0>EPS)b.slab(id,[[x0,z0],[x1,z0],[x1,z1],[x0,z1]],y0,y1,[],material,colour)};
 for(const [cx,cz] of [[1,1],[-1,1],[-1,-1],[1,-1]]){
  const tag='corner'+(cx>0?'E':'W')+(cz>0?'S':'N')+'_',closed=o.kind==='tee'&&cz>0;
  const put=(id,x0,x1,z0,z1,l)=>{const xs=[cx*x0,cx*x1].sort((a,c)=>a-c),zs=[cz*z0,cz*z1].sort((a,c)=>a-c);rect(tag+id,xs[0],xs[1],zs[0],zs[1],l[2][0],l[2][1],l[3],l[4])};
  for(const l of edge){
   const [d0,d1]=l[1];
   if(closed)put(l[0],h,outer,d0,d1,l);
   else{put(l[0]+'a',d0,d1,d0,outer,l);put(l[0]+'b',d1,outer,d0,d1,l)}
  }
 }
 if(o.kind==='tee')for(const l of edge)rect('closed_'+l[0],-h,h,l[1][0],l[1][1],l[2][0],l[2][1],l[3],l[4]);
 return b.rows;
}
// Shared with water: lay any set of layers along a path (open, or closed when
// its last point repeats the first) in pieces that fit one live section.
export function stripPlan(s,path,layers,{pieces=[12,16,24,36,60],extra=null}={}){
 for(const max of pieces){
  const b=builder(s);
  lay(b,'s',chunked(path,max),{half:0,layers});
  if(extra)extra(b);
  if(b.rows.length<=BUDGET)return b.rows;
 }
 throw Error('Too long for one live section. Draw it in two parts.');
}
export {builder as slabBuilder};
export function roadPlan(s,options={}){
 if(!Object.hasOwn(ROADS,s.type))throw Error('Unknown road');
 if(s.type==='intersection'){
  const o={road:'street',kind:'cross',crosswalks:true,...options};
  if(!CROSSING_ROADS.includes(o.road)||!CROSSING_KINDS.includes(o.kind)||typeof o.crosswalks!=='boolean')throw Error('Invalid intersection options');
  return intersection(s,o);
 }
 const o={sides:'both',path:[[-6,0],[6,0]],...options};
 if(!ROAD_SIDES.includes(o.sides))throw Error('Invalid road sides');
 validatePath(o.path);
 const sp=spec(s.type,o.sides),boardwalk=!!sp.boardwalk;
 if(boardwalk&&o.path.some(p=>p[2]))throw Error('Boardwalks stay level: give their points no height');
 if(o.sections!==undefined)return routeRows(builder(s),s,o,sp);
 // Shorter pieces break up nicely; lengthen them until the road fits a section.
 for(const max of boardwalk?[3,4,5,6]:[12,16,24,36,60]){
  const b=builder(s);
  lay(b,'s',chunked(o.path,max),sp,{boardwalk});
  if(b.rows.length<=BUDGET)return b.rows;
 }
 throw Error('Road is too long for one live section. Draw it as two roads.');
}
