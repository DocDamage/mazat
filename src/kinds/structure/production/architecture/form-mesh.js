// Sealed module shapes for regional forms: roof planes with courses or tile
// ribs, log walls, arched spandrels and window grids. Each returns points,
// normals, uvs and one index list per colour slot (0 wall, 1 inner, 2 trim).
export function sheet(){
 const pos=[],nor=[],uv=[],slots=[[],[],[]];
 // Add a flat polygon that faces along `out`. Collapsed corners are dropped.
 const face=(points,out,slot=0)=>{
  let p=points.filter((a,i)=>{const b=points[(i+1)%points.length];return Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])>1e-6});
  if(p.length<3)return;
  const n=[0,0,0];for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];n[0]+=(a[1]-b[1])*(a[2]+b[2]);n[1]+=(a[2]-b[2])*(a[0]+b[0]);n[2]+=(a[0]-b[0])*(a[1]+b[1])}
  const l=Math.hypot(...n);if(l<1e-10)return;
  const flip=n[0]*out[0]+n[1]*out[1]+n[2]*out[2]<0;if(flip)p=p.slice().reverse();
  const unit=n.map(v=>(flip?-v:v)/l),base=pos.length/3,axis=Math.abs(unit[2])>.5?[0,1]:Math.abs(unit[1])>.5?[0,2]:[2,1];
  for(const q of p){pos.push(...q);nor.push(...unit);uv.push(q[axis[0]]+.5,q[axis[1]]+.5)}
  for(let i=1;i<p.length-1;i++)slots[slot].push(base,base+i,base+i+1);
 };
 // Draw everything added since `from` a hair towards its own middle.
 const shrink=(from,k)=>{const lo=[9e9,9e9,9e9],hi=[-9e9,-9e9,-9e9];for(let i=from;i<pos.length;i++){lo[i%3]=Math.min(lo[i%3],pos[i]);hi[i%3]=Math.max(hi[i%3],pos[i])}for(let i=from;i<pos.length;i++){const c=(lo[i%3]+hi[i%3])/2;pos[i]=c+(pos[i]-c)*(1-k)}};
 return {face,shrink,count:()=>pos.length,done:()=>({pos,nor,uv,slots})};
}
const tone=k=>k%7===2||k%5===3?1:0;
// Courses run across the slope. `lap` sets how far each tail stands proud;
// `round` gives logs, shaped on both faces.
function courses([w,h,d],{taper=1,apex=0,n,lap,round=false,even=false}){
 const s=sheet(),line=[],half=v=>{const t=v/h+.5;return {c:apex*w*t,r:w/2*(1-t)+taper*w/2*t}};
 for(let k=0;k<n;k++){
  const a=-h/2+h*k/n,b=-h/2+h*(k+1)/n,l=h/n;
  if(round)line.push([a,d/2-lap,k,2],[a+l*.22,d/2-lap*.15,k,0],[a+l*.5,d/2,k,0],[a+l*.78,d/2-lap*.15,k,0]);
  else line.push([a,d/2,k,0],[b-Math.min(.02,l*.15),d/2-lap,k,2]);
 }
 line.push([h/2,d/2-lap,n-1,0]);
 const at=([v,z],side,back)=>{const q=half(v);return [q.c+side*q.r,v,back?(round?-z:-d/2):z]};
 for(let i=0;i<line.length-1;i++){
  const a=line[i],b=line[i+1],slot=a[3]===2?2:even?0:tone(a[2]);
  s.face([at(a,-1),at(a,1),at(b,1),at(b,-1)],[0,round?0:.2,1],slot);
  s.face([at(a,-1,1),at(a,1,1),at(b,1,1),at(b,-1,1)],[0,0,-1],round?slot:1);
  for(const x of [-1,1])s.face([at(a,x),at(b,x),at(b,x,1),at(a,x,1)],[x,0,0],2);
 }
 const a=line[0],b=line.at(-1);
 s.face([at(a,-1),at(a,1),at(a,1,1),at(a,-1,1)],[0,-1,0],2);s.face([at(b,-1),at(b,1),at(b,1,1),at(b,-1,1)],[0,1,0],2);
 return s.done();
}
// Round tile rows run up the slope and are cut to a hip's slanted edges.
function ribs([w,h,d],{taper=1,apex=0,n,lap}){
 const s=sheet(),tl=apex*w-taper*w/2,tr=apex*w+taper*w/2;
 const top=x=>x<tl-1e-9?-h/2+h*(x+w/2)/(tl+w/2):x>tr+1e-9?-h/2+h*(w/2-x)/(w/2-tr):h/2;
 const height=x=>{const t=((x+w/2)/w*n)%1;return d/2-lap+lap*(t<.2?t/.2:t<.7?1:t<.9?(.9-t)/.2:0)};
 const xs=[...new Set([-w/2,w/2,tl,tr,...Array.from({length:n},(_,k)=>[0,.2,.7,.9].map(f=>-w/2+w*(k+f)/n)).flat()].map(x=>Math.round(x*1e5)/1e5))].sort((a,b)=>a-b).filter((x,i,l)=>!i||x-l[i-1]>1e-4);
 xs[0]=-w/2;xs[xs.length-1]=w/2;
 const P=(x,v,z)=>[x,v,z];
 for(let i=0;i<xs.length-1;i++){
  const a=xs[i],b=xs[i+1],za=height(a),zb=i===xs.length-2?d/2-lap:height(b),ta=top(a),tb=top(b),k=Math.floor(((a+b)/2+w/2)/w*n),f=(((a+b)/2+w/2)/w*n)%1;
  s.face([P(a,-h/2,za),P(b,-h/2,zb),P(b,tb,zb),P(a,ta,za)],[0,0,1],f>.9?2:tone(k));
  s.face([P(a,-h/2,-d/2),P(b,-h/2,-d/2),P(b,tb,-d/2),P(a,ta,-d/2)],[0,0,-1],1);
  s.face([P(a,-h/2,za),P(b,-h/2,zb),P(b,-h/2,-d/2),P(a,-h/2,-d/2)],[0,-1,0],2);
  s.face([P(a,ta,za),P(b,tb,zb),P(b,tb,-d/2),P(a,ta,-d/2)],[ta<tb-1e-6?-1:ta>tb+1e-6?1:0,1,0],2);
 }
 for(const [x,z,o] of [[-w/2,height(-w/2),-1],[w/2,d/2-lap,1]])s.face([P(x,-h/2,z),P(x,top(x),z),P(x,top(x),-d/2),P(x,-h/2,-d/2)],[o,0,0],2);
 return s.done();
}
// The wall that is left above a round or pointed arch in a square opening.
function spandrel([w,h,d],{n=10,crown=.04,pointed=false}){
 const s=sheet(),pts=Array.from({length:n+1},(_,i)=>{const c=-Math.cos(Math.PI*i/n),y=pointed?Math.max(0,1-Math.abs(c)**1.35):Math.sqrt(Math.max(0,1-c*c));return [c*w/2,-h/2+(h-crown)*y]});
 for(let i=0;i<n;i++){
  const [a,ya]=pts[i],[b,yb]=pts[i+1];
  for(const z of [-1,1])s.face([[a,ya,z*d/2],[b,yb,z*d/2],[b,h/2,z*d/2],[a,h/2,z*d/2]],[0,0,z],0);
  s.face([[a,ya,-d/2],[b,yb,-d/2],[b,yb,d/2],[a,ya,d/2]],[0,-1,0],2);
  s.face([[a,h/2,-d/2],[b,h/2,-d/2],[b,h/2,d/2],[a,h/2,d/2]],[0,1,0],0);
 }
 for(const x of [-1,1])s.face([[x*w/2,-h/2,-d/2],[x*w/2,h/2,-d/2],[x*w/2,h/2,d/2],[x*w/2,-h/2,d/2]],[x,0,0],0);
 return s.done();
}
// A frame with nx by ny open panes: sashes, lattices, railings.
function grid([w,h,d],{nx,ny,bar,frame}){
 const s=sheet(),line=(l,n)=>{const out=[-l/2],gap=(l-2*frame-(n-1)*bar)/n;let p=-l/2+frame;for(let i=0;i<n;i++){out.push(p,p+gap);p+=gap+bar}out.push(l/2);return out};
 const xs=line(w,nx),ys=line(h,ny),open=(i,j)=>i<0||j<0||i>=xs.length-1||j>=ys.length-1||i%2===1&&j%2===1;
 if(xs.some((x,i)=>i&&x-xs[i-1]<.004)||ys.some((y,i)=>i&&y-ys[i-1]<.004))throw Error('Grid bars leave no panes');
 for(let j=0;j<ys.length-1;j++)for(let i=0;i<xs.length-1;i++){
  if(open(i,j))continue;const [a,b,c,e]=[xs[i],xs[i+1],ys[j],ys[j+1]];
  for(const z of [-1,1])s.face([[a,c,z*d/2],[b,c,z*d/2],[b,e,z*d/2],[a,e,z*d/2]],[0,0,z],0);
  for(const [x,o,q] of [[a,-1,open(i-1,j)],[b,1,open(i+1,j)]])if(q)s.face([[x,c,-d/2],[x,e,-d/2],[x,e,d/2],[x,c,d/2]],[o,0,0],2);
  for(const [y,o,q] of [[c,-1,open(i,j-1)],[e,1,open(i,j+1)]])if(q)s.face([[a,y,-d/2],[b,y,-d/2],[b,y,d/2],[a,y,d/2]],[0,o,0],2);
 }
 return s.done();
}
export function formMesh(size,form,lod=0){
 const less=n=>Math.max(1,lod===0?n:lod===1?Math.ceil(n/3):1),f=form;
 if(f.kind==='courses')return courses(size,{...f,n:less(f.n),lap:Math.min(f.lap,size[2]*.6)});
 if(f.kind==='ribs')return lod<2?ribs(size,{...f,n:less(f.n),lap:Math.min(f.lap,size[2]*.6)}):courses(size,{...f,n:1,lap:.01});
 if(f.kind==='spandrel')return spandrel(size,{...f,n:[10,6,4][lod]});
 if(f.kind==='grid')return grid(size,lod?{...f,nx:Math.max(1,Math.ceil(f.nx/(lod*2))),ny:Math.max(1,Math.ceil(f.ny/(lod*2)))}:f);
 throw Error('Unknown form '+f.kind);
}
