import {parcelPlan} from './parcel-shell.js';
import {furnish} from './furnishings.js';
import {profile} from './skin/profiles.js';
import {validateOpenings} from './skin/openings.js';
import {openWall,clearDoors,removeSets,bounds,meet} from './outline-openings.js';
import {interiorWalls,buildInteriorWalls} from './interior-walls.js';
import {checkArcs} from './interior-space.js';
import {regionalForm,regionalLook,regionalOpenings,cover} from './skin/forms.js';
import {regionalRoof} from './roof-forms.js';
import {Quaternion,Vector3,Matrix4} from 'three';
import {regionalDetails} from './skin/detail-profiles.js';
import {panelled,planked,steps,pier,taperPost} from './surfaces/fittings.js';
import {finishShell,regionalFinish} from './surfaces/finish.js';
import {checkStyle} from './skin/finish/details.js';
import {planner} from './plan.js';
// Buildings that fill a drawn or mapped outline. The outline is squared to its
// main direction and split into up to four rectangular wings. Walls follow the
// squared outline with windows and a front door; each wing carries its own roof.
// Everything is built from closed box and tapered modules like the stock kit.
export const OUTLINE_ROOFS=['flat','parapet','gable','hip','gambrel','mansard','saltbox'];
export const OUTLINE_PORCHES=['none','front'];
// [window width, sill height, lintel projection] in metres. Mapped uses
// keep their footprint and hinge even on a saturated 96-piece floor plan.
const townBays=Object.freeze({
 house:[1.05,.85,.11],shop:[1.56,.52,.56],church:[.81,.47,.22],
 shed:[.78,1.21,.33],other:[1.32,.94,.18]
});
const RISE=2.8,SLAB=.16,WALL=.2,FOUND=.3,CELL=.5,BUDGET=96,EPS=1e-6;
// Colours per regional style. Other styles use their stock palette.
const LOOKS={
 colonial:{pattern:'horizontal',bay:2.4,
  sidings:['#f2efe6','#e6dcc4','#c5d0d3','#8e3a30','#e7d6a0','#7d8c8f','#d9d2c3'],
  roofs:['#4a4c52','#5b4a40','#3f4a52'],trim:'#f8f6f0',foundation:'#8a857c',brick:'#9a4a3a',
  shutters:['#203a2d','#1f2733','#6e2925','#2d3f52'],doors:['#6e2925','#203a2d','#1f2733','#384d63']}
};
const shade=(hex,k)=>'#'+[1,3,5].map(i=>Math.max(0,Math.min(255,Math.round(parseInt(hex.slice(i,i+2),16)*k))).toString(16).padStart(2,'0')).join('');
// Small deterministic generator so a seed always gives the same house.
function random(seed){let a=seed>>>0;return ()=>{a=a+0x6d2b79f5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function area(p){let s=0;for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];s+=a[0]*b[1]-b[0]*a[1]}return s/2}
function crosses(a,b,c,d){
 const o=(p,q,r)=>Math.sign((q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]));
 return o(a,b,c)*o(a,b,d)<0&&o(c,d,a)*o(c,d,b)<0;
}
function inside(p,x,z){let hit=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const [xi,zi]=p[i],[xj,zj]=p[j];if((zi>z)!==(zj>z)&&x<(xj-xi)*(z-zi)/(zj-zi)+xi)hit=!hit}return hit}
export function validateOutline(outline){
 if(!Array.isArray(outline)||outline.length<3||outline.length>32||outline.some(p=>!Array.isArray(p)||p.length!==2||!p.every(v=>Number.isFinite(v)&&Math.abs(v)<=24)))
  throw Error('Draw an outline of 3–32 points within 24 m of its centre');
 for(let i=0;i<outline.length;i++)for(let j=i+1;j<outline.length;j++){
  const a=outline[i],b=outline[(i+1)%outline.length],c=outline[j],d=outline[(j+1)%outline.length];
  if(Math.hypot(a[0]-c[0],a[1]-c[1])<EPS)throw Error('Outline repeats a point');
  if(crosses(a,b,c,d))throw Error('Outline crosses itself');
 }
 if(Math.abs(area(outline))<16)throw Error('Outline encloses less than 16 m²');
}
// Square the outline to its longest edge and cover it with up to four wings.
export function footprint(outline,turned=false){
 validateOutline(outline);
 let best=0,angle=0;
 for(let i=0;i<outline.length;i++){const a=outline[i],b=outline[(i+1)%outline.length],l=Math.hypot(b[0]-a[0],b[1]-a[1]);if(l>best+EPS){best=l;angle=Math.atan2(b[1]-a[1],b[0]-a[0])}}
 // Keep wings close to the drawn axes: a 0–90° frame is enough for rectangles.
 angle=((angle%(Math.PI/2))+Math.PI/2)%(Math.PI/2);if(angle>Math.PI/4)angle-=Math.PI/2;
 if(turned)angle+=Math.PI/2;
 const c=Math.cos(angle),s=Math.sin(angle),local=outline.map(([x,z])=>[x*c+z*s,-x*s+z*c]);
 const u0=Math.min(...local.map(p=>p[0])),v0=Math.min(...local.map(p=>p[1]));
 const nu=Math.ceil((Math.max(...local.map(p=>p[0]))-u0)/CELL),nv=Math.ceil((Math.max(...local.map(p=>p[1]))-v0)/CELL);
 const fill=Array.from({length:nv},(_,j)=>Array.from({length:nu},(_,i)=>inside(local,u0+(i+.5)*CELL,v0+(j+.5)*CELL)));
 const rects=[];
 while(rects.length<4){
  // Largest rectangle of filled cells (histogram method).
  const h=new Array(nu).fill(0);let top=null;
  for(let j=0;j<nv;j++){
   for(let i=0;i<nu;i++)h[i]=fill[j][i]?h[i]+1:0;
   const stack=[];
   for(let i=0;i<=nu;i++){
    const height=i<nu?h[i]:0;
    while(stack.length&&h[stack.at(-1)]>=height){const k=stack.pop(),hk=h[k],left=stack.length?stack.at(-1)+1:0,a=hk*(i-left);if(hk&&(!top||a>top.a))top={a,i0:left,i1:i,j0:j-hk+1,j1:j+1}}
    stack.push(i);
   }
  }
  if(!top)break;
  const w=(top.i1-top.i0)*CELL,d=(top.j1-top.j0)*CELL;
  for(let j=top.j0;j<top.j1;j++)for(let i=top.i0;i<top.i1;i++)fill[j][i]=false;
  if(w<3-EPS||d<3-EPS||w*d<9-EPS){if(rects.length)continue;throw Error('Outline is too narrow for a building')}
  rects.push({i0:top.i0,i1:top.i1,j0:top.j0,j1:top.j1});
  if(!fill.some(r=>r.some(Boolean)))break;
 }
 // Centre the squared plan on its own bounds so the placement sits in the middle.
 const ci=(Math.min(...rects.map(r=>r.i0))+Math.max(...rects.map(r=>r.i1)))/2,cj=(Math.min(...rects.map(r=>r.j0))+Math.max(...rects.map(r=>r.j1)))/2;
 const shift=[u0+ci*CELL,v0+cj*CELL];
 return {angle,shift,cells:[nu,nv],rects:rects.map(r=>({...r,u:[u0+r.i0*CELL-shift[0],u0+r.i1*CELL-shift[0]],v:[v0+r.j0*CELL-shift[1],v0+r.j1*CELL-shift[1]]})),local:local.map(([u,v])=>[u-shift[0],v-shift[1]])};
}
// Straight exterior wall runs around the union of the wings.
function wallRuns(plan){
 const {rects}=plan,on=(u,v)=>rects.some(r=>u>r.u[0]+EPS&&u<r.u[1]-EPS&&v>r.v[0]+EPS&&v<r.v[1]-EPS);
 const us=[...new Set(rects.flatMap(r=>r.u))].sort((a,b)=>a-b),vs=[...new Set(rects.flatMap(r=>r.v))].sort((a,b)=>a-b);
 const runs=[];
 // Edges along u (constant v) and along v (constant u), merged where collinear.
 for(const [axis,lines,spans] of [['u',vs,us],['v',us,vs]]){
  for(const line of lines)for(const out of [-1,1]){
   let open=null;
   for(let k=0;k<spans.length-1;k++){
    const mid=(spans[k]+spans[k+1])/2,p=axis==='u'?[mid,line]:[line,mid],q=axis==='u'?[0,.01]:[.01,0];
    const a=on(p[0]-q[0]*out,p[1]-q[1]*out),b=on(p[0]+q[0]*out,p[1]+q[1]*out),edge=a&&!b;
    if(edge&&open===null)open=spans[k];
    if((!edge||k===spans.length-2)&&open!==null){const end=edge?spans[k+1]:spans[k];runs.push({axis,at:line,out,from:open,to:end});open=null}
   }
  }
 }
 // Trim runs along v at outside corners so the corner square is not doubled.
 for(const r of runs.filter(r=>r.axis==='v'))for(const end of ['from','to']){
  const p=r[end],corner=runs.find(q=>q.axis==='u'&&Math.abs(q.at-p)<EPS&&(Math.abs(q.from-r.at)<EPS||Math.abs(q.to-r.at)<EPS));
  if(!corner)continue;
  const dir=Math.abs(corner.from-r.at)<EPS?1:-1;
  if(dir===-r.out)r[end]+=end==='from'?WALL:-WALL;
 }
 return runs.filter(r=>r.to-r.from>.3);
}
// The plan, its walls and the wall that holds the entrance: the one closest to
// the chosen outline edge, or the longest. Upper floors need that wall along
// local u, so a taller regional house with its front on a side wall is turned.
export function squaredPlan(o,turned=false){
 const plan=footprint(o.outline,turned),runs=wallRuns(plan);
 if(!runs.length)throw Error('Outline has no walls');
 const c=Math.cos(plan.angle),sn=Math.sin(plan.angle),toLocal=([x,z])=>[x*c+z*sn-plan.shift[0],-x*sn+z*c-plan.shift[1]];
 let frontRun=runs.reduce((best,r,i)=>r.to-r.from>runs[best].to-runs[best].from+EPS?i:best,0);
 if((o.front??null)!==null){
  const a=o.outline[o.front],b=o.outline[(o.front+1)%o.outline.length],m=toLocal([(a[0]+b[0])/2,(a[1]+b[1])/2]);
  frontRun=runs.reduce((best,r,i)=>{const d=x=>{const t=Math.max(x.from,Math.min(x.to,x.axis==='u'?m[0]:m[1])),p=x.axis==='u'?[t,x.at]:[x.at,t];return Math.hypot(p[0]-m[0],p[1]-m[1])};return d(r)<d(runs[best])?i:best},0);
 }
 if(!turned&&o.skin&&o.floors>1&&plan.rects.length===1&&runs[frontRun].axis==='v')return squaredPlan(o,true);
 return {plan,runs,toLocal,frontRun};
}
// Run a candidate layout. Returns rows or null when over the module budget.
function attempt(s,o,plan,runs,look,opt){
 const {rows,box:B}=planner({...s,size:'standard'}),n=o.floors,rng=random(o.seed);
 const siding=look?look.sidings[Math.floor(rng()*look.sidings.length)]:null,roofColour=look?look.roofs[Math.floor(rng()*look.roofs.length)]:null;
 const shutter=look?look.shutters[Math.floor(rng()*look.shutters.length)]:null,doorColour=look?look.doors[Math.floor(rng()*look.doors.length)]:null;
 const paint=(c)=>c&&({mat_ext:c,mat_int:shade(c,.92),mat_trim:shade(c,.78)});
 // Low detail keeps walls flat (no siding or mortar lines) for big or distant buildings.
 const wallMat=s.material,wallPattern=o.detail==='low'?'plain':wallMat==='brick'?'brick':wallMat==='stone'?'stone':look?.pattern??'panel';
 const sidingColours=wallMat==='brick'&&look?paint(look.brick):paint(siding);
 const colour=(id,c)=>{if(c&&id)rows.find(r=>r.id===id).colors=c;return id};

 const form=o.details&&o.skin?regionalForm(o.skin):null;
 const {angle}=plan,rot=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),-angle);
 // Rows are authored in the squared (u,v) frame, then turned to the outline.
 const add=(id,u,y,v,size,supports,material,pattern='plain',yaw=0,extra={})=>{
  const q=rot.clone().multiply(new Quaternion().setFromAxisAngle(new Vector3(0,1,0),yaw));
  if(extra.pitch)q.multiply(new Quaternion().setFromAxisAngle(new Vector3(1,0,0),extra.pitch));
  const c=new Vector3(u,y,v).applyQuaternion(rot);
  B(id,c.toArray(),size,carry(supports),material,pattern,q.toArray(),extra.shape??'box');
  const row=rows.at(-1);
  if(extra.taper!==undefined)row.taper=extra.taper;if(extra.apex!==undefined)row.apex=extra.apex;
  if(extra.colors)row.colors=extra.colors;
  return id;
 };
 // The support graph allows 16 supports per module. Continuous lintels and
 // solid walls span each run, so they carry the load before single piers.
 const carry=list=>{const ids=[...new Set(list)],main=ids.filter(id=>/(lintel|solid|ridge)$/.test(id));return [...main,...ids.filter(id=>!main.includes(id))].slice(0,16)};
 const overlaps=(run,r,pad=.35)=>{const [a0,a1]=run.axis==='u'?r.u:r.v,[b0,b1]=run.axis==='u'?r.v:r.u;return run.to>a0+EPS&&run.from<a1-EPS&&run.at>=b0-pad&&run.at<=b1+pad};
 const found=plan.rects.map((r,i)=>add('fnd'+i,(r.u[0]+r.u[1])/2,FOUND/2,(r.v[0]+r.v[1])/2,[r.u[1]-r.u[0],FOUND,r.v[1]-r.v[0]],[],'stone','stone',0,{colors:look&&paint(look.foundation)}));
 let decks=found;
 // The front run holds the door: the run closest to the requested outline edge.
 const front=runs[o.frontRun];
 const use=o.mappedUse;
 if(use!==undefined&&(!Object.hasOwn(townBays,use)||o.skin))throw Error('Invalid mapped building use');
 const bay=use?townBays[use]:null;
 const runFrame=run=>{const len=run.to-run.from,mid=(run.from+run.to)/2,inset=run.at-run.out*WALL/2;return {len,mid,pos:t=>run.axis==='u'?[t,inset]:[inset,t],yaw:run.axis==='u'?0:Math.PI/2}};
 const painted=o.artPass!==undefined,craft=painted&&o.skin==='craftsman';
 if(painted){
  checkStyle(o);
  const b=plan.rects[0],width=b.u[1]-b.u[0],depth=b.v[1]-b.v[0];
  if(width<7||width>9||depth>width||front.out!==1||front.axis!=='u')
   throw Error('painted-v1 requires a 7 to 9 m wide house facing positive local V with the ridge along U');
 }
 if(o.skin&&n>1){
  const r=plan.rects[0];
  if(plan.rects.length!==1||plan.local.length!==4||r.u[1]-r.u[0]<6||r.v[1]-r.v[0]<6.5||front.axis!=='u')
   throw Error('Upper circulation requires a single rectangle at least 6 x 6.5 m with front along local U. Review floor plan.');
 }
 const topSupports=new Map(plan.rects.map((_,i)=>[i,[]]));
 for(let level=0;level<n;level++){
  const y=FOUND+RISE*level,h=RISE-SLAB,levelSupports=new Map(plan.rects.map((_,i)=>[i,[]]));
  for(const [ri,run] of runs.entries()){
   const {len,mid,pos,yaw}=runFrame(run),tag='f'+level+'_w'+ri+'_',base=plan.rects.map((r,i)=>overlaps(run,r)?decks[i]:null).filter(Boolean);
   const sup=base.length?base:decks,door=level===0&&run===front;
   let count=len<1.6?0:Math.max(0,Math.floor((len-.6)/opt.bay));
   if(door)count=craft?3:Math.max(1,count);
   if(opt.sideless&&run!==front)count=0;
   const parts=[],cuts=o.cuts?.filter(c=>c.floor===level&&c.run===ri);
   if(cuts?.length)parts.push(...openWall({add,colour,pos,rot,rows,run,ri,tag,y,h,yaw,sup,wall:WALL,wallMat,wallPattern,sidingColours,
    door:paint(doorColour),shutter:opt.shutters&&run===front?paint(shutter):null},cuts));
   else if(o.cuts||!count){parts.push(add(tag+'solid',...(([a,b])=>[a,y+h/2,b])(pos(mid)),[len,h,WALL],sup,wallMat,wallPattern,yaw));colour(parts[0],sidingColours)}
   else{
    const ww=form?.window?Math.min(form.window[0],len/count-.5):craft?Math.min(door?1.48:2.04,len/Math.max(1,count)-.66):(bay?Math.min(bay[0],opt.bay*.45,len/count-.28):Math.min(1.05,opt.bay*.45)),top=2.15,sill=form?.window?.[1]??bay?.[1]??.85,doorAt=door?Math.floor(count/2):-1,step=len/count,dw=1.05;
    const opening=i=>i===doorAt?dw:ww;
    let edge=run.from;
    for(let i=0;i<=count;i++){
     const end=i<count?run.from+step*(i+.5)-opening(i)/2:run.to,w=end-edge;
     if(w>.02){const [a,b]=pos((edge+end)/2);parts.push(colour(add(tag+'pier'+i,a,y+top/2,b,[w,top,WALL],sup,wallMat,wallPattern,yaw),sidingColours))}
     if(i<count)edge=end+opening(i);
    }
    const [la,lb]=pos(mid),lintel=colour(add(tag+'lintel',la,y+top+(h-top)/2,lb,[len,h-top,WALL],parts.length?parts:sup,wallMat,wallPattern,yaw),sidingColours);
    if(door&&bay){
     // Extend the lintel outwards only. Keep the 2.15 m clearance under it.
     const row=rows.at(-1),project=bay[2],scale=row.size[2]/WALL;
     const dir=new Vector3(run.axis==='u'?0:run.out,0,run.axis==='u'?run.out:0).applyQuaternion(rot);
     row.size[2]+=project*scale;
     row.center=row.center.map((v,i)=>v+dir.getComponent(i)*project*scale/2);
    }
    parts.push(lintel);
    for(let i=0;i<count;i++){
     const t=run.from+step*(i+.5),[a,b]=pos(t);
     if(i===doorAt){
      // Hinged leaf at the jamb, opening inward; engines play it as a door.
      add(tag+'door',a,y+top/2,b,[dw-.06,top-.04,.07],sup,'wood','vertical',yaw,{colors:paint(doorColour)});
      const p=pos(t-dw/2+.03),pv=new Vector3(p[0],y,p[1]).applyQuaternion(rot);
      rows.at(-1).motion={kind:'hinge',group:'door_'+ri,pivot:pv.toArray(),axis:[0,1,0],amount:-run.out*(run.axis==='u'?1:-1)*Math.PI/2};
      continue;
     }
     const s0=add(tag+'sill'+i,a,y+sill/2,b,[ww,sill,WALL],sup,wallMat,wallPattern,yaw);colour(s0,sidingColours);
     add(tag+'glass'+i,a,y+(sill+top)/2,b,[ww,top-sill,.05],[s0,lintel],'glass','glass',yaw);
     if(opt.shutters&&shutter&&run===front){
      // Just proud of the outer face, which lies half a wall out from the centre line.
      const out=run.axis==='u'?[0,run.out]:[run.out,0],gap=WALL/2+.03;
      for(const k of [-1,1]){const q=pos(t+k*(ww/2+.22));add(tag+'shutter'+i+(k<0?'a':'b'),q[0]+out[0]*gap,y+(sill+top)/2,q[1]+out[1]*gap,[.4,top-sill,.05],[lintel],'wood','horizontal',yaw,{colors:paint(shutter)})}
     }
    }
   }
   if(look?.posts&&opt.extras&&!o.details&&len>2.1){
    const normal=run.axis==='u'?[0,run.out]:[run.out,0];
    for(const k of [-1,1]){
     const q=pos(mid+k*(len/2-.12));
     add(tag+'beam'+(k+1),q[0]+normal[0]*.15,y+h/2,q[1]+normal[1]*.15,
       [.16,h,.10],sup,'wood','plain',yaw,{colors:paint(look.trim)});
    }
    const q=pos(mid);
    add(tag+'tie',q[0]+normal[0]*.15,y+h-.12,q[1]+normal[1]*.15,
     [len-.4,.18,.10],parts.slice(-1),'wood','plain',yaw,{colors:paint(look.trim)});
   }
   plan.rects.forEach((r,i)=>{if(overlaps(run,r))levelSupports.get(i).push(...parts)});
  }
  if(o.skin&&plan.rects.length===1&&plan.local.length===4&&front.axis==='u'){
   const r=plan.rects[0],w=r.u[1]-r.u[0],d=r.v[1]-r.v[0];
   if(w>=7&&d>=6.5&&!o.rooms){
    const furniture=(id,pos,size,refs,mat,pattern,q,shape)=>{
     if(!id.includes('_bay0_'))return id;
     return add(id,pos[0],pos[1],pos[2],size,refs,mat,pattern,0,{shape});
    };
    furnish(furniture,{...s,type:'house'},level,w,d,y,[decks[0]],{floors:n,lot:true});
   }
  }
  if(o.skin&&level<n-1){
   // Keep a real opening at the west wall. Flat landings meet the inclined walking surface.
   const r=plan.rects[0],w=r.u[1]-r.u[0],d=r.v[1]-r.v[0],strip=1.6;
   const u=-w/2+strip/2,run=Math.min(4.2,d-2.6),a=Math.atan2(RISE,run);
   const yDeck=y+RISE-SLAB/2,sup=levelSupports.get(0);
   const deck=add('deck'+(level+1)+'_0',strip/2,yDeck,0,[w-strip,SLAB,d],sup,'wood');
   const ends=[-1,1].map(sign=>add('landing'+level+'_'+(sign+1),u,yDeck,sign*(d+run)/4,
    [strip,SLAB,(d-run)/2],sup,'wood'));
   add('flight'+level,u+.1,y+RISE/2-.06/Math.cos(a),0,[strip-.2,.12,Math.hypot(run,RISE)],
    [decks[1]??decks[0],ends[1]],'wood','plain',0,{pitch:-a});
   decks=[deck,...ends];
  }else if(level<n-1){
   decks=plan.rects.map((r,i)=>add('deck'+(level+1)+'_'+i,(r.u[0]+r.u[1])/2,y+RISE-SLAB/2,(r.v[0]+r.v[1])/2,[r.u[1]-r.u[0],SLAB,r.v[1]-r.v[0]],levelSupports.get(i).length?levelSupports.get(i):decks,'wood','plain'));
  }else for(const [i,list] of levelSupports)topSupports.set(i,list.length?list:[decks[i]]);
 }
 const yTop=FOUND+n*RISE-SLAB,roofColours=paint(form?.tone??roofColour),trimColours=look&&paint(look.trim);
 let ridgeTop=yTop,ridgeId=null;
 const raw=(id,c,q,size,refs,material,{shape='box',colors,...extra}={})=>{
  B(id,c.clone().applyQuaternion(rot).toArray(),size,carry(refs),material,'plain',rot.clone().multiply(q).toArray(),shape);
  Object.assign(rows.at(-1),extra,colors?{colors}:{});return id;
 };
 for(const [i,r] of plan.rects.entries()){
  if(form){
   const made=regionalRoof({raw,rect:r,tag:'r'+i+'_',form,look,sup:topSupports.get(i),yTop,front:i?null:front,wall:WALL,paint,wallMat});
   ridgeTop=Math.max(ridgeTop,yTop+made.top);ridgeId??=made.ridge;continue;
  }
  const sup=topSupports.get(i),along=r.u[1]-r.u[0]>=r.v[1]-r.v[0];
  const A=along?r.u[1]-r.u[0]:r.v[1]-r.v[0],Bw=along?r.v[1]-r.v[0]:r.u[1]-r.u[0],cu=(r.u[0]+r.u[1])/2,cv=(r.v[0]+r.v[1])/2,o=look?.eave??.3;
  // Roof frame: a along the ridge, b across it, mapped back to (u,v).
  const at=(a,b)=>along?[cu+a,cv+b]:[cu+b,cv+a],yaw=along?0:Math.PI/2,tag='r'+i+'_';
  // Yaw that points a sloped face's local +z (its lean) along (da,db) in the roof frame.
  const lean=(da,db)=>{const [du,dv]=along?[da,db]:[db,da];return Math.atan2(du,dv)};
  // Sloped plate from (b1,y1) to (b2,y2) across the ridge, full width w along it.
  const plate=(id,b1,y1,b2,y2,w,s2,extra={})=>{const len=Math.hypot(b2-b1,y2-y1),[u,v]=at(extra.a??0,(b1+b2)/2),tilt=Math.atan2(y2-y1,b2-b1);
   return add(tag+id,u,(y1+y2)/2,v,[w,.17,len],s2,'wood','horizontal',yaw,{pitch:-tilt,colors:roofColours,...extra});};
  const end=(id,a,bw,hgt,base,s2,taper=0,apex=0,colors=sidingColours)=>{const [u,v]=at(a,0);return add(tag+id,u,base+hgt/2,v,[bw,hgt,WALL],s2,wallMat,'plain',yaw+Math.PI/2,{shape:'taper',taper,apex,colors})};
  const type=opt.roof;
  if(type==='flat'||type==='parapet'){
   const [u,v]=at(0,0),lid=add(tag+'lid',u,yTop+.12,v,along?[A+.25,.24,Bw+.25]:[Bw+.25,.24,A+.25],sup,'wood','plain',0,{colors:roofColours});
   if(type==='parapet')for(const [k,side] of [[-1,'b'],[1,'b'],[-1,'a'],[1,'a']].entries()){
    const s2=side[1]==='b',sign=side[0],[pu,pv]=s2?at(0,sign*(Bw/2)):at(sign*(A/2),0);
    add(tag+'parapet'+k,pu,yTop+.55,pv,s2?(along?[A,.62,.22]:[.22,.62,A]):(along?[.22,.62,Bw]:[Bw,.62,.22]),[lid],wallMat,wallPattern,0,{colors:sidingColours});
   }
   ridgeTop=Math.max(ridgeTop,yTop+.24);if(!ridgeId)ridgeId=lid;
   continue;
  }
  if(type==='mansard'){
   const t=Math.tan(70*Math.PI/180),inset=Math.min(A,Bw)*.16,hk=inset*t,ye=yTop-o*t;
   const lowSlope=Math.hypot(inset+o,hk+o*t);
   // Four steep trapezoid faces and a flat deck over the top.
   for(const [k,[side,width,tw]] of [['b',A+2*o,A-2*inset],['b',A+2*o,A-2*inset],['a',Bw+2*o,Bw-2*inset],['a',Bw+2*o,Bw-2*inset]].entries()){
    const sign=k%2?1:-1,[u,v]=side==='b'?at(0,sign*(Bw/2+o-(inset+o)/2)):at(sign*(A/2+o-(inset+o)/2),0);
    const face=side==='b'?lean(0,-sign):lean(-sign,0),tilt=Math.atan2(hk+o*t,inset+o);
    add(tag+'face'+k,u,ye+(hk+o*t)/2,v,[width,lowSlope,.17],sup,'wood','plain',face,{shape:'taper',taper:tw/width,pitch:Math.PI/2-tilt,colors:roofColours});
   }
   const [u,v]=at(0,0),deck=add(tag+'top',u,yTop+hk+.08,v,along?[A-2*inset,.16,Bw-2*inset]:[Bw-2*inset,.16,A-2*inset],sup,'wood','plain',0,{colors:roofColours});
   ridgeTop=Math.max(ridgeTop,yTop+hk+.16);if(!ridgeId)ridgeId=deck;
   continue;
  }
  const slope=look?.pitch||(type==='hip'?30:type==='saltbox'?38:35),t=Math.tan(slope*Math.PI/180);
  if(type==='gambrel'){
   const tl=Math.tan(60*Math.PI/180),tu=Math.tan(25*Math.PI/180),knee=Bw*.2,hk=knee*tl,hr=(Bw/2-knee)*tu,ye=yTop-o*tl;
   const ridge=at(0,0),rid=add(tag+'ridge',ridge[0],yTop+hk+hr,ridge[1],[A+2*o,.18,.18],sup,'wood','plain',yaw,{colors:trimColours});
   for(const k of [-1,1]){
    plate('low'+(k+1),k*(Bw/2+o),ye,k*(Bw/2-knee),yTop+hk,A+2*o,sup);
    plate('up'+(k+1),k*(Bw/2-knee),yTop+hk,0,yTop+hk+hr,A+2*o,[rid,...sup]);
    end('endlow'+(k+1),k*(A/2-WALL/2),Bw,hk,yTop,sup,(Bw-2*knee)/Bw);
    end('endup'+(k+1),k*(A/2-WALL/2),Bw-2*knee,hr,yTop+hk,sup);
   }
   ridgeTop=Math.max(ridgeTop,yTop+hk+hr);if(!ridgeId)ridgeId=rid;
   continue;
  }
  const lift=Bw/2*t,ye=yTop-o*t;
  if(type==='hip'){
   const square=A-Bw<.5,ridgeLen=square?0:A-Bw,slant=Math.hypot(Bw/2+o,lift+o*t),tilt=Math.atan2(lift+o*t,Bw/2+o);
   const [ru,rv]=at(0,0),rid=ridgeLen?add(tag+'ridge',ru,yTop+lift,rv,[ridgeLen,.18,.18],sup,'wood','plain',yaw,{colors:trimColours}):null;
   // Long sides are trapezoids, short ends triangles, all tilted to the pitch.
   for(const k of [-1,1]){
    const [u,v]=at(0,k*(Bw/2+o)/2);
    add(tag+'side'+(k+1),u,ye+(lift+o*t)/2,v,[A+2*o,slant,.17],sup,'wood','plain',lean(0,-k),{shape:'taper',taper:ridgeLen/(A+2*o),pitch:Math.PI/2-tilt,colors:roofColours});
    const [eu,ev]=at(k*(A/2+o-(Bw/2+o)/2),0);
    add(tag+'end'+(k+1),eu,ye+(lift+o*t)/2,ev,[Bw+2*o,Math.hypot(Bw/2+o,lift+o*t),.17],sup,'wood','plain',lean(-k,0),{shape:'taper',taper:0,pitch:Math.PI/2-tilt,colors:roofColours});
   }
   ridgeTop=Math.max(ridgeTop,yTop+lift);if(!ridgeId)ridgeId=rid??tag+'side0';
   continue;
  }
  // Gable and saltbox: ridge, two plates and two end walls.
  const shift=type==='saltbox'?-Bw*.22:0,ridgeY=yTop+(Bw/2+(type==='saltbox'?-Math.abs(shift):0))*t;
  const [ru,rv]=at(0,shift),rid=add(tag+'ridge',ru,ridgeY,rv,[A+2*o,.18,.18],sup,'wood','plain',yaw,{colors:trimColours});
  const fromFront=-(Bw/2+o),rearDrop=type==='saltbox'?1.1:0;
  plate('front',fromFront,ye,shift,ridgeY,A+2*o,[rid,...sup]);
  plate('rear',shift,ridgeY,Bw/2+o,ye-rearDrop,A+2*o,[rid,...sup]);
  // The end wall's width axis runs against b, so the peak offset is mirrored.
  for(const k of [-1,1])end('gable'+(k+1),k*(A/2-WALL/2),Bw,ridgeY-yTop,yTop,sup,0,-shift/Bw);
  ridgeTop=Math.max(ridgeTop,ridgeY);if(!ridgeId)ridgeId=rid;
 }
 // Chimney through the main roof, near one end of the first wing.
 const main=plan.rects[0];
 if(o.chimney&&opt.extras&&!(o.details&&regionalForm(o.skin).stack)){
  const along=main.u[1]-main.u[0]>=main.v[1]-main.v[0],off=(along?main.u[1]-main.u[0]:main.v[1]-main.v[0])*.28;
  const [u,v]=along?[(main.u[0]+main.u[1])/2+off,(main.v[0]+main.v[1])/2]:[(main.u[0]+main.u[1])/2,(main.v[0]+main.v[1])/2+off];
  const hgt=ridgeTop-yTop+.9;
  add('chimney',u,yTop+hgt/2,v,[.75,hgt,.75],topSupports.get(0),'brick','brick',0,{colors:form?s.material==='stone'?paint('#8f8579'):{mat_ext:'#96523f',mat_int:'#84452f',mat_trim:'#c9b9a4'}:look&&{mat_ext:look.brick,mat_int:shade(look.brick,.85),mat_trim:'#d8d0c4'}});
 }
 // Widow's walk: a railed platform on the main ridge.
 if(o.widowsWalk&&opt.extras&&ridgeId){
  const [u,v]=[(main.u[0]+main.u[1])/2,(main.v[0]+main.v[1])/2],y=ridgeTop+.12,curb=form&&!form.deck?add('walkcurb',u,ridgeTop-.18,v,[1.7,.5,1.7],[ridgeId],'wood','plain',0,{colors:trimColours}):ridgeId,deck=add('walk',u,y,v,[2,.1,2],[curb],'wood','plain',0,{colors:trimColours});
  const posts=[];for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]])posts.push(add('walkpost'+posts.length,u+a*.95,y+.5,v+b*.95,[.08,.9,.08],[deck],'wood','plain',0,{colors:trimColours}));
  for(let k=0;k<4;k++){const [a,b]=[[0,-1],[1,0],[0,1],[-1,0]][k];add('walkrail'+k,u+a*.95,y+.9,v+b*.95,a?[.07,.07,1.9]:[1.9,.07,.07],[posts[k],posts[(k+1)%4]],'wood','plain',0,{colors:trimColours})}
 }
 // Front porch with posts, a beam and a lean-to roof, in the front run's frame:
 // t runs along the wall, n points out of it.
 if(o.porch==='front'&&front&&opt.extras){
  const piers=form?.porch==='piers';
  const {len,mid}=runFrame(front),wide=piers?front.to-front.from-.02:Math.min(len-.2,Math.max(3,len*.7)),depth=2,out=front.out;
  // Reviewed doors keep their place, so the porch reaches out to cover them.
  const doors=(o.cuts??[]).filter(c=>c.kind==='door'&&c.run===o.frontRun);
  const lo=Math.max(front.from+.1,Math.min(mid-wide/2,...doors.map(c=>c.from-.5))),hi=Math.min(front.to-.1,Math.max(mid+wide/2,...doors.map(c=>c.to+.5)));
  const plen=hi-lo,centre=(lo+hi)/2,leaf=o.skin&&!o.cuts&&rows.find(r=>r.motion?.kind==='hinge');
  if(leaf){const p=new Vector3(...leaf.center).applyQuaternion(rot.clone().invert()),t=front.axis==='u'?p.x:p.z;doors.push({from:t-leaf.size[0]/2,to:t+leaf.size[0]/2})}
  const at=(t,n)=>front.axis==='u'?[centre+t,front.at+out*n]:[front.at+out*n,centre+t];
  const span=(along,across)=>front.axis==='u'?[along,across]:[across,along];
  const yawOut=(front.axis==='u'?0:Math.PI/2)+(out<0?Math.PI:0);
  const [du,dv]=at(0,depth/2),[sx,sz]=span(plen,depth),deck=add('porch',du,FOUND/2,dv,[sx,FOUND,sz],[],'wood','vertical',0,{colors:trimColours});
  const count=piers||craft?2:Math.max(2,Math.round(plen/2.6)+1),posts=[];
  for(let i=0;i<count;i++){
   if(piers){
    const [pu,pv]=at((i?1:-1)*(plen/2-.38),depth-.38),low=1.15;
    const s=add('porchpier'+i,pu,low/2,pv,[.8,low,.8],[],'stone','plain',0,{colors:paint(look.foundation)});Object.assign(rows.at(-1),pier(.8,low));
    posts.push(add('porchpost'+i,pu,(low+FOUND+2.5)/2,pv,[.52,FOUND+2.5-low,.52],[s],'wood','plain',0,{colors:trimColours}));Object.assign(rows.at(-1),taperPost(.52,FOUND+2.5-low));continue;
   }
   const t=-plen/2+.15+(plen-.3)*i/(count-1),[pu,pv]=at(t,depth-.15);
   // A post never stands in front of a door. The beam spans the gap.
   if(i>0&&i<count-1&&doors.some(c=>centre+t>c.from-.25&&centre+t<c.to+.25))continue;
   posts.push(add('porchpost'+i,pu,FOUND+1.25,pv,craft?[.31,2.5,.31]:[.16,2.5,.16],[deck],'wood','plain',0,{shape:craft?'box':'round',colors:trimColours}))}
  const [bu,bv]=at(0,depth-(piers?.38:.15)),[bx,bz]=span(plen,.2),beam=add('porchbeam',bu,FOUND+(piers?2.62:2.58),bv,piers?[bx,.24,bz*1.4]:[bx,.16,bz],posts,'wood','plain',0,{colors:trimColours});
  const high=FOUND+RISE-SLAB-.05,low=FOUND+2.7,run=depth+.2,slant=Math.hypot(run,high-low),[ru,rv]=at(0,run/2);
  // Regional porches fall away from the house, unless a balcony sits on them.
  if(form&&!regionalDetails(o.skin).defining.includes('balcony')){
   const p=at(0,depth+.3),q=at(0,.02),a=new Vector3(p[0],FOUND+2.67,p[1]),b=new Vector3(q[0],FOUND+3.12,q[1]),y=b.clone().sub(a),l=y.length();y.normalize();
   const z=new Vector3(0,1,0).addScaledVector(y,-y.y).normalize(),x=new Vector3().crossVectors(y,z);
   raw('porchroof',a.add(b).multiplyScalar(.5).addScaledVector(z,.06),new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x,y,z)),[plen+.4,l,.12],[beam],'wood',{shape:'form',taper:1,form:{...cover(form.cover==='earth'?'clay':form.cover,plen+.4,l),taper:1},colors:roofColours});
  }else add('porchroof',ru,(high+low)/2,rv,[plen+.3,.12,slant],[beam],'wood','horizontal',yawOut,{pitch:-Math.atan2(low-high,run),colors:roofColours});
  const [su,sv]=at(0,depth+.3),[tx,tz]=span(1.4,.5);
  add('porchstep',su,.08,sv,[tx,.16,tz],[],'stone','plain',0,{colors:look&&paint(look.foundation)});
 }
 if(o.inner){
  const back=rot.clone().invert(),grow=b=>b.map(([a,c],i)=>i===1?[a,c]:[a-.12,c+.12]);
  const drop=buildInteriorWalls({add,rows,rot,y:f=>FOUND+RISE*f,height:RISE-SLAB,material:'plaster',colors:look&&paint(look.trim),
   base:f=>f?rows.filter(r=>r.id==='deck'+f+'_0'||r.id.startsWith('landing'+(f-1)+'_')).map(r=>r.id):found,
   overlap:(a,b)=>meet(/glass/.test(b.id)?grow(bounds(a,back)):bounds(a,back),bounds(b,back))},o.inner);
  if(drop.size)removeSets(rows,drop);
 }
 if(o.cuts)clearDoors({add,rows,rot,runs,porched:o.porch==='front'&&opt.extras,frontRun:o.frontRun,found:FOUND},o.cuts);
 else if(o.skin&&front){
  const leaf=rows.find(r=>r.motion?.kind==='hinge');
  if(leaf){
   const local=new Vector3(...leaf.center).applyQuaternion(rot.clone().invert());
   const t=front.axis==='u'?local.x:local.z,porched=o.porch==='front'&&opt.extras;
   const step=rows.findIndex(r=>r.id==='porchstep');
   if(step>=0)rows.splice(step,1);
   const d=1.2,h=FOUND,a=Math.atan2(h,d),out=front.out;
   const v=front.at+out*((porched?2:0)+d/2),yaw=(front.axis==='u'?0:Math.PI/2)+(out===1?0:Math.PI);
   add('entrance_ramp',front.axis==='u'?t:v,h/2-.04/Math.cos(a),front.axis==='u'?v:t,
    [1.35,.08,Math.hypot(d,h)],[porched?'porch':'fnd0'],'stone','plain',yaw,{pitch:a});
  }
 }
 if(use==='church'){
  // Attach to the true highest available bearing, including saltbox roofs.
  const anchor=rows.filter(r=>/^r[0-9]+_(ridge|lid)$/.test(r.id)).sort((a,b)=>b.center[1]-a.center[1])[0];
  if(!anchor)return null;
  const scale=anchor.size[1]/(anchor.id.endsWith('_lid')?.24:.18);
  const pos=new Vector3(...anchor.center).divideScalar(scale).applyQuaternion(rot.clone().invert());
  const drum=add('town_belfry',pos.x,pos.y+.84,pos.z,[1.58,1.74,1.58],[anchor.id],'stone');
  add('town_spire',pos.x,pos.y+3.12,pos.z,[2.14,2.88,2.14],[drum],'copper','plain',0,{shape:'cone'});
 }else if(bay&&rows.length<BUDGET){
  const {len,mid,yaw}=runFrame(front),axis=front.axis==='u';
  const id='f0_w'+o.frontRun+'_lintel';
  const [span,h,reach,pitch,shape,mat]={
   house:[2.35,.53,.21,0,'taper','wood'],shop:[7,.13,1.06,.25,'box','copper'],
   shed:[3.2,.11,.73,.18,'box','steel'],other:[4.7,.24,.48,0,'box','stone']
  }[use];
  const offset=front.at+front.out*reach/2;
  add('town_'+use,axis?mid:offset,FOUND+(use==='house'?2.81:use==='other'?2.76:2.57),axis?offset:mid,[Math.min(len,span),h,reach],[id],
   mat,'plain',yaw+(front.out===-1?Math.PI:0),{pitch,shape});
 }
 if(o.inner?.some(w=>w.leaf))checkArcs(rows,rot.clone().invert());
 if(form)dress(rows,o,form,s.material,rot,front);
 // Regional roofs have a section of their own.
 if(form&&form.walls==='logs')logs(rows);
 // Plain faces use the trim slot, which would otherwise darken flat walls.
 if(form)for(const r of rows)if(r.colors&&r.pattern==='plain'&&(r.shape??'box')==='box')r.colors={...r.colors,mat_trim:r.colors.mat_ext};
 const roofs=form?rows.filter(r=>inRoof(r.id)).length:0;
 return rows.length-roofs>BUDGET||roofs>BUDGET?null:rows;
}
// Name everything a smaller layout gave up, so nothing is lost silently.
function thinned(o,runs,base,opt,frontRun){
 const count=q=>runs.reduce((n,r,i)=>{const len=r.to-r.from;return n+(q.sideless&&i!==frontRun||len<1.6?0:Math.max(i===frontRun?1:0,Math.floor((len-.6)/q.bay)))},0)*o.floors,lost=[],gone=count(base)-count(opt);
 if(gone>0)lost.push(gone+' windows');
 if(!opt.extras)for(const [name,on] of [['posts',profile(o.skin).posts&&!o.details],['chimney',o.chimney],['porch',o.porch==='front'],['widows walk',o.widowsWalk]])if(on)lost.push(name);
 return lost;
}
// Real doors and steps, and a painted surface for every shell piece.
function dress(rows,o,form,material,rot,front){
 for(const r of rows)if(r.motion?.kind==='hinge'){
  const [w,h,d]=r.size,k=form.door??{kind:'panelled'};r.size=[w,h,k.kind==='planked'?.1:.08];
  Object.assign(r,k.kind==='planked'?planked(w,h,.1,k):panelled(w,h,.08,k),{colors:k.kind==='planked'?{...r.colors,mat_int:'#33302e'}:{mat_ext:r.colors.mat_ext,mat_int:'#b58a42',mat_trim:k.lights?'#f3b13f':r.colors.mat_ext}});
 }
 // The floor's edge shows outside, so it wears the wall's surface there.
 const f=regionalFinish(o.skin,form,material),inv=rot.clone().invert(),span=squaredPlan(o).plan.rects[0],skin=regionalLook(profile(o.skin),form).sidings[0];
 if(form.layout)for(const r of rows)if(/^(deck|landing)\d/.test(r.id)&&(r.shape??'box')==='box'){
  const [w,h,d]=r.size,c=new Vector3(...r.center).applyQuaternion(inv),t=.03,X=w/2,Z=d/2,out=[c.x-X<span.u[0]+.01,c.x+X>span.u[1]-.01,c.z-Z<span.v[0]+.01,c.z+Z>span.v[1]-.01],a=out.map(q=>q?t:0);
  const slab=(x0,x1,z0,z1,s)=>({p:'prism',s,pts:[[x0,-h/2],[x1,-h/2],[x1,h/2],[x0,h/2]],z:[z0,z1]}),parts=[slab(-X+a[0],X-a[1],-Z+a[2],Z-a[3],0)];
  if(out[0])parts.push(slab(-X,-X+t,-Z,Z,1));if(out[1])parts.push(slab(X-t,X,-Z,Z,1));if(out[2])parts.push(slab(-X+a[0],X-a[1],-Z,-Z+t,1));if(out[3])parts.push(slab(-X+a[0],X-a[1],Z-t,Z,1));
  Object.assign(r,{shape:'form',form:{kind:'parts',parts},finish:{mat_ext:f.floor,mat_int:f.wall,mat_trim:f.floor},colors:{mat_ext:'#a8683a',mat_int:skin,mat_trim:'#a8683a'}});
 }
 const chimney=rows.find(r=>r.id==='chimney');if(chimney&&f.brick==='block')chimney.colors={mat_ext:'#a89a84',mat_int:'#a89a84',mat_trim:'#a89a84'};
 const ramp=rows.find(r=>r.id==='entrance_ramp');
 if(ramp&&form.steps){
  const porch=rows.some(r=>r.id==='porch'),wide=porch?2.3:1.75,deep=.9,back=rot.clone().invert(),p=new Vector3(...ramp.center).applyQuaternion(back),k=front.axis==='u'?'z':'x';
  p[k]=front.at+front.out*((porch?2:0)+deep/2);p.y=FOUND/2;
  const yaw=(front.axis==='u'?0:Math.PI/2)+(front.out===1?0:Math.PI);
  Object.assign(ramp,{center:p.applyQuaternion(rot).toArray(),size:[wide,FOUND,deep],rotation:rot.clone().multiply(new Quaternion().setFromAxisAngle(new Vector3(0,1,0),yaw)).toArray(),...steps(wide,FOUND,deep,3,porch?'floor':'stone'),colors:porch?{mat_ext:'#8a5430',mat_int:'#8a5430',mat_trim:'#8a5430'}:{mat_ext:'#a39a8c',mat_int:'#a39a8c',mat_trim:'#a39a8c'}});
 }
 finishShell(rows,f);
}
export const inRoof=id=>/^r\d+_|^walk/.test(id);
// Turn outside walls into stacked logs of the same outer size.
function logs(rows){
 for(const r of rows)if(/^f\d+_w\d+_/.test(r.id)&&!r.motion&&r.material==='wood'&&!/shutter|beam|tie/.test(r.id)){
  r.shape='form';r.form={kind:'courses',n:Math.max(1,Math.round(r.size[1]/.29)),lap:.07,round:true};
 }
}
// Move reviewed openings from outline edges onto the squared wall runs.
function reviewed(o,plan,runs,toLocal,frontRun){
 validateOpenings(o.openings,o.outline,o.floors,o.front);
 return o.openings.map(c=>{
  const a=o.outline[c.edge],b=o.outline[(c.edge+1)%o.outline.length],l=Math.hypot(b[0]-a[0],b[1]-a[1]);
  const [p,q]=[c.from,c.to].map(t=>toLocal([a[0]+(b[0]-a[0])*t/l,a[1]+(b[1]-a[1])*t/l]));
  let run=-1,best=.36;
  for(const [i,r] of runs.entries()){
   const u=r.axis==='u'?0:1,v=1-u,off=Math.max(Math.abs(p[v]-r.at),Math.abs(q[v]-r.at));
   if(off<best&&Math.min(p[u],q[u])>=r.from+.04&&Math.max(p[u],q[u])<=r.to-.04){best=off;run=i}
  }
  if(run<0)throw Error('Opening '+c.id+' does not lie on one straight wall of the squared plan');
  if(c.kind==='door'&&o.front!==null&&c.edge===o.front&&run!==frontRun)throw Error('Opening '+c.id+' is not on the entrance wall');
  const u=runs[run].axis==='u'?0:1,flip=p[u]>q[u];
  // Hinge -1 is the low end of the run, 1 the high end and 0 a pair of leaves.
  return {id:c.id,kind:c.kind,floor:c.floor,run,from:Math.min(p[u],q[u]),to:Math.max(p[u],q[u]),bottom:c.bottom,top:c.top,
   hinge:c.hinge?(c.hinge==='from')!==flip?-1:1:0};
 }).sort((a,b)=>a.floor-b.floor||a.run-b.run||a.from-b.from);
}
export function outlinePlan(s,options={}){
 const o={floors:2,roof:'gable',porch:'none',widowsWalk:false,chimney:false,seed:1,front:null,detail:'full',...options};
 if(!['full','low'].includes(o.detail))throw Error('Outline detail is full or low');
 if(!Number.isInteger(o.floors)||o.floors<1||o.floors>4)throw Error('Outline buildings have 1–4 storeys');
 if(!OUTLINE_ROOFS.includes(o.roof))throw Error('Unknown outline roof');
 if(!OUTLINE_PORCHES.includes(o.porch))throw Error('Unknown porch');
 if(typeof o.widowsWalk!=='boolean'||typeof o.chimney!=='boolean'||!Number.isInteger(o.seed)||o.seed<0||o.seed>2**31)throw Error('Invalid outline building options');
 if(o.front!==null&&(!Number.isInteger(o.front)||o.front<0||o.front>=o.outline?.length))throw Error('Front must be an outline edge');
 if(o.parcel){validateOutline(o.outline);return parcelPlan(s,o)}
 const {plan,runs,toLocal,frontRun}=squaredPlan(o);
 const form=o.details&&o.skin?regionalForm(o.skin):null,look=o.skin===undefined?LOOKS[s.style]??null:regionalLook(profile(o.skin),form),base={roof:o.roof,shutters:!o.details&&!!look&&look.shuttersEnabled!==false&&o.detail!=='low',extras:true,sideless:false,bay:look?.bay??3};
 // Fewer windows, then no shutters, then no extras, until the house fits.
 const tries=[base,...(o.skin&&base.shutters?[{...base,bay:3.4}]:[]),{...base,shutters:false},{...base,shutters:false,bay:3.4},{...base,shutters:false,bay:4.5},{...base,shutters:false,bay:6},{...base,shutters:false,bay:6,extras:false},{...base,shutters:false,bay:6,extras:false,sideless:true}];
 // Reviewed openings are fixed. Only decoration may be reduced to fit them.
 const cuts=o.openings?reviewed(o,plan,runs,toLocal,frontRun):regionalOpenings(form,runs,frontRun,o.floors),inner=o.partitions?interiorWalls(o,plan,toLocal):null;
 for(const opt of cuts?[base,{...base,shutters:false}]:tries){
  const rows=attempt(s,{...o,frontRun,cuts,inner},plan,runs,look,opt);
  if(rows){
   const lost=[];
   if((cuts||o.skin)&&base.shutters&&!opt.shutters)lost.push('shutters');
   if(o.skin&&!cuts)lost.push(...thinned(o,runs,base,opt,frontRun));
   if(lost.length)(rows.suppressed??=[]).push(...lost);
   return rows;
  }
 }
 throw Error('Outline building is too large for one live section. Use fewer storeys or a simpler outline.');
}
