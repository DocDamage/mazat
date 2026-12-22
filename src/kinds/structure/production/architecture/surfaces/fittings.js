// Joinery and metalwork drawn as closed parts. Every function returns the row
// fields {shape,form,finish} for a module of the given width, height and depth.
// Slots: 0 body, 1 second material, 2 third material.
const rect=(x0,y0,x1,y1)=>[[x0,y0],[x1,y0],[x1,y1],[x0,y1]];
const box=(x0,y0,x1,y1,z0,z1,s=0,b=0,q={})=>({p:'prism',s,pts:rect(x0,y0,x1,y1),z:[z0,z1],b,...q});
const poly=(pts,z0,z1,s=0,b=0,q={})=>({p:'prism',s,pts,z:[z0,z1],b,...q});
const made=(parts,finish)=>({shape:'form',form:{kind:'parts',parts},finish});
// A straight bar of width t between two points.
const strip=([x0,y0],[x1,y1],t)=>{const l=Math.hypot(x1-x0,y1-y0),n=[-(y1-y0)/l*t/2,(x1-x0)/l*t/2];return [[x0+n[0],y0+n[1]],[x0-n[0],y0-n[1]],[x1-n[0],y1-n[1]],[x1+n[0],y1+n[1]]]};
export function louvre(w,h,d){
 const X=w/2,Y=h/2,Z=d/2,t=.05,e=.0006,parts=[box(-X+t+e,-Y+.09+e,X-t-e,-.035-e,-Z,-Z+.012,1),box(-X+t+e,.035+e,X-t-e,Y-.07-e,-Z,-Z+.012,1),box(-X,-Y,-X+t,Y,-Z,Z,0,.006),box(X-t,-Y,X,Y,-Z,Z,0,.006)];
 for(const [a,b] of [[-Y,-Y+.09],[-.035,.035],[Y-.07,Y]])parts.push(box(-X+t+e,a,X-t-e,b,-Z,Z-.004,0,.005));
 for(const [a,b] of [[-Y+.09,-.035],[.035,Y-.07]]){const n=Math.max(2,Math.min(9,Math.round((b-a)/.068))),s=(b-a)/n;for(let i=0;i<n;i++){const y=a+s*i;parts.push({p:'prism',ax:'x',fine:true,s:0,pts:[[-Z+.012+e,y+s*.72],[Z-.008,y+.004],[Z-.008,y+.02],[-Z+.012+e,y+s*.98]],z:[-X+t+e,X-t-e]})}}
 return made(parts,'paint');
}
export function planked(w,h,d,{straps=2,boards=0,ring=false}={}){
 const X=w/2,Y=h/2,Z=d/2,n=boards||Math.max(2,Math.round(w/.14)),parts=[],f=Z-.018;
 for(let i=0;i<n;i++)parts.push(box(-X+w*i/n,-Y,-X+w*(i+1)/n,Y,-Z,f,0,.008));
 for(let i=0;i<straps;i++){
  const y=-Y+h*(straps===1?.5:.16+.68*i/(straps-1)),l=X*2-.04,t=h>1.8?.075:.05;
  parts.push(poly([[-X+.02,y-t/2],[-X+.02+l*.8,y-t*.36],[-X+.02+l*.8,y+t*.36],[-X+.02,y+t/2]],f-.004,Z-.004,1,.004),poly([[-X+.02+l*.78,y],[-X+.02+l*.88,y-t*.9],[-X+.02+l*.98,y],[-X+.02+l*.88,y+t*.9]],f-.004,Z-.003,1,.004));
  for(let k=0;k<3;k++)parts.push({...poly(rect(-X+.06+l*.24*k,y-.012,-X+.084+l*.24*k,y+.012),Z-.005,Z,1),fine:true});
 }
 if(ring)parts.push(poly(rect(X-.17,-.06,X-.1,.06),f-.002,Z-.004,1,.004),...Array.from({length:8},(_,i)=>{const a=i*Math.PI/4,b=a+Math.PI/4,r=.052;return {...poly(strip([X-.135+r*Math.cos(a),-.03+r*Math.sin(a)],[X-.135+r*Math.cos(b),-.03+r*Math.sin(b)],.014),Z-.006,Z,1),fine:true}}));
 return made(parts,{mat_ext:'timber',mat_int:'iron',mat_trim:'timber'});
}
// Raised panels between stiles and rails, on both faces.
export function panelled(w,h,d,{cols=2,rows=[.24,.42,.16],lights=false,knob=true}={}){
 const X=w/2,Y=h/2,k=.022,Z=d/2-k,sw=.115,mid=.09,parts=[box(-X,-Y,X,Y,-Z,Z,0)],rail=.12,tot=rows.reduce((a,b)=>a+b,0),free=h-rail*(rows.length+1);let y=-Y+rail;
 const cw=(w-2*sw-(cols-1)*mid)/cols;
 for(const face of [1,-1]){
  const z0=Z*face,z1=(Z+.016)*face,skin=(a,b,c,e)=>parts.push(box(a,b,c,e,z0,z1,0,.006));
  skin(-X,-Y,-X+sw,Y);skin(X-sw,-Y,X,Y);y=-Y;
  for(const [i,r] of [...rows,null].entries()){
   skin(-X+sw,y,X-sw,y+rail);y+=rail;if(r===null)break;const ph=free*r/tot;
   for(let c=0;c<cols;c++){
    const x=-X+sw+c*(cw+mid);if(c)skin(x-mid,y,x,y+ph);
    const lit=lights&&i===rows.length-1;parts.push(box(x+.022,y+.022,x+cw-.022,y+ph-.022,z0,(Z+(lit?.006:.013))*face,lit?2:0,lit?0:.012));
    if(lit&&face>0)for(const q of [.35,.65])parts.push({...box(x+cw*q-.005,y+.02,x+cw*q+.005,y+ph-.02,z0,z1,1),fine:true});
   }
   y+=ph;
  }
 }
 if(knob)parts.push({p:'turn',ax:'y',s:1,at:[X-.06,.05],line:[[Z,.022],[Z+.008,.022],[Z+.01,.03],[Z+k,.018]],n:8});
 return made(parts,{mat_ext:'paint',mat_int:'iron',mat_trim:lights?'glow':'paint'});
}
// Window sashes: units side by side, each a frame with cols by rows panes.
// split puts the bars only above that height (0 to 1), as on craftsman houses.
export function sash(w,h,d,{units=1,cols=2,rows=2,split=0,meet=true,lead=false,mull=.09}={}){
 const X=w/2,Y=h/2,Z=d/2,parts=[],uw=(w-mull*(units-1))/units,fr=.05,bar=.022;
 for(let u=0;u<units;u++){
  const a=-X+u*(uw+mull),b=a+uw,q=(x0,y0,x1,y1,z=Z,s=0,o={})=>parts.push(box(x0,y0,x1,y1,-Z,z,s,.004,o));
  if(u)q(a-mull,-Y,a,Y);
  q(a,-Y,a+fr,Y,Z*.7);q(b-fr,-Y,b,Y,Z*.7);q(a+fr,-Y,b-fr,-Y+fr*1.3,Z*.7);q(a+fr,Y-fr,b-fr,Y,Z*.7);
  const x0=a+fr,x1=b-fr,y0=-Y+fr*1.3,y1=Y-fr,low=split?y0+(y1-y0)*split:y0;
  if(split||meet)q(x0,(split?low:(y0+y1)/2)-.022,x1,(split?low:(y0+y1)/2)+.022,Z*.7);
  if(lead){
   // Diamond panes: two sets of slanted strips cut to the frame.
   const s=.17,k=1.35;for(const dir of [1,-1])for(let c=-20;c<21;c++){
    const pts=[];for(const x of [x0,x1]){const y=dir*k*x+c*s*k;if(y>=y0&&y<=y1)pts.push([x,y])}for(const y of [y0,y1]){const x=(y-c*s*k)/(dir*k);if(x>x0&&x<x1)pts.push([x,y])}
    if(pts.length>1&&Math.hypot(pts[0][0]-pts[1][0],pts[0][1]-pts[1][1])>.05){const e=.006,cut=p=>[Math.max(x0+e,Math.min(x1-e,p[0])),Math.max(y0+e,Math.min(y1-e,p[1]))];parts.push({...poly(strip(cut(pts[0]),cut(pts[1]),.009),-Z*.4,dir>0?Z*.25:Z*.2,1),fine:true})}
   }
   continue;
  }
  for(let i=1;i<cols;i++){const x=x0+(x1-x0)*i/cols;parts.push(box(x-bar/2,low,x+bar/2,y1,-Z*.5,Z*.45))}
  const n=rows;for(let i=1;i<n;i++){const y=low+(y1-low)*i/n;if(!split&&meet&&Math.abs(y-(y0+y1)/2)<.03)continue;parts.push(box(x0,y-bar/2,x1,y+bar/2,-Z*.5,Z*.4))}
 }
 return made(parts,{mat_ext:'paint',mat_int:'iron',mat_trim:'paint'});
}
export function lantern(w,h,d){
 const parts=[],z=.05,t=(line,n,s)=>parts.push({p:'turn',s,at:[0,z],line,n}),H=h/2,top=.06,b=-H+.05;
 parts.push(box(-.05,-.06,.05,.22,-d/2,-d/2+.02,0,.005));
 // Swan-neck arm from the back plate to the ring.
 const arc=Array.from({length:7},(_,i)=>{const a=Math.PI*i/6;return [-d/2+.02+(z+d/2-.02)*(1-Math.cos(a))/2,.12+.12*Math.sin(a)]});
 for(let i=0;i<6;i++)parts.push({p:'prism',ax:'x',s:0,pts:strip(arc[i],arc[i+1],.02),z:[-.01,.01]});
 t([[top+.04,.012],[.13,.012]],6,0);t([[top-.05,w*.47],[top-.03,w*.47],[top+.04,.03],[top+.05,.012]],6,0);t([[b-.03,.02],[b,w*.2],[b+.03,w*.34]],6,0);t([[b+.031,w*.25],[top-.051,w*.36]],6,1);
 for(let i=0;i<6;i++){const a=2*Math.PI*(i+.5)/6,c=Math.cos(a),s=Math.sin(a);parts.push({p:'turn',s:0,at:[c*w*.35,z+s*w*.35],line:[[b+.031,.008],[top-.051,.008]],n:4,fine:true})}
 return made(parts,{mat_ext:'iron',mat_int:'glow',mat_trim:'iron'});
}
// Pilasters, transom light and entablature around a door opening of w by h.
export function doorCase(W,H,d,{w,h,transom=.26}){
 const X=W/2,Y=H/2,Z=d/2,x=w/2,p=.19,foot=-Y,door=foot+h,head=door+transom,parts=[];
 for(const s of [-1,1]){
  const a=s<0?-x-p:x,b=a+p;parts.push(box(a,foot,b,head,-Z,-Z+.05,0,.004),box(a-.015,foot,b+.015,foot+.2,-Z,-Z+.075,0,.008),box(a-.012,head-.09,b+.012,head,-Z,-Z+.075,0,.01));
  for(let i=0;i<3;i++)parts.push({...box(a+.03+i*.05,foot+.24,a+.055+i*.05,head-.13,-Z+.049,-Z+.062,0,.005),fine:true});
 }
 parts.push(box(-x,door,x,door+.05,-Z,-Z+.05,0,.004),box(-x,door+.05,x,head-.04,-Z,-Z+.012,1));
 for(const q of [-.5,0,.5])parts.push(box(q*x-.011,door+.05,q*x+.011,head-.04,-Z+.011,-Z+.03));
 parts.push(box(-x,head-.04,x,head,-Z,-Z+.05),box(-x-p,head,x+p,Y-.09,-Z,-Z+.06,0,.004),box(-x-p-.03,Y-.09,x+p+.03,Y-.05,-Z,-Z+.11,0,.012),box(-X,Y-.05,X,Y,-Z,Z,0,.016));
 return made(parts,{mat_ext:'paint',mat_int:'glow',mat_trim:'paint'});
}
// Dressed stones up both sides of a door and round its arch. The opening is w
// wide and springs at height `spring` above the foot.
export function archStones(W,H,d,{w,spring,rise}){
 const foot=-H/2,Z=d/2,x=w/2,t=Math.min(W/2-x,.24),parts=[],n=Math.round(spring/.24),jig=[.0,.03,.012,.035,.006];
 for(const s of [-1,1])for(let i=0;i<n;i++){const o=jig[(i*3+(s>0?2:0))%5],a=s*x,b=s*(x+t-o);parts.push(box(Math.min(a,b),foot+spring*i/n+.006,Math.max(a,b),foot+spring*(i+1)/n-.006,-Z,Z-o*.5,i%3===1?1:0,.016))}
 const m=9,P=(k,r)=>{const a=Math.PI*(1-k/m);return [(x+r)*Math.cos(a),foot+spring+(rise+r)*Math.sin(a)]};
 for(let i=0;i<m;i++){const o=jig[(i*2)%5]*.6,g=.05;parts.push(poly([P(i+g,0),P(i+g,t-o),P(i+1-g,t-o),P(i+1-g,0)],-Z,i===4?Z:Z-.01-o*.4,i%3===1?1:0,.016))}
 return made(parts,'stone');
}
// Wall left inside the arch, above the springing line.
export function flowerBox(w,h,d,seed=1){
 const X=w/2,Y=h/2,Z=d/2,parts=[box(-X,-Y,X,-Y+.17,-Z+.02,Z-.03,0,.008),box(-X-0,-Y+.15,X,-Y+.185,-Z+.01,Z-.015,0,.005)];
 let s=seed;const r=()=>(s=(s*16807)%2147483647)/2147483647,leaf=(x,y,z,l,a,slot)=>{const c=Math.cos(a)*l,q=Math.sin(a)*l;parts.push({p:'prism',s:slot,pts:[[x-c*.5,y-q*.5],[x+q*.28,y-c*.28],[x+c*.5,y+q*.5],[x-q*.28,y+c*.28]],z:[z-.004,z+.004],fine:slot===1&&r()<.35})};
 const n=Math.round(w*34);for(let i=0;i<n;i++)leaf((r()-.5)*(w-.12),-Y+.17+r()*(h-.3),-Z+.05+r()*(d-.09),.1+r()*.05,r()*6.28,1);
 const m=Math.round(w*9);for(let i=0;i<m;i++){const x=(r()-.5)*(w-.16),y=-Y+.24+r()*(h-.31),z=Z-.05-r()*.07,R=.042+r()*.016;parts.push({p:'turn',ax:'y',s:2,at:[x,y],line:[[z,R*.5],[z+.012,R],[z+.026,R*.55]],n:7})}
 return made(parts,{mat_ext:'timber',mat_int:'leaf',mat_trim:'leaf'});
}
export function corbel(w,h,d){
 // Curved bracket, thickest at the top, with a carved face.
 const Y=h/2,Z=d/2,curve=t=>-Z+.03+(d-.03)*Math.pow(t,1.7),n=6,parts=[];
 for(let i=0;i<n;i++){const a=i/n,b=(i+1)/n;parts.push({p:'prism',ax:'x',s:0,pts:[[-Z,-Y+(h-.05)*a],[curve(a),-Y+(h-.05)*a],[curve(b),-Y+(h-.05)*b],[-Z,-Y+(h-.05)*b]],z:[-w/2+.015,w/2-.015],b:.008})}
 parts.push(box(-w/2,Y-.05,w/2,Y,-Z,Z,0,.01));
 return made(parts,'timber');
}
export function steps(w,h,d,n=2,finish='stone'){
 const parts=[],Y=-h/2;for(let i=0;i<n;i++)parts.push({p:'prism',ax:'y',s:0,pts:rect(-w/2+.03*i,-d/2,w/2-.03*i,d/2-d*i/n),z:[Y+h*i/n,Y+h*(i+1)/n],b:.02});
 return made(parts,finish);
}
// Fieldstone pier with a cap, and the tapered post that stands on it.
export function pier(w,h){const c=.1,X=w/2;return made([{p:'prism',ax:'y',pts:rect(-X+.05,-X+.05,X-.05,X-.05),z:[-h/2,h/2-c],s:0},{p:'prism',ax:'y',pts:rect(-X,-X,X,X),z:[h/2-c,h/2],s:1,b:.02}],{mat_ext:'fieldstone',mat_int:'stone',mat_trim:'stone'})}
export function taperPost(w,h){
 const X=w/2,Y=h/2,k=.66,parts=[box(-X,-Y,X,-Y+.12,-X,X,0,.01),{p:'prism',ax:'y',pts:rect(-X*k-.03,-X*k-.03,X*k+.03,X*k+.03),z:[Y-.1,Y],s:0,b:.01}];
 // Four sides that lean in, as one turned solid with four corners.
 parts.push({p:'turn',s:0,n:4,line:[[-Y+.12,(X-.03)*Math.SQRT2],[Y-.1,X*k*Math.SQRT2]]});
 return made(parts,'timber');
}
export function bracket(w,h,d){
 // A diagonal brace with its two legs, seen from the side.
 const Y=h/2,Z=d/2,t=.09,x=[-w/2,w/2],side=(pts,b=.008)=>({p:'prism',ax:'x',s:0,pts,z:x,b});
 return made([side([[-Z,-Y],[-Z+t,-Y],[-Z+t,Y],[-Z,Y]]),side([[-Z+t,Y-t],[Z,Y-t],[Z,Y],[-Z+t,Y]]),side([[-Z+t,-Y+.1],[-Z+t,-Y+.24],[Z-.16,Y-t],[Z-.04,Y-t]])],'timber');
}
// Clay chimney pot with a rolled rim.
export function pot(w,h){const r=w/2,Y=h/2;return {shape:'form',form:{kind:'parts',parts:[{p:'turn',s:0,n:14,line:[[-Y,r],[-Y+.05,r],[-Y+.07,r*.82],[Y-.09,r*.72],[Y-.07,r*.92],[Y-.02,r*.92],[Y,r*.8]]}]}}}
// Half-round ridge tiles with raised joints.
export function ridgeTiles(l,h,d,step=.42){
 const n=Math.max(1,Math.round(l/step)),parts=[],half=(r,k)=>Array.from({length:7},(_,i)=>{const a=Math.PI*i/6;return [r*Math.cos(a),-h/2+k*Math.sin(a)]});
 for(let i=0;i<n;i++){const a=-l/2+l*i/n,b=a+l/n;parts.push({p:'prism',ax:'x',s:0,pts:half(d/2-.02,h-.03),z:[a,b-.05]},{p:'prism',ax:'x',s:0,pts:half(d/2,h),z:[b-.05,b],b:.008})}
 return {shape:'form',form:{kind:'parts',parts}};
}
// Leaf sprays either side of a cone, cut into a beam.
export function carving(w,h,d){
 const Z=d/2,parts=[],leaf=(x,y,l,a)=>{const c=Math.cos(a),q=Math.sin(a),t=l*.17;parts.push(poly([[x,y],[x+c*l*.45+q*t,y+q*l*.45-c*t],[x+c*l,y+q*l],[x+c*l*.45-q*t,y+q*l*.45+c*t]],-Z,Z*.5,0,.005))};
 for(const s of [-1,1]){parts.push(poly(rect(...(s<0?[-w/2+.05,-.007,-.1,.007]:[.1,-.007,w/2-.05,.007])),-Z,Z*.2));for(let i=0;i<9;i++){const x=.12+(w/2-.26)*i/9;for(const k of [-1,1])leaf(s*x,k*.008,h*.78*(1-i*.045),s>0?k*.5:Math.PI-k*.5)}}
 for(const [y,r] of [[-.06,.035],[-.02,.048],[.02,.042],[.055,.026]])parts.push({p:'turn',ax:'y',s:0,at:[0,y],line:[[-Z,r],[Z*.4,r],[Z,r*.5]],n:9});
 return made(parts,'timber');
}
// A stone block with a cap that ends a flight of steps.
export function cheek(w,h,d){const Y=h/2,X=w/2,Z=d/2;return made([box(-X+.03,-Y,X-.03,Y-.07,-Z+.03,Z-.03,0),box(-X,Y-.07,X,Y,-Z,Z,1,.015)],{mat_ext:'fieldstone',mat_int:'stone',mat_trim:'stone'})}
export function curtains(w,h,d){
 const n=12,line=(from,to)=>s=>Array.from({length:n+1},(_,i)=>[s*(from+(to-from)*i/n),i%2?d/2:d/2-d*.55]);
 const low=line(w/2-.02,w*.27),high=line(w/2-.02,w*.18);
 // The rod also joins the pair, so a break down the middle meets something.
 return made([...[-1,1].map(s=>({p:'pleat',s:0,low:low(s),high:high(s),y:[-h/2,h/2-.032],back:-d/2})),box(-w/2,h/2-.03,w/2,h/2,-.015,.015,2,.004)],{mat_ext:'cloth',mat_int:'cloth',mat_trim:'timber'});
}
