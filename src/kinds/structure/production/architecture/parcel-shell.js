// An alternative to the gridded wing fitter for narrow mapped buildings.
// Coordinates are distances along the bearing wall and inwards across the parcel.
import {ShapeUtils,Vector2,Quaternion,Vector3} from 'three';
import {planner} from './plan.js';
const sum=(a,b)=>[a[0]+b[0],a[1]+b[1]],neg=a=>[-a[0],-a[1]],sub=(a,b)=>sum(a,neg(b));
const mul=(a,t)=>[a[0]*t,a[1]*t],dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
const len=a=>Math.hypot(...a),unit=a=>mul(a,1/len(a));
const area=p=>Math.abs(ShapeUtils.area(p.map(q=>new Vector2(...q))));
function cut(poly,axis,limit,sign){
 const result=[];
 for(const [i,a] of poly.entries()){
  const b=poly[(i+1)%poly.length],u=sign*(a[axis]-limit),v=sign*(b[axis]-limit);
  if(u>=-1e-7)result.push(a);
  if(u*v<0&&Math.abs(u)>1e-7&&Math.abs(v)>1e-7)result.push(sum(a,mul(sub(b,a),u/(u-v))));
 }
 return result.length>=3&&area(result)>1e-5?result:[];
}
// Merge adjoining clipped triangles only when their convex hull has the
// same area. This keeps each structural panel attached to a wall.
function panels(pieces){
 const result=pieces.filter(p=>p.length);
 const half=pts=>{
  const stack=[];
  for(const p of pts){
   while(stack.length>1){
    const [a,b]=sub(stack.at(-1),stack.at(-2)),[x,z]=sub(p,stack.at(-2));
    if(a*z-b*x>1e-7)break;
    stack.pop();
   }
   stack.push(p);
  }
  return stack.slice(0,-1);
 };
 for(let i=0;i<result.length;i++)for(let j=i+1;j<result.length;j++){
  const pts=result[i].concat(result[j]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  const hull=half(pts).concat(half(pts.reverse()));
  if(hull.length>12||Math.abs(area(hull)-area(result[i])-area(result[j]))>1e-6)continue;
  result[i]=hull;result.splice(j,1);j=i;
 }
 return result;
}
function inward(poly,t){
 const n=poly.length,sign=Math.sign(ShapeUtils.area(poly.map(v=>new Vector2(...v))));
 const normals=poly.map((a,i)=>{
  const [x,z]=unit(sub(poly[(i+1)%n],a));return [-z*sign,x*sign];
 });
 return poly.map((p,i)=>{
  const a=normals[(i+n-1)%n],b=normals[i],k=1+dot(a,b);
  if(k<.1)throw Error('Acute parcel corner');
  return sum(p,mul(sum(a,b),t/k));
 });
}
const layouts={
 retail_wing:{origin:1,end:2,front:0,span:2.025},
 retail_strip:{origin:2,end:1,front:2,span:1.581},
 courtyard_house:{origin:0,end:7,front:0,span:2.385}
};
export function parcelPlan(s,o){
 const layout=layouts[o.parcel];
 if(!layout||o.floors>2||o.skin||o.artPass)throw Error('Select a supported mapped parcel');
 const {origin,end,front,span}=layout,anchor=o.outline[origin];
 const u=unit(sub(o.outline[end],anchor)),v=[u[1],-u[0]];
 const local=o.outline.map(p=>[dot(sub(p,anchor),u),dot(sub(p,anchor),v)]);
 const world=([a,b])=>sum(anchor,sum(mul(u,a),mul(v,b)));
 const triangles=ShapeUtils.triangulateShape(local.map(p=>new Vector2(...p)),[]).map(t=>t.map(i=>local[i]));
 if(Math.abs(triangles.reduce((a,p)=>a+area(p),0)-area(local))>.0001)throw Error('Parcel triangulation lost area');
 const {rows,box}=planner({...s,size:'standard'}),planes=new Map();
 // Require positive bearing area between convex outlines. Adjacent panels that
 // merely touch along an edge are not parallel load paths.
 function contact(a,b){
  for(const ring of [a,b])for(const [i,p]of ring.entries()){
   const [x,z]=sub(ring[(i+1)%ring.length],p),axis=[z,-x];
   const left=a.map(v=>dot(v,axis)),right=b.map(v=>dot(v,axis));
   if(Math.min(Math.max(...left),Math.max(...right))-Math.max(Math.min(...left),Math.min(...right))<1e-7)return false;
  }
  return true;
 }
 const yaw=a=>new Quaternion().setFromAxisAngle(new Vector3(0,1,0),a);
 const frame=yaw(-Math.atan2(u[1],u[0]));
 function slab(id,poly,y,h,supports,material,heights=null){
  const ring=poly.map(world),xs=ring.map(q=>q[0]),zs=ring.map(q=>q[1]);
  const a=Math.min(...xs),b=Math.max(...xs),c=Math.min(...zs),d=Math.max(...zs);
  const center=[(a+b)/2,(c+d)/2],rise=heights?Math.max(...heights):0;
  const bearing=supports.filter(k=>contact(planes.get(k),poly));
  if(supports.length&&!bearing.length)throw Error('Missing bearing for '+id);
  planes.set(id,poly);
  box(id,[center[0],y+(h+rise)/2,center[1]],[Math.max(.02,b-a),h+rise,Math.max(.02,d-c)],
   bearing,material,'plain',[0,0,0,1],'prism');
  const r=rows.at(-1);r.points=ring.map(p=>sub(p,center));
  if(rise>.00001)r.lift=heights;
  return id;
 }
 const base=triangles.map((t,i)=>slab('parcel_base'+i,t,0,.12,[],'stone'));
 const inner=inward(local,.083);
 const walls=(level,bearings)=>{
  const y=.12+2.8*level,heads=[];
  for(const [i,a] of local.entries()){
   const j=(i+1)%local.length,b=local[j],ai=inner[i],bi=inner[j];
   const L=len(sub(b,a)),edge=unit(sub(b,a)),n=unit(sub(bi,ai));
   const id='side'+level+'_'+i+'_';
   const pair=t=>[sum(a,mul(edge,t)),sum(ai,mul(n,(t-dot(sub(ai,a),edge))/dot(n,edge)))];
   const panel=(suffix,p,q,low,h,material=s.material,support=bearings)=>
    slab(id+suffix,[p[0],q[0],q[1],p[1]],y+low,h,support,material);
   const entry=i===front&&level===0,glass=!entry&&(L>=3||i===front);
   if(!entry&&!glass){heads.push(panel('wall',[a,ai],[b,bi],0,2.66));continue}
   const width=entry?1.03:Math.min(L*.46,3.2);
   const l=pair((L-width)/2),r=pair((L+width)/2);
   const left=panel('left',[a,ai],l,0,2.21),right=panel('right',r,[b,bi],0,2.21);
   const lintel=panel('header',[a,ai],[b,bi],2.21,.45,s.material,[left,right]);
   heads.push(left,right,lintel);
   if(entry){
    const hinge=sum(l[0],mul(edge,.04)),axis=unit(sub(world(b),world(a)));
    const p=world(sum(hinge,mul(unit(sub(l[1],l[0])),.05)));
    const amount=axis[1]*u[0]-axis[0]*u[1]>0?Math.PI/2:-Math.PI/2;
    const middle=sum(p,mul(axis,(width-.08)*.5));
    box('parcel_leaf',[middle[0],y+1.09,middle[1]],[width-.08,2.16,.045],[left],
     o.parcel==='courtyard_house'?'wood':'glass','plain',yaw(-Math.atan2(axis[1],axis[0])).toArray());
    rows.at(-1).motion={group:'parcel_entry',kind:'hinge',pivot:[p[0],y,p[1]],axis:[0,1,0],amount};
   }else{
    const sill=panel('sill',l,r,0,.86);
    panel('glass',l,r,.86,1.35,'glass',[sill,lintel]);
   }
  }
  return heads;
 };
 let supports=walls(0,base);
 if(o.floors===2){
  // Leave a continuous side aisle at ground level. The overhead void is open
  // above the upward run. The landing starts at its upper end.
  const start=1.32,stop=5.78,opening=.816;
  const decks=[];
  const bay=cut(cut(local,0,start,1),0,stop,-1);
  const rear=cut(local,0,stop,1);
  const parts=[cut(local,0,start,-1),cut(bay,1,opening,1),cut(bay,1,.083,-1),
   ...ShapeUtils.triangulateShape(rear.map(p=>new Vector2(...p)),[]).map(t=>t.map(i=>rear[i]))];
  for(const p of panels(parts)){
   if(p.length)decks.push(slab('loft'+decks.length,p,2.78,.14,supports,'wood'));
  }
  const slope=Math.atan2(2.8,stop-start),thick=.06,long=Math.hypot(2.8,stop-start);
  const [x,z]=world([(start+stop)/2+Math.sin(slope)*thick/2,.451]);
  const incline=frame.clone().multiply(new Quaternion().setFromAxisAngle(new Vector3(0,0,1),slope));
  box('loft_ramp',[x,1.52-Math.cos(slope)*thick/2,z],[long,thick,.709],base,'wood','plain',incline.toArray());
  supports=walls(1,decks);
 }
 const top=.12+o.floors*2.8-.14;
 const caps=panels(triangles).map((t,i)=>slab('ceiling'+i,t,top,.14,supports,'wood'));
 const reach=Math.max(...local.map(q=>q[0]));
 const line=span*(o.roof==='saltbox'?.32:.5);
 let index=0;
 for(const t of triangles)for(const side of [-1,1]){
  const patch=cut(t,1,line,side);
  if(!patch.length)continue;
  const pitch=o.roof==='flat'?0:o.roof==='saltbox'?.18:.38;
  const hh=patch.map(([x,z])=>{
   const slope=Math.max(0,line-Math.abs(z-line)*(side>0&&o.roof==='saltbox'?.07:1));
   return pitch*(o.roof==='hip'?Math.min(slope,Math.max(0,x),Math.max(0,reach-x)):slope);
  });
  const low=Math.min(...hh);
  slab('cap'+index++,patch,top+.14+low,.09,caps,'wood',hh.map(v=>v-low));
 }
 if(rows.length>96)throw Error('Parcel exceeds module cap');
 return rows;
}
