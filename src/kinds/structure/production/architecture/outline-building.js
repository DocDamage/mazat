import {Quaternion,Vector3} from 'three';
import {planner} from './plan.js';
// Buildings that fill a drawn or mapped outline. The outline is squared to its
// main direction and split into up to four rectangular wings. Walls follow the
// squared outline with windows and a front door; each wing carries its own roof.
// Everything is built from closed box and tapered modules like the stock kit.
export const OUTLINE_ROOFS=['flat','parapet','gable','hip','gambrel','mansard','saltbox'];
export const OUTLINE_PORCHES=['none','front'];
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
export function footprint(outline){
 validateOutline(outline);
 let best=0,angle=0;
 for(let i=0;i<outline.length;i++){const a=outline[i],b=outline[(i+1)%outline.length],l=Math.hypot(b[0]-a[0],b[1]-a[1]);if(l>best+EPS){best=l;angle=Math.atan2(b[1]-a[1],b[0]-a[0])}}
 // Keep wings close to the drawn axes: a 0–90° frame is enough for rectangles.
 angle=((angle%(Math.PI/2))+Math.PI/2)%(Math.PI/2);if(angle>Math.PI/4)angle-=Math.PI/2;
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
 const runFrame=run=>{const len=run.to-run.from,mid=(run.from+run.to)/2,inset=run.at-run.out*WALL/2;return {len,mid,pos:t=>run.axis==='u'?[t,inset]:[inset,t],yaw:run.axis==='u'?0:Math.PI/2}};
 const topSupports=new Map(plan.rects.map((_,i)=>[i,[]]));
 for(let level=0;level<n;level++){
  const y=FOUND+RISE*level,h=RISE-SLAB,levelSupports=new Map(plan.rects.map((_,i)=>[i,[]]));
  for(const [ri,run] of runs.entries()){
   const {len,mid,pos,yaw}=runFrame(run),tag='f'+level+'_w'+ri+'_',base=plan.rects.map((r,i)=>overlaps(run,r)?decks[i]:null).filter(Boolean);
   const sup=base.length?base:decks,door=level===0&&run===front;
   let count=len<1.6?0:Math.max(0,Math.floor((len-.6)/opt.bay));
   if(door)count=Math.max(1,count);
   if(opt.sideless&&run!==front)count=0;
   const parts=[];
   if(!count){parts.push(add(tag+'solid',...(([a,b])=>[a,y+h/2,b])(pos(mid)),[len,h,WALL],sup,wallMat,wallPattern,yaw));colour(parts[0],sidingColours)}
   else{
    const ww=Math.min(1.05,opt.bay*.45),top=2.15,sill=.85,doorAt=door?Math.floor(count/2):-1,step=len/count,dw=1.05;
    const opening=i=>i===doorAt?dw:ww;
    let edge=run.from;
    for(let i=0;i<=count;i++){
     const end=i<count?run.from+step*(i+.5)-opening(i)/2:run.to,w=end-edge;
     if(w>.02){const [a,b]=pos((edge+end)/2);parts.push(colour(add(tag+'pier'+i,a,y+top/2,b,[w,top,WALL],sup,wallMat,wallPattern,yaw),sidingColours))}
     if(i<count)edge=end+opening(i);
    }
    const [la,lb]=pos(mid),lintel=colour(add(tag+'lintel',la,y+top+(h-top)/2,lb,[len,h-top,WALL],parts.length?parts:sup,wallMat,wallPattern,yaw),sidingColours);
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
   plan.rects.forEach((r,i)=>{if(overlaps(run,r))levelSupports.get(i).push(...parts)});
  }
  if(level<n-1){
   decks=plan.rects.map((r,i)=>add('deck'+(level+1)+'_'+i,(r.u[0]+r.u[1])/2,y+RISE-SLAB/2,(r.v[0]+r.v[1])/2,[r.u[1]-r.u[0],SLAB,r.v[1]-r.v[0]],levelSupports.get(i).length?levelSupports.get(i):decks,'wood','plain'));
  }else for(const [i,list] of levelSupports)topSupports.set(i,list.length?list:[decks[i]]);
 }
 const yTop=FOUND+n*RISE-SLAB,roofColours=paint(roofColour),trimColours=look&&paint(look.trim);
 let ridgeTop=yTop,ridgeId=null;
 for(const [i,r] of plan.rects.entries()){
  const sup=topSupports.get(i),along=r.u[1]-r.u[0]>=r.v[1]-r.v[0];
  const A=along?r.u[1]-r.u[0]:r.v[1]-r.v[0],Bw=along?r.v[1]-r.v[0]:r.u[1]-r.u[0],cu=(r.u[0]+r.u[1])/2,cv=(r.v[0]+r.v[1])/2,o=.3;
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
  const slope=type==='hip'?30:type==='saltbox'?38:35,t=Math.tan(slope*Math.PI/180);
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
 if(o.chimney&&opt.extras){
  const along=main.u[1]-main.u[0]>=main.v[1]-main.v[0],off=(along?main.u[1]-main.u[0]:main.v[1]-main.v[0])*.28;
  const [u,v]=along?[(main.u[0]+main.u[1])/2+off,(main.v[0]+main.v[1])/2]:[(main.u[0]+main.u[1])/2,(main.v[0]+main.v[1])/2+off];
  const hgt=ridgeTop-yTop+.9;
  add('chimney',u,yTop+hgt/2,v,[.75,hgt,.75],topSupports.get(0),'brick','brick',0,{colors:look&&{mat_ext:look.brick,mat_int:shade(look.brick,.85),mat_trim:'#d8d0c4'}});
 }
 // Widow's walk: a railed platform on the main ridge.
 if(o.widowsWalk&&opt.extras&&ridgeId){
  const [u,v]=[(main.u[0]+main.u[1])/2,(main.v[0]+main.v[1])/2],y=ridgeTop+.12,deck=add('walk',u,y,v,[2,.1,2],[ridgeId],'wood','plain',0,{colors:trimColours});
  const posts=[];for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]])posts.push(add('walkpost'+posts.length,u+a*.95,y+.5,v+b*.95,[.08,.9,.08],[deck],'wood','plain',0,{colors:trimColours}));
  for(let k=0;k<4;k++){const [a,b]=[[0,-1],[1,0],[0,1],[-1,0]][k];add('walkrail'+k,u+a*.95,y+.9,v+b*.95,a?[.07,.07,1.9]:[1.9,.07,.07],[posts[k],posts[(k+1)%4]],'wood','plain',0,{colors:trimColours})}
 }
 // Front porch with posts, a beam and a lean-to roof, in the front run's frame:
 // t runs along the wall, n points out of it.
 if(o.porch==='front'&&front&&opt.extras){
  const {len,mid}=runFrame(front),plen=Math.min(len-.2,Math.max(3,len*.7)),depth=2,out=front.out;
  const at=(t,n)=>front.axis==='u'?[mid+t,front.at+out*n]:[front.at+out*n,mid+t];
  const span=(along,across)=>front.axis==='u'?[along,across]:[across,along];
  const yawOut=(front.axis==='u'?0:Math.PI/2)+(out<0?Math.PI:0);
  const [du,dv]=at(0,depth/2),[sx,sz]=span(plen,depth),deck=add('porch',du,FOUND/2,dv,[sx,FOUND,sz],[],'wood','vertical',0,{colors:trimColours});
  const count=Math.max(2,Math.round(plen/2.6)+1),posts=[];
  for(let i=0;i<count;i++){const [pu,pv]=at(-plen/2+.15+(plen-.3)*i/(count-1),depth-.15);posts.push(add('porchpost'+i,pu,FOUND+1.25,pv,[.16,2.5,.16],[deck],'wood','plain',0,{shape:'round',colors:trimColours}))}
  const [bu,bv]=at(0,depth-.15),[bx,bz]=span(plen,.2),beam=add('porchbeam',bu,FOUND+2.58,bv,[bx,.16,bz],posts,'wood','plain',0,{colors:trimColours});
  const high=FOUND+RISE-SLAB-.05,low=FOUND+2.7,run=depth+.2,slant=Math.hypot(run,high-low),[ru,rv]=at(0,run/2);
  add('porchroof',ru,(high+low)/2,rv,[plen+.3,.12,slant],[beam],'wood','horizontal',yawOut,{pitch:-Math.atan2(low-high,run),colors:roofColours});
  const [su,sv]=at(0,depth+.3),[tx,tz]=span(1.4,.5);
  add('porchstep',su,.08,sv,[tx,.16,tz],[],'stone','plain',0,{colors:look&&paint(look.foundation)});
 }
 return rows.length>BUDGET?null:rows;
}
export function outlinePlan(s,options={}){
 const o={floors:2,roof:'gable',porch:'none',widowsWalk:false,chimney:false,seed:1,front:null,detail:'full',...options};
 if(!['full','low'].includes(o.detail))throw Error('Outline detail is full or low');
 if(!Number.isInteger(o.floors)||o.floors<1||o.floors>4)throw Error('Outline buildings have 1–4 storeys');
 if(!OUTLINE_ROOFS.includes(o.roof))throw Error('Unknown outline roof');
 if(!OUTLINE_PORCHES.includes(o.porch))throw Error('Unknown porch');
 if(typeof o.widowsWalk!=='boolean'||typeof o.chimney!=='boolean'||!Number.isInteger(o.seed)||o.seed<0||o.seed>2**31)throw Error('Invalid outline building options');
 if(o.front!==null&&(!Number.isInteger(o.front)||o.front<0||o.front>=o.outline?.length))throw Error('Front must be an outline edge');
 const plan=footprint(o.outline),runs=wallRuns(plan);
 if(!runs.length)throw Error('Outline has no walls');
 // Front run: closest to the chosen edge's midpoint, or the longest run.
 const c=Math.cos(plan.angle),sn=Math.sin(plan.angle),toLocal=([x,z])=>[x*c+z*sn-plan.shift[0],-x*sn+z*c-plan.shift[1]];
 let frontRun=runs.reduce((best,r,i)=>r.to-r.from>runs[best].to-runs[best].from+EPS?i:best,0);
 if(o.front!==null){
  const a=o.outline[o.front],b=o.outline[(o.front+1)%o.outline.length],m=toLocal([(a[0]+b[0])/2,(a[1]+b[1])/2]);
  frontRun=runs.reduce((best,r,i)=>{const d=x=>{const t=Math.max(x.from,Math.min(x.to,x.axis==='u'?m[0]:m[1])),p=x.axis==='u'?[t,x.at]:[x.at,t];return Math.hypot(p[0]-m[0],p[1]-m[1])};return d(r)<d(runs[best])?i:best},0);
 }
 const look=LOOKS[s.style]??null,base={roof:o.roof,shutters:!!look&&o.detail!=='low',extras:true,sideless:false,bay:look?.bay??3};
 // Fewer windows, then no shutters, then no extras, until the house fits.
 const tries=[base,{...base,shutters:false},{...base,shutters:false,bay:3.4},{...base,shutters:false,bay:4.5},{...base,shutters:false,bay:6},{...base,shutters:false,bay:6,extras:false},{...base,shutters:false,bay:6,extras:false,sideless:true}];
 for(const opt of tries){const rows=attempt(s,{...o,frontRun},plan,runs,look,opt);if(rows)return rows}
 throw Error('Outline building is too large for one live section. Use fewer storeys or a simpler outline.');
}
