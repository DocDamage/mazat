import {packGlb} from '../../../static-container.js';
import {linearColor} from '../../../glb.js';
import {SURFACES,factor} from './library.js';
import {hash,value} from './noise.js';
// Planting and yard around one house: a separate model for scenes and pictures.
// It carries no structure, takes no damage and is not part of any kit.
const TAU=Math.PI*2,add=(a,b,k=1)=>a.map((v,i)=>v+b[i]*k),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>{const l=Math.hypot(...a)||1;return a.map(v=>v/l)};
export function garden(kind,{half=[4,3.5],porch=false}={}){
 let seed=[...kind].reduce((a,c)=>a*31+c.charCodeAt(0)|0,7)>>>0||1;const r=()=>(seed=(seed*48271)%2147483647)/2147483647,pick=a=>a[Math.floor(r()*a.length)],span=(a,b)=>a+(b-a)*r();
 const mats=new Map(),bin=(colour,surface='leaf')=>{const k=colour+surface;if(!mats.has(k))mats.set(k,{colour,surface,p:[],n:[],t:[],i:[]});return mats.get(k)};
 const face=(m,pts,nor,uv)=>{const b=m.p.length/3;for(const [i,p] of pts.entries()){m.p.push(...p);m.n.push(...(Array.isArray(nor[0])?nor[i]:nor));m.t.push(...(uv?uv[i]:[(p[0]+p[1]*.3)/SURFACES[m.surface].size[0],(p[2]+p[1])/SURFACES[m.surface].size[1]]))}for(let i=1;i<pts.length-1;i++)m.i.push(b,b+i,b+i+1)};
 // A folded leaf that hangs along d, lit by the normal n of its clump.
 const leaf=(m,at,d,n,l,w)=>{const s=unit(cross(d,n)),up=unit(add(n,[0,.35,0]));face(m,[at,add(add(at,d,l*.45),s,w),add(at,d,l),add(add(at,d,l*.45),s,-w)],up)};
 const ball=(m,at,R,squash=1,rough=0,rings=6,sides=9)=>{const P=(i,j)=>{const a=Math.PI*i/rings,b=TAU*j/sides,k=1+rough*(hash(i,j%sides,Math.round(at[0]*97))-.5);const n=[Math.sin(a)*Math.cos(b),Math.cos(a),Math.sin(a)*Math.sin(b)];return [[at[0]+n[0]*R*k,at[1]+n[1]*R*k*squash,at[2]+n[2]*R*k],n]};for(let i=0;i<rings;i++)for(let j=0;j<sides;j++){const q=[P(i,j),P(i,j+1),P(i+1,j+1),P(i+1,j)];face(m,q.map(x=>x[0]),q.map(x=>x[1]))}};
 const tube=(m,a,b,ra,rb,sides=8)=>{const d=unit(add(b,a,-1)),x=unit(cross(d,Math.abs(d[1])>.9?[1,0,0]:[0,1,0])),y=cross(d,x),l=Math.hypot(...add(b,a,-1)),s=SURFACES[m.surface].size;for(let j=0;j<sides;j++){const q=[[a,ra,j,0],[a,ra,j+1,0],[b,rb,j+1,l],[b,rb,j,l]].map(([c,R,k,v])=>{const t=TAU*k/sides,n=add(x.map(e=>e*Math.cos(t)),y,Math.sin(t));return [add(c,n,R),n,[k/sides*TAU*ra/s[0],v/s[1]]]});face(m,q.map(e=>e[0]),q.map(e=>e[1]),q.map(e=>e[2]))}};
 const slab=(m,pts,y0,y1)=>{const c=pts.reduce((a,p)=>add(a,[p[0]/pts.length,0,p[1]/pts.length]),[0,0,0]);face(m,pts.map(([x,z])=>[x,y1,z]),[0,1,0]);for(let i=0;i<pts.length;i++){const a=pts[i],b=pts[(i+1)%pts.length],n=unit([(a[0]+b[0])/2-c[0],.25,(a[1]+b[1])/2-c[2]]);face(m,[[a[0],y0,a[1]],[b[0],y0,b[1]],[b[0],y1,b[1]],[a[0],y1,a[1]]],n)}};
 const block=(m,x0,y0,z0,x1,y1,z1)=>slab(m,[[x0,z1],[x1,z1],[x1,z0],[x0,z0]],y0,y1);
 const GREEN=['#3f6b22','#568a2b','#75a636','#2f5520'];
 // Leaves on the shell of a clump, shaded from dark inside to light on top.
 const clump=(at,R,h,n,{size=.12,tones=GREEN,wide=.42}={})=>{for(let i=0;i<n;i++){const a=r()*TAU,u=span(-.35,1),q=Math.sqrt(Math.max(0,1-u*u)),nor=[q*Math.cos(a),u,q*Math.sin(a)],k=span(.72,1.04),p=[at[0]+nor[0]*R*k,at[1]+nor[1]*h*k,at[2]+nor[2]*R*k];const lit=u*.5+k*1.2+r()*.5-1;leaf(bin(tones[lit>.78?2:lit>.42?1:lit>.1?0:3]),p,unit([nor[0]+span(-.7,.7),span(-.7,.4),nor[2]+span(-.7,.7)]),nor,size*span(.7,1.3),size*wide*.5)}};
 const head=(at,R,colours,n=34)=>{for(let i=0;i<n;i++){const a=r()*TAU,u=span(-.3,1),q=Math.sqrt(1-u*u),nor=[q*Math.cos(a),u,q*Math.sin(a)],p=add(at,nor,R),s=unit(cross(nor,[0,1,.1])),t=cross(nor,s),w=R*.34,turn=r()*TAU,e=[0,1,2,3,4].map(k=>{const b=turn+TAU*k/5;return add(add(p,s,w*Math.cos(b)),t,w*Math.sin(b))});face(bin(colours[u>.45?0:u>0?1:2],'paint'),e,nor)}};
 const shrub=(x,z,R,h,flower,count=10,size=.13)=>{clump([x,h*.5,z],R,h*.56,Math.round(520*R*(h+.4)),{size:.15});if(flower)for(let i=0;i<count;i++){const a=r()*TAU,u=span(.05,.98),q=Math.sqrt(1-u*u);head([x+q*Math.cos(a)*R,h*.5+u*h*.56,z+q*Math.sin(a)*R],size*span(.8,1.15),flower)}};
 const BLUE=['#8fb4f0','#5f86dc','#3f5fb4'],PINK=['#f3a3d6','#dd6fb8','#a8458c'],WHITE=['#fffdf2','#f1ead2','#cfc7a8'],ROSE=['#f7b0b4','#e87c88','#b84a5c'],YELLOW=['#ffe36a','#f5c52f','#c9921a'];
 const daisies=(x,z,R,n)=>{for(let i=0;i<n;i++){const a=r()*TAU,d=R*Math.sqrt(r()),h=span(.18,.42),p=[x+Math.cos(a)*d,h,z+Math.sin(a)*d];tube(bin(GREEN[0]),[p[0],0,p[2]],p,.006,.005,3);for(let k=0;k<9;k++){const b=TAU*k/9;leaf(bin('#fffdf4','paint'),p,unit([Math.cos(b),.15,Math.sin(b)]),[0,1,0],.05,.011)}ball(bin('#f2b41f','paint'),add(p,[0,.008,0]),.014,.6,0,3,6)}};
 const spikes=(x,z,n,colours,h=.7)=>{for(let i=0;i<n;i++){const a=r()*TAU,d=span(0,.34),X=x+Math.cos(a)*d,Z=z+Math.sin(a)*d,H=h*span(.7,1.15);tube(bin(GREEN[0]),[X,0,Z],[X,H,Z],.008,.005,3);for(let k=0;k<26;k++){const t=k/26,b=k*2.4;leaf(bin(pick(colours),'paint'),[X,H*(.38+.62*t),Z],unit([Math.cos(b),.25,Math.sin(b)]),[Math.cos(b),.4,Math.sin(b)],.075*(1.15-t),.022*(1.2-t))}for(let k=0;k<7;k++){const b=r()*TAU;leaf(bin(pick(GREEN)),[X,.05,Z],unit([Math.cos(b),.9,Math.sin(b)]),[Math.cos(b),.5,Math.sin(b)],.26,.03)}}};
 const fern=(x,z,R)=>{for(let i=0;i<13;i++){const a=TAU*i/13+r()*.3,L=R*span(.8,1.15);for(let k=0;k<15;k++){const t=k/15,q=[x+Math.cos(a)*L*t,.06+R*.95*Math.sin(t*2.3)*.75,z+Math.sin(a)*L*t],l=L*.3*Math.sin(Math.PI*(.12+t*.86));for(const s of [-1,1])leaf(bin(pick(['#5c9430','#7db03c','#47791f'])),q,unit([-Math.sin(a)*s+Math.cos(a)*.35,-.12,Math.cos(a)*s+Math.sin(a)*.35]),[0,1,0],l,l*.14+.008)}}};
 const rock=(x,z,R)=>{ball(bin('#8e8577','stone'),[x,R*.25,z],R,.62,.3,7,11);clump([x,R*.62,z],R*.5,.03,24,{size:.05,tones:['#6f8a35','#86a03f','#93ad4a','#55702a']})};
 // A shade tree: limbs fork four times and carry clumps of leaves at the ends.
 const tree=(x,z,H,{lean=0,tones=['#5e9127','#8cb930','#c4d541','#3e6b1c'],leaves=260,blossom=null}={})=>{const bark=bin('#7a5d45','timber'),ends=[];const grow=(p,d,l,R,k)=>{let a=p,e=d;const n=3;for(let i=0;i<n;i++){e=unit([e[0]+span(-.16,.16),e[1]+.04,e[2]+span(-.16,.16)]);const b=add(a,e,l/n);tube(bark,a,b,R*(1-.13*i),R*(1-.13*(i+1)),k>2?12:7);a=b}if(k===0)return ends.push(a);if(k<3)ends.push(a);const m=k>2?4:3,o=r()*TAU;for(let i=0;i<m;i++){const t=o+TAU*i/m;grow(a,unit([e[0]*.6+Math.cos(t)*.8,e[1]*.62+.22,e[2]*.6+Math.sin(t)*.8]),l*span(.6,.78),R*.58,k-1)}};
  grow([x,-.1,z],unit([lean,1,.05]),H*.36,H*.04,3);for(let i=0;i<6;i++){const a=TAU*i/6+r();tube(bark,[x+Math.cos(a)*H*.075,-.08,z+Math.sin(a)*H*.075],[x+Math.cos(a)*H*.02,H*.09,z+Math.sin(a)*H*.02],H*.018,H*.02,6)}
  for(const e of ends){clump(e,H*.095,H*.07,leaves,{size:.2,tones,wide:.8});if(blossom)for(let i=0;i<9;i++)head(add(e,[span(-1,1)*H*.09,span(-.3,1)*H*.06,span(-1,1)*H*.09]),.06,blossom,9)}};
 const conifer=(x,z,H)=>{tube(bin('#5d4634','timber'),[x,0,z],[x,H,z],H*.022,.02,7);const n=Math.round(H*4.2);for(let i=0;i<n;i++){const t=i/n,y=H*(.1+.9*t),R=(H*.21*(1-t)+.14)*(i%3===0?1.12:i%3===1?.86:.97);for(let j=0;j<12;j++){const a=TAU*(j+r()*.8)/12+i,d=[Math.cos(a),-.22-.3*r(),Math.sin(a)];for(let k=0;k<6;k++){const q=add([x,y,z],d,R*(k+.5)/6),l=.46*(1-k/10);for(const s of [-1,1])leaf(bin(pick(k>3?['#4f8a3e','#6ba046','#3d7638']:['#1f4a2b','#2a5e34'])),q,unit([d[0]*.6-Math.sin(a)*s*.7,-.3,d[2]*.6+Math.cos(a)*s*.7]),[d[0]*.4,1,d[2]*.4],l,.1)}}}};
 const grass=(n,R,keep)=>{for(let i=0;i<n;i++){const a=r()*TAU,d=R*Math.sqrt(r()),x=Math.cos(a)*d,z=Math.sin(a)*d;if(!keep(x,z))continue;const m=bin(value(x/40+.5,z/40+.5,14,14,5)>.5?pick(['#7fae35','#94c040']):pick(['#5c8f2b','#6fa032']));for(let k=0;k<3;k++){const b=r()*TAU;leaf(m,[x+span(-.05,.05),0,z+span(-.05,.05)],unit([Math.cos(b)*.5,1,Math.sin(b)*.5]),[Math.cos(b)*.3,1,Math.sin(b)*.3],span(.07,.17),.012)}}};
 const flag=(x,z,R,m)=>{const n=7,o=r()*TAU;slab(m,Array.from({length:n},(_,i)=>{const a=o-TAU*i/n,d=R*span(.8,1.08);return [x+Math.cos(a)*d*1.15,z+Math.sin(a)*d*.85]}),-.02,.045)};
 const fence=(x0,x1,z,colour='#fbf5e6')=>{const m=bin(colour,'paint'),n=Math.round((x1-x0)/.16);for(let i=0;i<n;i++){const x=x0+(x1-x0)*(i+.5)/n;block(m,x-.045,.1,z-.012,x+.045,.86,z+.012);face(m,[[x-.045,.86,z+.012],[x+.045,.86,z+.012],[x,.95,z+.012]],[0,0,1]);face(m,[[x+.045,.86,z-.012],[x-.045,.86,z-.012],[x,.95,z-.012]],[0,0,-1])}for(const y of [.26,.66])block(m,x0,y,z-.05,x1,y+.07,z-.012);for(const x of [x0,x1]){block(m,x-.075,0,z-.075,x+.075,1.04,z+.075);block(m,x-.1,1.04,z-.1,x+.1,1.09,z+.1);ball(m,[x,1.12,z],.075,.8,0,4,8)}};
 const [X,Z]=half,front=Z+(porch?2:0),door=kind==='colonial'?.44*X:0,house=(x,z,g=.05)=>Math.abs(x)<X+g&&z>-Z-g&&z<front+g,way=(x,z,w=.8)=>z>front&&Math.abs(x-door-(z-front)*(kind==='medieval_european'?0:-.12))<w;
 const paved=kind==='medieval_european',ground=bin(paved?'#a1957f':'#6a9a2f',paved?'cobble':'leaf'),N=48,G=24;
 for(let i=0;i<N;i++)for(let j=0;j<N;j++){const c=[[i,j],[i,j+1],[i+1,j+1],[i+1,j]].map(([a,b])=>[-G+2*G*a/N,0,-G+2*G*b/N]);face(ground,c,[0,1,0])}
 if(paved){
  const verge=(x,z)=>z>front+3.4+Math.sin(x*1.3)*.5||x<-X-3.6+Math.sin(z)*.4||x>X+3.4;
  const lawn=bin('#6f9c33','leaf');for(let i=0;i<240;i++)for(let j=0;j<240;j++){const e=.2,x=-24+i*e,z=-24+j*e;if(verge(x+e/2,z+e/2))face(lawn,[[x,.012,z],[x,.012,z+e],[x+e,.012,z+e],[x+e,.012,z]],[0,1,0])}
  grass(26000,16,(x,z)=>verge(x,z));grass(5000,10,(x,z)=>!house(x,z,.02)&&house(x,z,.24));
  const wall=(x0,z0,x1,z1)=>{const l=Math.hypot(x1-x0,z1-z0),m=bin('#a89c86','block');for(let row=0;row<4;row++){const n=Math.round(l/.45);for(let i=0;i<n;i++){const t=(i+.5+(row%2)*.5)/n;if(t>1)continue;const x=x0+(x1-x0)*t,z=z0+(z1-z0)*t,e=span(.18,.23);block(m,x-(x1!==x0?.21:e),row*.25,z-(z1!==z0?.21:e),x+(x1!==x0?.21:e),row*.25+.24,z+(z1!==z0?.21:e))}}};
  wall(-13,-3,-X-2.4,-3);wall(X+1.8,-3,13,-3);
  shrub(-X-2.2,1.2,.55,.6,YELLOW,12,.05);shrub(X+1.1,front+2.7,1,1.1,YELLOW,24,.06);shrub(X+2.6,front+1.2,.9,1,WHITE,16,.05);shrub(-X-1.6,front+2.9,1,.8,WHITE,22,.05);daisies(2.4,front+.4,.5,26);daisies(X+.8,front+3.6,1,40);
  // Climbing rose at the street corner.
  for(let i=0;i<5;i++){let p=[X-.62+span(-.2,.2),0,front+.16];for(let k=0;k<9;k++){const q=add(p,[span(-.12,.14),span(.2,.27),0]);q[2]=front+span(.14,.24);tube(bin('#6a4a30','timber'),p,q,.016,.013,5);clump(q,.13,.12,16,{size:.1});if(r()<.55)head(add(q,[span(-.1,.1),0,.12]),.07,ROSE,20);p=q}}
  // Barrel and broom beside the door.
  const bx=-2.55,bz=front+.42,oak=bin('#9a6334','timber'),hoop=bin('#4a4846','iron'),R=t=>.27+.065*Math.sin(Math.PI*t);for(let k=0;k<6;k++)tube(oak,[bx,.86*k/6,bz],[bx,.86*(k+1)/6,bz],R(k/6),R((k+1)/6),16);face(bin('#7e4f29','timber'),Array.from({length:16},(_,i)=>[bx+.25*Math.cos(-TAU*i/16),.84,bz+.25*Math.sin(-TAU*i/16)]),[0,1,0]);for(const t of [.12,.3,.68,.88])tube(hoop,[bx,.86*t-.03,bz],[bx,.86*t+.03,bz],R(t)+.012,R(t)+.012,16);
  tube(oak,[-1.95,.45,front+.32],[-1.86,1.5,front+.05],.016,.014,6);for(let i=0;i<70;i++){const a=r()*TAU,q=span(0,.15);tube(bin('#c79a4b','thatch'),[-1.95,.5,front+.32],[-1.97+Math.cos(a)*q,.01,front+.36+Math.sin(a)*q],.012,.005,3)}
  // Bunches of lavender on a peg rail.
  block(oak,1.05,1.9,front,1.6,1.96,front+.05);for(const x of [1.18,1.45])for(let i=0;i<34;i++){const e=[x+span(-.09,.09),span(1.3,1.5),front+span(.06,.16)];tube(bin('#6f9440'),[x,1.88,front+.08],e,.005,.004,3);for(let k=0;k<4;k++)leaf(bin(pick(['#7b5cc4','#9a7ee0']),'paint'),add(e,[0,.05*k-.1,0]),unit([span(-1,1),-.6,span(-.2,1)]),[0,.3,1],.05,.014)}
  tree(-X-3,front+1.6,10,{lean:.14,leaves:260,blossom:WHITE,tones:['#5e9127','#7fae33','#a5c940','#3e6b1c']});tree(X+4.6,-4.5,5.6,{leaves:130,blossom:WHITE});tree(X+8,-7,5.6,{leaves:110,blossom:WHITE});tree(-X-5,-5,5.4,{leaves:120,blossom:WHITE});
 }else{
  const stone=bin(kind==='craftsman'?'#a39a88':'#b0a592','stone');
  if(kind!=='colonial')for(let k=0;k<13;k++){const z=front+1.35+k*.72,c=door-(z-front)*-.0-(z-front)*.12*(kind==='colonial'?1:-1);for(const s of kind==='colonial'?[-.42,.42]:[-.5,.42])flag(c+s+span(-.06,.06),z+span(-.1,.1)+(s>0?.3:0),.46,stone)}
  if(kind==='colonial')for(let k=0;k<17;k++){const z=front+1.25+k*.52,c=door-(z-front)*.12;let x=c-.95+(k%2)*.08;while(x<c+.85){const w=span(.5,.78),e=Math.min(x+w,c+.98);if(e-x>.2)slab(bin(pick(['#b9a990','#a99a84','#c4b59b','#9f927e']),'stone'),[[x+.02,z+.49],[e-.02,z+.49+span(-.02,.02)],[e-.02,z+.02],[x+.02,z+.02+span(-.02,.02)]],-.02,.05);x=e}}
  const path=(x,z)=>{const c=door-(z-front)*.12*(kind==='colonial'?1:-1);return z>front&&Math.abs(x-c)<(z<front+1.1?1.3:.95)};
  grass(46000,17,(x,z)=>!house(x,z)&&!path(x,z));
  if(kind==='colonial'){
   const y=front+.55;for(const [x,z,R,h] of [[-1.7,y,.62,.95],[-.95,y+.15,.5,.75],[X-.55,y+.1,.66,1],[X+.75,2.6,.62,.95]])shrub(x,z,R,h,BLUE,11,.17);
   shrub(-X+.4,y,.42,.5,WHITE,14,.05);shrub(X+1,.6,.6,.75,WHITE,16,.05);shrub(X+4.4,-2,1.5,2.4,WHITE,60,.09);shrub(X+2.6,-4.6,1.2,1.7,null);shrub(-X-1.4,-1,1,1.5,null);shrub(-X-2.6,-3,1.2,2,null);spikes(X+1.1,-.7,14,['#5a4fc0','#7d6fe0']);daisies(X+1.5,1.8,.5,26);daisies(-.3,front+4.2,.6,22);daisies(X+2.5,front+2.2,.7,30);rock(X+1.5,.1,.4);rock(X+2.2,front+2.6,.75);
   fence(-X-5,-2.1,front+2.9);spikes(-3.4,front+3.4,12,['#e8788a','#f3a0a8'],.75);spikes(-2.3,front+3.4,8,['#6a5fd0','#8d80e8'],.6);daisies(-4.6,front+3.4,.7,34);tree(-X-2.2,front+1.1,11.5,{lean:.12,leaves:420});
   shrub(-X-4.5,-6,1.8,2.6,null);shrub(X+6.5,-5,1.8,2.6,null);
  }else{
   for(const [x,z,R,h] of [[X+1.5,1.9,.95,1.35],[X+2.7,.4,1,1.5],[X+2.4,front+2.7,1,1.2],[X+3.9,front+1.6,.9,1.1],[-X-1.6,2.8,.95,1.5],[-X-1.9,.6,1,1.7]])shrub(x,z,R,h,PINK,20,.15);
   for(const [x,z,R] of [[-X-.9,front+.7,.95],[-X-1.9,front+2,1.1],[-X-.4,front+2.5,.8],[X+.7,front+3,1],[2.2,front+.5,.5],[-2,front+.45,.5],[X+.6,.4,.6]])fern(x,z,R);
   shrub(1.95,front+.8,.4,.5,PINK,6,.08);spikes(2.9,front+.7,9,['#8d6fd8','#b096ee'],.55);spikes(-X+.3,front+2.6,8,['#8d6fd8','#b096ee'],.55);
   rock(2.35,front+1.3,.5);rock(-1.9,front+1.5,.45);rock(X+.9,2.9,.42);rock(-X-.3,front+3.2,.7);rock(X-.4,front+3.6,.75);daisies(X-.6,front+1.8,.7,14);
   for(const [x,z,h] of [[-X-5,-3,11],[-X-7.4,1,9],[X+4.6,-4.5,13],[X+7.4,-2.6,10],[X+9,-7,12],[-X-3,-8,10],[-1,-10,9],[4,-11,10]])conifer(x,z,h);
   shrub(-X-3.2,-1.4,1.2,2.1,YELLOW,46,.08);shrub(X+4.6,-.6,1.1,1.9,YELLOW,40,.08);tree(-X-3,front+1.6,11.5,{leaves:420,lean:.12});
  }
 }
 // Woodland beyond the garden closes the view.
 if(kind!=='craftsman')for(let i=0;i<26;i++){const a=Math.PI*(1.02+.96*i/25),R=span(16,21),h=span(1.6,2.7);clump([Math.cos(a)*R,h*.6,Math.sin(a)*R],span(1.7,2.5),h,300,{size:.55,tones:['#4f8530','#76a83a','#a3c44c','#2f5a26'],wide:.9})}
 const doc={asset:{version:'2.0',generator:'MAZAT yard CC0'},scene:0,scenes:[{nodes:[0]}],nodes:[{name:'yard',mesh:0}],meshes:[{primitives:[]}],materials:[],accessors:[],bufferViews:[],buffers:[{byteLength:0}]},chunks=[];let length=0,triangles=0;
 const push=(arr,type,num,target,box)=>{const d=new Uint8Array(arr.buffer),v=doc.bufferViews.push({buffer:0,byteOffset:length,byteLength:d.length,target})-1,a={bufferView:v,componentType:arr instanceof Uint32Array?5125:5126,count:arr.length/num,type};chunks.push(d);length+=d.length;if(box){a.min=[9e9,9e9,9e9];a.max=[-9e9,-9e9,-9e9];for(let i=0;i<arr.length;i++){a.min[i%3]=Math.min(a.min[i%3],arr[i]);a.max[i%3]=Math.max(a.max[i%3],arr[i])}}return doc.accessors.push(a)-1};
 for(const m of [...mats.values()].filter(m=>m.i.length)){const s=SURFACES[m.surface],material=doc.materials.push({name:'yard_'+m.surface,extras:{surface:m.surface},doubleSided:true,pbrMetallicRoughness:{baseColorFactor:[...factor(m.surface,linearColor(m.colour)),1],metallicFactor:0,roughnessFactor:s.rough}})-1;
  doc.meshes[0].primitives.push({attributes:{POSITION:push(new Float32Array(m.p),'VEC3',3,34962,true),NORMAL:push(new Float32Array(m.n),'VEC3',3,34962),TEXCOORD_0:push(new Float32Array(m.t),'VEC2',2,34962)},indices:push(new Uint32Array(m.i),'SCALAR',1,34963),material});triangles+=m.i.length/3}
 return {bytes:packGlb(doc,chunks,length),triangles};
}
