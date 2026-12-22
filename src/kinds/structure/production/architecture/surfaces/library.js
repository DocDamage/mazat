import {clamp,step,hash,value,fbm,cells} from './noise.js';
// Painted surfaces for buildings. Each is a seamless tile of real size (metres)
// that multiplies the module's own colour. `at` returns gain (brightness),
// warm (shift towards amber or, below zero, blue) and h (relief, metres).
const rows=(v,n)=>{const y=v*n,k=Math.floor(y);return [((k%n)+n)%n,y-k]};
// Fine paint strokes that follow a direction.
const stroke=(u,v,nx,ny,seed)=>(fbm(u,v,nx,ny,seed,3)-.5);
const weather=(u,v,s)=>(fbm(u,v,3,3,s,4)-.5);
// Overlapping roof units: n rows of m units, each row half a unit along.
function lapped(u,v,{n,m,seed,round=0,gap=.035,vary=.34,lift=.012}){
 const [k,f]=rows(v,n),shift=(k%2)*.5+hash(k,0,seed)*.18,x=u*m+shift,i=Math.floor(x),q=x-i,id=((i%m)+m)%m;
 const r=hash(id,k,seed+3),drop=(hash(id,k,seed+5)-.5)*.06+round*(1-Math.sqrt(Math.max(0,1-(2*q-1)**2)));
 const low=f-.05-drop,side=Math.min(q,1-q);
 // Below its own tail a unit shows the one underneath, in shadow.
 if(low<0){const s=clamp(-low/.1);return {gain:.3+.14*s,warm:-.03,h:0}}
 const joint=step(0,gap,side),tail=1-step(0,.07,low),high=1-step(.62,1,f)*.3;
 const face=(r-.5)*vary+stroke(u,v,m*2,n*5,seed+9)*.24+stroke(u,v,m*9,n*3,seed+11)*.16;
 return {gain:(.96+face+tail*.2)*high*(.5+.5*joint),warm:(hash(id,k,seed+7)-.5)*.26+weather(u,v,seed)*.16,h:lift*(1-f)*joint+.002*r+stroke(u,v,m*6,n*4,seed+2)*.003};
}
function boards(u,v,{n,seed,gap=.05,bevel=0,vary=.1,grain=1}){
 const [k,f]=rows(v,n),off=hash(k,1,seed),x=u*2+off,b=Math.floor(x)%2,e=x-Math.floor(x),butt=step(0,.003,Math.min(e,1-e));
 const r=hash(k,b,seed+2),wave=value(u,v,5,n*2,seed+4)*.5,lines=stroke(u+wave*.004,v,7,n*13,seed+6),fine=stroke(u,v,26,n*26,seed+8);
 const shadow=bevel?step(.8,1,f):0,edge=step(0,gap,f)*step(0,gap*.5,1-f),light=bevel?(1-step(0,.09,f))*.13:.05*(1-step(0,.14,1-f));
 return {gain:(.98+(r-.5)*vary+(lines*.34+fine*.2)*grain+light)*(1-shadow*.5)*(.5+.5*edge)*(.72+.28*butt),warm:(r-.5)*.08*grain+lines*.12*grain,h:(bevel?.014*(1-f):.006*edge)+lines*.004*grain};
}
function stones(u,v,{nx,ny,seed,jitter,stagger=0,joint=.09,vary=.34,dome=.03,mortar=.62}){
 const wob=.012,p=u+(fbm(u,v,9,9,seed+1,3)-.5)*wob,q=v+(fbm(u,v,9,9,seed+2,3)-.5)*wob,c=cells(p,q,nx,ny,seed,jitter,stagger),r=hash(c.id,3,seed);
 const body=step(joint*.45,joint*1.5,c.edge),rough=fbm(u,v,nx*4,ny*4,seed+5,4)-.5,lit=clamp(.5+c.dy*.55-c.dx*.3,0,1);
 if(body<=0)return {gain:mortar+rough*.2,warm:.05,h:0};
 return {gain:mortar*(1-body)+body*(.76+(r-.5)*vary+rough*.42+lit*.32),warm:(hash(c.id,4,seed)-.45)*.3*body+rough*.1,h:dome*body*(.55+.45*step(0,.55,c.edge))+rough*.008};
}
function blocks(u,v,{n,m,seed,joint=.05,vary=.3,mortar=1.12,round=.25,warmth=.18,relief=.012}){
 const [k,f]=rows(v,n),x=u*m+(k%2)*.5+(hash(k,0,seed)-.5)*.1,i=Math.floor(x),q=x-i,id=((i%m)+m)%m,ratio=n/m,r=hash(id,k,seed+1);
 const wob=(fbm(u,v,m*2,n*2,seed+3,3)-.5)*(warmth>.2?.07:.05),dx=Math.min(q,1-q)*ratio+wob,dy=Math.min(f,1-f)+wob,d=dx<round&&dy<round?round-Math.hypot(round-dx,round-dy):Math.min(dx,dy);
 const body=step(joint*.5,joint*1.6,d),rough=fbm(u,v,m*4,n*4,seed+5,4)-.5,edge=(1-step(joint*1.5,joint*4,1-f))*.16-(1-step(joint*1.5,joint*4,f))*.14;
 return {gain:(1-body)*(mortar+rough*.2)+body*(.92+(r-.5)*vary+rough*.36+edge),warm:body*(hash(id,k,seed+2)-.5)*warmth+(1-body)*-.02,h:relief*body+rough*.004,grey:1-body};
}
function wood(u,v,{seed,deep=1}){
 const bend=(fbm(u,v,3,4,seed,3)-.5)*.05,g=v+bend,rings=stroke(u,g,3,26,seed+2),fine=stroke(u,g,12,110,seed+4),crack=step(.70,.78,fbm(u,g,4,44,seed+6,2));
 return {gain:(1+rings*.6*deep+fine*.4*deep)*(1-crack*.42*deep),warm:rings*.3*deep+.02,h:rings*.006-crack*.006+fine*.002};
}
function plaster(u,v,{seed,crack=.5,patch=1}){
 const a=weather(u,v,seed),b=fbm(u,v,14,14,seed+3,4)-.5,brush=stroke(u,v,30,12,seed+5),p=u+(fbm(u,v,7,7,seed+8,4)-.5)*.09,q=v+(fbm(u,v,7,7,seed+9,4)-.5)*.09;
 const c=cells(p,q,4,4,seed+11,.95),line=(1-step(0,.02,c.edge))*step(.52,.62,value(u,v,4,4,seed+13)),worn=step(.6,.66,fbm(u,v,5,5,seed+15,4))*patch;
 return {gain:1+a*.24+b*.18+brush*.1-line*.42*crack-worn*.07,warm:a*.22+worn*.07,h:b*.007+a*.01-line*.006*crack-worn*.003};
}
const S=(size,at,rough=.88,relief=1,level=.62)=>({size,at,rough,relief,level});
// Red brick with pale mortar keeps its own colours.
const bricked=(u,v,q)=>{const b=blocks(u,v,q),m=b.grey;return {...b,own:[[.36,.105,.06],[.5,.43,.34]].reduce((a,c,i)=>a.map((x,k)=>x+c[k]*(i?m:1-m)),[0,0,0])}};
export const SURFACES={
 slate:S([2.4,2.4],(u,v)=>lapped(u,v,{n:10,m:7,seed:11,vary:.4})),
 shingle:S([2.4,2.4],(u,v)=>lapped(u,v,{n:11,m:9,seed:23,vary:.28,gap:.03})),
 tile:S([2.4,2.4],(u,v)=>lapped(u,v,{n:11,m:11,seed:31,round:.12,vary:.85,gap:.05,lift:.02}),.8),
 scallop:S([1.6,1.6],(u,v)=>lapped(u,v,{n:9,m:9,seed:41,round:.62,vary:.26,gap:.03})),
 shake:S([2.4,2.4],(u,v)=>lapped(u,v,{n:9,m:14,seed:47,vary:.38,gap:.05,lift:.02})),
 clapboard:S([2.6,2.6],(u,v)=>boards(u,v,{n:16,seed:53,bevel:1,vary:.07,grain:.42}),.8,1,.85),
 siding:S([2.6,2.6],(u,v)=>boards(u,v,{n:14,seed:59,bevel:1,vary:.2,grain:1.15})),
 plank:S([2,2],(u,v)=>boards(v,u,{n:12,seed:61,gap:.06,vary:.22,grain:1.1})),
 floor:S([2.4,2.4],(u,v)=>boards(u,v,{n:15,seed:67,gap:.04,vary:.24,grain:.9}),.5),
 paint:S([2,2],(u,v)=>{const w=wood(v,u,{seed:71,deep:.22}),x=weather(u,v,72);return {gain:w.gain+x*.07,warm:w.warm*.5+x*.05,h:w.h*.35}},.7,1,.88),
 timber:S([2,2],(u,v)=>wood(v,u,{seed:73,deep:1.1})),
 timber_flat:S([2,2],(u,v)=>wood(u,v,{seed:79,deep:1.1})),
 brick:S([1.92,1.92],(u,v)=>bricked(u,v,{n:24,m:8,seed:83,joint:.075,vary:.46,mortar:1,round:.12,warmth:.24,relief:.006}),.9,1,1),
 pantile:S([2.52,2.52],(u,v)=>lapped(u,v,{n:8,m:7,seed:37,vary:.4,gap:.03,lift:.012}),.8),
 block:S([2.4,2.4],(u,v)=>blocks(u,v,{n:10,m:6,seed:89,joint:.05,vary:.34,mortar:.55,round:.2,relief:.02,warmth:.24})),
 fieldstone:S([2.4,2.4],(u,v)=>stones(u,v,{nx:9,ny:10,seed:97,jitter:.72,joint:.1})),
 cobble:S([2.4,2.4],(u,v)=>stones(u,v,{nx:7,ny:8,seed:101,jitter:.6,stagger:1,joint:.11,vary:.3,dome:.045})),
 plaster:S([3.2,3.2],(u,v)=>plaster(u,v,{seed:103}),.95,1,.82),
 adobe:S([3.2,3.2],(u,v)=>plaster(u,v,{seed:107,crack:.12,patch:.5}),.95,1,.82),
 stone:S([2,2],(u,v)=>{const a=weather(u,v,109),b=fbm(u,v,18,18,113,4)-.5,c=step(.62,.72,fbm(u,v,8,8,117,4));return {gain:1+a*.26+b*.44+c*.08,warm:a*.2+c*.12,h:b*.012}}),
 thatch:S([2.4,2.4],(u,v)=>{const [k,f]=rows(v,5),w=(fbm(u,v,8,5,121,3)-.5)*.05,a=stroke(u+w,v,90,4,123),b=stroke(u+w*2,v,34,5,127),r=hash(k,1,129)-.5;return {gain:(1+a*.7+b*.45+r*.06)*(1-(1-step(0,.12,f))*.3),warm:b*.25,h:a*.02+b*.014+.014*(1-f)}}),
 metal:S([2.4,2.4],(u,v)=>{const a=weather(u,v,131),b=stroke(u,v,50,4,133);return {gain:1+a*.2+b*.12,warm:a*.16,h:a*.002}},.45),
 iron:S([1,1],(u,v)=>{const b=fbm(u,v,14,14,137,4)-.5;return {gain:1+b*.55,warm:b*.2,h:b*.006}},.5),
 cloth:S([1,1],(u,v)=>{const a=Math.sin(u*Math.PI*160)*Math.sin(v*Math.PI*160),b=weather(u,v,139);return {gain:1+a*.07+b*.22,warm:b*.1,h:a*.0008}},.95),
 leaf:S([1,1],(u,v)=>{const b=fbm(u,v,9,9,141,4)-.5;return {gain:1+b*.6,warm:b*.35,h:b*.006}},.8),
 // A lit pane: brightest in the middle, so it reads as a lamp and not a card.
 glow:{...S([1,1],(u,v)=>({gain:1+(fbm(u,v,5,5,151,3)-.5)*.3,warm:.1,h:0}),.4),glow:true}
};
export const isSurface=id=>Object.hasOwn(SURFACES,id);
// Each picture is stored at its mean brightness `level`. Module colours are
// divided by it, so a surface keeps the colour it was given.
export const factor=(id,rgb)=>SURFACES[id].own?[1,1,1]:rgb.map(v=>Math.min(1,v/SURFACES[id].level));
SURFACES.brick.own=true;
const srgb=x=>x<=.0031308?x*12.92:1.055*x**(1/2.4)-.055;
export function paintSurface(id,px=1024){
 const s=SURFACES[id];if(!s)throw Error('Unknown surface '+id);
 const n=px*px,gain=new Float32Array(n),warm=new Float32Array(n),height=new Float32Array(n),own=s.own?new Float32Array(n*3):null;let sum=0;
 for(let j=0;j<px;j++)for(let i=0;i<px;i++){
  // Row 0 is the top of the picture, v = 0 its lower edge.
  const r=s.at((i+.5)/px,1-(j+.5)/px),k=j*px+i;gain[k]=r.gain;warm[k]=r.warm;height[k]=r.h;if(own)own.set(r.own,k*3);sum+=Math.max(0,r.gain);
 }
 const mean=sum/n,albedo=new Uint8Array(n*3),normal=new Uint8Array(n*3),cellX=s.size[0]/px,cellY=s.size[1]/px;
 for(let j=0;j<px;j++)for(let i=0;i<px;i++){
  const k=j*px+i,g=Math.max(.03,gain[k]/mean)*s.level,w=warm[k];
  for(const [c,f] of [1+w*.95,1+w*.12,1-w*1.05].entries())albedo[k*3+c]=Math.round(255*srgb(clamp(g*f*(own?own[k*3+c]:1))));
  const L=height[j*px+(i+px-1)%px],R=height[j*px+(i+1)%px],U=height[(j+px-1)%px*px+i],D=height[(j+1)%px*px+i];
  let x=(L-R)/(2*cellX)*s.relief,y=(D-U)/(2*cellY)*s.relief;const cap=Math.hypot(x,y);if(cap>1.4){x*=1.4/cap;y*=1.4/cap}
  const l=Math.hypot(x,y,1);normal[k*3]=Math.round(127.5+127.5*x/l);normal[k*3+1]=Math.round(127.5+127.5*y/l);normal[k*3+2]=Math.round(127.5+127.5/l);
 }
 return {id,px,albedo,normal};
}
