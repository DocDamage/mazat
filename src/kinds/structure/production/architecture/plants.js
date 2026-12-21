import {Matrix4,Quaternion,Vector3} from 'three';
import {planner} from './plan.js';
import {PLANTS,PLANT_SEASONS} from './plant-catalog.js';
// Trees, palms, shrubs, hedges, flower beds and vineyard rows built from the
// same closed modules as the architecture kit: round trunks and limbs, faceted
// blob crowns, cone tiers and tapered fronds. Every piece has a support path to
// the ground, so plants take damage, fall apart and export like any structure.
export {PLANTS,PLANT_SEASONS};
const ROW_TYPES=['hedge','flower_bed','vine_row'];
function random(seed){let a=seed>>>0;return ()=>{a=a+0x6d2b79f5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const shade=(hex,k)=>'#'+[1,3,5].map(i=>Math.max(0,Math.min(255,Math.round(parseInt(hex.slice(i,i+2),16)*k))).toString(16).padStart(2,'0')).join('');
const BARK={maple:'#5b4636',oak:'#4f3f31',birch:'#e6e1d6',orchard:'#5a4334',spruce:'#4a3a2e',pine:'#7a4b33',cypress:'#5a4a3e',palm:'#8a7458',date_palm:'#7b6247',shrub:'#4d3b2c',vine_row:'#5d4733'};
const LEAVES={
 summer:{maple:['#4f7d3a','#5a8a3f','#466f33'],oak:['#4c6e32','#56783a','#46652d'],birch:['#7aa04a','#88ad55'],orchard:['#5b8a3c','#66923f'],shrub:['#4e7a3a','#5f8a40','#3f6a33'],hedge:['#3f6b34','#47733a'],vine_row:['#5f8f3e','#6c9a45']},
 autumn:{maple:['#c4452b','#d9622b','#b83a2e','#e08a2e'],oak:['#a8742e','#8c5a2a','#b9893a'],birch:['#e0b83c','#d6a72f'],orchard:['#c8a23c','#b5742e'],shrub:['#9a3f2c','#b4682e','#6f7a35'],hedge:['#4a6b33','#5b6e34'],vine_row:['#c9a03a','#b5562c','#8f8a35']},
 spring:{maple:['#7fae4f','#8cba58'],oak:['#8fb35a','#9cbd63'],birch:['#9cc35c','#a8cc66'],orchard:['#f2c6d2','#f7e1e8','#ecb2c4'],shrub:['#76a64c','#86b455'],hedge:['#5c8a3e','#679443'],vine_row:['#8cbc55','#9bc75f']}
};
const EVERGREEN={spruce:['#2f5236','#35593a','#2a4a31'],pine:['#35553a','#3c5e3f'],cypress:['#2f4a35','#38543b','#29432f'],palm:['#4f8a3a','#5b9440','#46803a'],date_palm:['#7d8f5a','#879a62','#738552']};
const FLOWERS=['#d8434f','#f2c84b','#f4f1ea','#b25fc4','#f08a3c','#e86fa0','#5d7fd6'];
// A grove: options.points lists [x,z] or [x,z,y] spots, one plant at each with
// its own seed, all in one placement (up to 12, within one live section).
export function plantPlan(s,options={}){
 if(options.points===undefined)return singlePlant(s,options);
 const {points,...rest}=options,seed=rest.seed??1;
 if(!Array.isArray(points)||points.length<1||points.length>12||points.some(p=>!Array.isArray(p)||p.length<2||p.length>3||!p.every(v=>Number.isFinite(v)&&Math.abs(v)<=60)))throw Error('A grove takes 1–12 points within 60 m of its centre');
 const rows=[];
 for(const [k,[x,z,y=0]] of points.entries()){
  const tag='g'+k+'_';
  for(const r of singlePlant(s,{...rest,seed:(seed+k*7919)%2**31}))rows.push({...r,id:tag+r.id,supports:r.supports.map(id=>tag+id),center:[r.center[0]+x,r.center[1]+y,r.center[2]+z]});
 }
 if(rows.length>96)throw Error('Too many plants for one live section: use fewer points');
 return rows;
}
function singlePlant(s,options={}){
 const o={seed:1,season:'summer',length:4,...options};
 if(!Object.hasOwn(PLANTS,s.type))throw Error('Unknown plant');
 if(!Number.isInteger(o.seed)||o.seed<0||o.seed>2**31||!PLANT_SEASONS.includes(o.season))throw Error('Invalid plant options');
 if(ROW_TYPES.includes(s.type)&&!(Number.isFinite(o.length)&&o.length>=1&&o.length<=12))throw Error('Plant rows are 1–12 m long');
 const {rows,box,bar}=planner({...s,size:s.size}),rng=random(o.seed),pick=list=>list[Math.floor(rng()*list.length)],jit=(a,b)=>a+(b-a)*rng();
 const paint=(id,c)=>{rows.find(r=>r.id===id).colors={mat_ext:c,mat_int:shade(c,.88),mat_trim:shade(c,.72)};return id};
 const bark=(id,c=BARK[s.type])=>{rows.find(r=>r.id===id).colors={mat_ext:c,mat_int:shade(c,.9),mat_trim:c};return id};
 const leaves=()=>pick(LEAVES[o.season][s.type]??EVERGREEN[s.type]??LEAVES[o.season].shrub);
 const leaf=(id,c,size,supports,shape='blob')=>paint(box(id,c,size,supports,'wood','plain',[0,0,0,1],shape),leaves());
 // Flat plate (fronds, wires) from a to b, lying as close to horizontal as it can.
 const plate=(id,a,b,width,thick,supports,taper,colour)=>{
  const A=new Vector3(...a),dir=new Vector3(...b).sub(A),len=dir.length();dir.normalize();
  let x=new Vector3().crossVectors(dir,new Vector3(0,1,0));if(x.lengthSq()<1e-6)x.set(1,0,0);x.normalize();
  const z=new Vector3().crossVectors(x,dir).normalize(),q=new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x,dir,z));
  box(id,A.clone().addScaledVector(dir,len/2).toArray(),[width,len,thick],supports,'wood','plain',q.toArray(),'taper');
  rows.at(-1).taper=taper;return paint(id,colour);
 };
 const ring=(n,offset)=>Array.from({length:n},(_,i)=>offset+i/n*Math.PI*2+jit(-.25,.25));
 const t=s.type;
 if(t==='maple'||t==='oak'||t==='orchard'||t==='birch'){
  const P={maple:{th:2.6,tr:.36,cw:4.2,ch:3.6,limbs:3,spread:1.5},oak:{th:2.1,tr:.55,cw:5.6,ch:3.4,limbs:4,spread:2.2},orchard:{th:1.3,tr:.24,cw:3,ch:2.4,limbs:3,spread:1},birch:{th:3.2,tr:.2,cw:2.4,ch:4.6,limbs:2,spread:.7}}[t];
  const k=jit(.88,1.12),th=P.th*k,cw=P.cw*k,ch=P.ch*k;
  const trunk=bark(box('trunk',[0,th/2,0],[P.tr,th,P.tr],[],'wood','plain',[0,0,0,1],'round'));
  if(t==='birch')for(let i=0;i<3;i++)bark(box('band'+i,[0,th*(.25+i*.25),0],[P.tr+.02,.08,P.tr+.02],[trunk],'wood','plain',[0,0,0,1],'round'),'#2d2a28');
  const tips=[];
  for(const [i,a] of ring(P.limbs,rng()*Math.PI).entries()){
   const r=P.spread*jit(.8,1.1),from=[0,th*.82,0],to=[Math.cos(a)*r,th+ch*jit(.15,.3),Math.sin(a)*r];
   bark(bar('limb'+i,from,to,P.tr*.45,P.tr*.45,[trunk],'wood','round'));tips.push([to,'limb'+i]);
  }
  const core=leaf('crown',[0,th+ch*.55,0],[cw*.72,ch*.8,cw*.72],[trunk,...tips.map(x=>x[1])]);
  const clusters=[core];
  for(const [i,[p,limb]] of tips.entries()){
   const sz=cw*jit(.42,.55);clusters.push(leaf('cluster'+i,[p[0]*.9,p[1]+sz*.15,p[2]*.9],[sz,sz*jit(.75,.95),sz],[limb,core]));
  }
  if(t==='birch')clusters.push(leaf('top',[0,th+ch*.95,0],[cw*.5,ch*.5,cw*.5],[core]));
  if(t==='orchard'&&o.season!=='spring'){
   const fruit=pick(o.season==='autumn'?['#c43a2c','#d8a33a']:['#b8352c','#9cc24a','#d4502e']);
   for(const [i,a] of ring(6,rng()).entries()){const r=cw*.36,y=th+ch*jit(.35,.75);paint(box('fruit'+i,[Math.cos(a)*r,y,Math.sin(a)*r],[.16,.16,.16],[core],'wood','plain',[0,0,0,1],'blob'),fruit)}
  }
  return rows;
 }
 if(t==='spruce'){
  const k=jit(.85,1.15),H=8*k,trunk=bark(box('trunk',[0,H*.45,0],[.34,H*.9,.34],[],'wood','plain',[0,0,0,1],'round'));
  let below=trunk;
  for(let i=0;i<5;i++){
   const w=(3.8-i*.62)*k,h=2.5*k,y=1.1*k+i*1.35*k+h/2;
   below=leaf('tier'+i,[jit(-.06,.06),y,jit(-.06,.06)],[w,h,w],i?[trunk,below]:[trunk],'cone');
  }
  return rows;
 }
 if(t==='pine'){
  const k=jit(.85,1.15),H=11*k,trunk=bark(box('trunk',[0,H/2,0],[.42,H,.42],[],'wood','plain',[0,0,0,1],'round'));
  const masses=[trunk];
  for(const [i,a] of ring(4,rng()*6).entries()){
   const y=H*(.55+i*.1),r=jit(.9,1.5),limb=bark(bar('limb'+i,[0,y,0],[Math.cos(a)*r,y+.5,Math.sin(a)*r],.14,.14,[trunk],'wood','round'));
   masses.push(leaf('mass'+i,[Math.cos(a)*r,y+.7,Math.sin(a)*r],[jit(2,2.8),jit(1,1.4),jit(2,2.8)],[limb,trunk]));
  }
  leaf('top',[0,H+.6,0],[1.6,2.4,1.6],[trunk,...masses.slice(-2)],'cone');
  return rows;
 }
 if(t==='cypress'){
  // Monterey cypress: a leaning trunk, wind-swept limbs and flat dark layers.
  const k=jit(.9,1.1),a=rng()*Math.PI*2,lean=[Math.cos(a),0,Math.sin(a)],top=[lean[0]*1.6*k,4.2*k,lean[2]*1.6*k];
  const trunk=bark(bar('trunk',[0,0,0],top,.6,.6,[],'wood','round'));
  const layers=[];
  for(let i=0;i<4;i++){
   const b=a+jit(-1.2,1.2),r=jit(1.4,2.6)*k,y=top[1]*jit(.75,1.05)+i*.35,end=[top[0]+Math.cos(b)*r,y,top[2]+Math.sin(b)*r];
   const limb=bark(bar('limb'+i,[top[0]*.8,top[1]*.8,top[2]*.8],end,.22,.22,[trunk],'wood','round'));
   layers.push(leaf('layer'+i,[end[0],y+.25,end[2]],[jit(2.6,3.8)*k,jit(.8,1.2),jit(2,3)*k],[limb]));
  }
  leaf('canopy',[top[0],top[1]+.6,top[2]],[3.4*k,1.1,3*k],[trunk,...layers]);
  return rows;
 }
 if(t==='palm'||t==='date_palm'){
  const date=t==='date_palm',k=jit(.9,1.1),H=(date?7:8)*k,a=rng()*Math.PI*2,curve=date?.15:1.6*k;
  // The trunk bends gradually: five segments along a quadratic curve.
  let prev=[0,0,0],below=[];const segs=5;
  for(let i=1;i<=segs;i++){
   const f=i/segs,p=[Math.cos(a)*curve*f*f,H*f,Math.sin(a)*curve*f*f],w=(date?.62:.44)-(date?.08:.14)*f;
   below=[bark(bar('trunk'+i,prev,p,w,w,below,'wood','round'))];prev=p;
  }
  const crown=paint(box('crown',[prev[0],prev[1]+.15,prev[2]],[.9,.7,.9],below,'wood','plain',[0,0,0,1],'blob'),date?'#7b6a45':'#6f7a3c');
  const n=date?12:9,colour=()=>pick(EVERGREEN[t]);
  for(const [i,b] of ring(n,rng()).entries()){
   const reach=(date?2.6:3)*jit(.85,1.1),lift=date?jit(-.2,1.6):jit(.2,.9),dir=[Math.cos(b),0,Math.sin(b)];
   const mid=[prev[0]+dir[0]*reach*.55,prev[1]+lift,prev[2]+dir[2]*reach*.55],tip=[prev[0]+dir[0]*reach,prev[1]+lift-(date?.7:1.6),prev[2]+dir[2]*reach];
   const c=colour(),inner=plate('frond'+i,[prev[0]+dir[0]*.2,prev[1]+.2,prev[2]+dir[2]*.2],mid,date?.55:.8,.05,[crown],.75,c);
   plate('tip'+i,mid,tip,(date?.55:.8)*.75,.05,[inner],0,c);
  }
  for(const [i,b] of ring(3,rng()).entries()){
   const fruit=date?pick(['#b86a2a','#9c4f24','#c9852f']):'#5f6b2e',sz=date?[.4,.55,.4]:[.26,.3,.26];
   paint(box('fruit'+i,[prev[0]+Math.cos(b)*.45,prev[1]-.3,prev[2]+Math.sin(b)*.45],sz,[crown],'wood','plain',[0,0,0,1],'blob'),fruit);
  }
  return rows;
 }
 if(t==='shrub'){
  const n=2+Math.floor(rng()*3),parts=[];
  for(let i=0;i<n;i++){const a=rng()*Math.PI*2,r=i?jit(.3,.6):0,w=jit(.9,1.4),h=w*jit(.7,.9);parts.push(leaf('bush'+i,[Math.cos(a)*r,h/2,Math.sin(a)*r],[w,h,w*jit(.85,1)],[]))}
  if(o.season!=='autumn'&&rng()<.6){const c=pick(FLOWERS);for(const [i,a] of ring(5,rng()).entries())paint(box('bloom'+i,[Math.cos(a)*.4,jit(.7,1),Math.sin(a)*.4],[.2,.16,.2],[parts[0]],'wood','plain',[0,0,0,1],'blob'),c)}
  return rows;
 }
 const L=o.length;
 if(t==='hedge'){
  // A clipped hedge in segments of up to 3 m with a soft rounded top.
  const n=Math.ceil(L/3),seg=L/n,h=jit(1.1,1.4),d=.8;
  for(let i=0;i<n;i++){
   const x=-L/2+seg*(i+.5),body=leaf('body'+i,[x,h*.42,0],[seg,h*.84,d],[],'box');
   leaf('top'+i,[x,h*.84,0],[seg,h*.32,d*.98],[body]);
  }
  return rows;
 }
 if(t==='flower_bed'){
  const w=1.1,curb=.12,soil=paint(box('soil',[0,.1,0],[L-curb*2,.2,w-curb*2],[],'stone','plain'),'#4a3524');
  for(const [id,c,sz] of [['curb0',[0,.13,-w/2+curb/2],[L,.26,curb]],['curb1',[0,.13,w/2-curb/2],[L,.26,curb]],['curb2',[-L/2+curb/2,.13,0],[curb,.26,w-2*curb]],['curb3',[L/2-curb/2,.13,0],[curb,.26,w-2*curb]]])paint(box(id,c,sz,[],'stone','plain'),'#b9b2a4');
  const cols=Math.min(28,Math.max(2,Math.floor((L-.3)/.42))),palette=[pick(FLOWERS),pick(FLOWERS),pick(FLOWERS)];
  for(let i=0;i<cols;i++)for(let j=0;j<2;j++){
   const x=-L/2+.3+(L-.6)*(i+.5)/cols,z=j?.2:-.2,h=jit(.28,.42),stem=leaf('leaf'+i+'_'+j,[x,.2+h/2,z],[.32,h,.32],[soil]);
   if(o.season!=='autumn')paint(box('bloom'+i+'_'+j,[x,.2+h+.06,z],[.2,.14,.2],[stem],'wood','plain',[0,0,0,1],'blob'),palette[(i+j)%3]);
  }
  return rows;
 }
 if(t==='vine_row'){
  // Vineyard trellis: posts, two wires and leafy canes with grape clusters.
  const n=Math.max(1,Math.round(L/2.4)),seg=L/n,posts=[];
  for(let i=0;i<=n;i++)posts.push(bark(box('post'+i,[-L/2+seg*i,.9,0],[.1,1.8,.1],[],'wood','plain',[0,0,0,1],'round'),'#8a7356'));
  for(let i=0;i<n;i++){
   const x0=-L/2+seg*i,x1=x0+seg,wires=[1,1.55].map((y,k)=>paint(bar('wire'+i+'_'+k,[x0,y,0],[x1,y,0],.025,.025,[posts[i],posts[i+1]],'steel','round'),'#6d7378'));
   const vine=bark(bar('vine'+i,[x0+seg*.5,0,0],[x0+seg*.5,1,0],.09,.09,[],'wood','round'));
   const canopy=leaf('canopy'+i,[(x0+x1)/2,1.3,0],[seg-.15,.95,.55],[...wires,vine]);
   if(o.season!=='spring'){const g=o.season==='autumn'?'#4b2a4f':'#6a3a5c';for(const k of [-1,1])paint(box('grapes'+i+'_'+k,[(x0+x1)/2+k*seg*.22,.85,.18*k],[.18,.26,.18],[canopy],'wood','plain',[0,0,0,1],'blob'),g)}
  }
  return rows;
 }
 throw Error('Unknown plant');
}
