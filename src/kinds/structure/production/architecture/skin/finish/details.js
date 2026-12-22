import {outward,surface} from './surface.js';

const metal='#40363a', gold='#dc9442', glass='#ffd581';
const families={
 colonial:{wood:'#ffefd4',light:'#fff6e5',wall:'#fff3d7',door:'#99383a',roof:'#495b76',edge:'#35455c',base:'#978b7d'},
 craftsman:{wood:'#603728',light:'#b47640',wall:'#b86838',door:'#234e4c',roof:'#4a634b',edge:'#34483e',base:'#998670'},
 medieval_european:{wood:'#593224',light:'#955731',wall:'#ffdda6',door:'#934b25',roof:'#d9582e',edge:'#a53a27',base:'#b39570'}
};
export const paintedProfiles=Object.keys(families);
export function checkStyle(o){
 if(o.artPass!=='painted-v1'||!paintedProfiles.includes(o.skin)||o.roof!=='gable'||o.floors!==2)
  throw Error('painted-v1 requires a two-storey Colonial, Craftsman or Medieval European gable');
}
function roof(g,w,h,d,c,old,craft){
 // Rows overlap in the downhill direction. Recessed dark lips preserve the roof read at distance.
 const {box:B,face:Q}=g,side=g.row.id.endsWith('_front')?-1:1;
 const n=Math.ceil(d/(old?.26:.31)),step=d/n,count=Math.ceil(w/(old?.29:.42)),pitch=w/count;
 for(let r=0;r<n;r++){
  const low=side*(d/2-r*step),high=low-side*step;
  for(let k=0;k<count+(r%2);k++){
   const x=-w/2+(k-(r%2)*.5)*pitch;
   const a=Math.max(-w/2,x)+.003,b=Math.min(w/2,x+pitch)-.003;
   const tint=.86+((r*41+k*17+3)%19)*.013;
   const y=h/2+.055+((r+k)%3)*.003,t=h/2+.012;
   const f=i=>side===1?[i,y,low]:[i,t,high],u=i=>side===1?[i,t,high]:[i,y,low];
   Q(f(a),f(b),u(b),u(a),c.roof,'shingle',tint);
  }
  B(0,h/2+.027,low,w,.051,.014,c.edge);
 }
 for(const sign of [-1,1])B(sign*(w/2-.04),-.013,0,.13,h+.095,d+.06,c.wood);
 B(0,-h*.32,side*(d/2-.035),w+.03,.2,.14,c.wood);
 if(craft)for(let x=-w/2+.29;x<w/2;x+=.6)B(x,-h/2-.076,side*(d/2-.33),.105,.16,.91,c.wood);
}
function windowFrame(g,w,h,c,old,craft,colonial){
 const {box:B,bar:R}=g,z=.113;
 for(const x of [-1,1]){
  B(x*(w/2+.015),0,z,.095,h+.16,.125,c.wood);
  B(x*(w/2-.026),0,-.069,.062,h,.088,c.light);
 }
 for(const s of [-1,1])B(0,s*(h/2+.02),z,w+.24,.103,.155,c.wood);
 B(0,-h/2-.076,.147,w+.32,.069,.21,c.light);
 B(0,h/2+.109,.135,w+.29,.065,.174,c.light);
 if(old){
  for(const slope of [1,-1])for(let t=-1;t<=1;t+=.29){
   const x0=Math.max(-w*.455,-h*.456-t),x1=Math.min(w*.455,h*.456-t);
   if(x1-x0>.03)R(x0,slope*(x0+t),x1,slope*(x1+t),.041,.019,.029,metal);
  }
  for(const s of [-1,1]){
   B(s*(w/2+.295),0,.164,.401,h,.065,c.light);
   for(const y of [-.38,.38])B(s*(w/2+.295),y,.209,.44,.075,.04,c.wood);
  }
 }else{
  const panes=craft&&w>1.5?3:colonial?3:2;
  for(let i=1;i<panes;i++)B(w*(i/panes-.5),0,.062,craft?.052:.027,h,.061,c.wood);
  for(const y of craft?[.18]:[-.31,0,.31])B(0,y*h,.063,w,y===0||craft?.052:.027,.064,c.wood);
  if(craft)for(let i=0;i<panes;i++)B(w*((i+.5)/panes-.5),h*.335,.057,.023,h*.32,.039,c.light);
 }
}
function entryLeaf(g,w,h,c,old,craft){
 const {box:B,bar:R}=g;
 for(const s of [-1,1]){
  // These raised panels move with the leaf. Fixed doorway trim is on the lintel.
  for(const x of [-1,1])B(x*w*.434,0,s*.052,.082,h-.025,.034,c.door);
  for(const y of [-.46,-.07,.45])B(0,h*y,s*.053,w*.9,.084,.045,c.door);
  if(!old)for(const x of [-1,1])for(const y of [-.263,.19]){
   const height=craft&&y>0?.38:.67;
   B(x*w*.194,(craft&&y>0?.095:y)*h,s*.053,w*.303,height,.041,c.door);
  }
  if(craft)for(let j=-1;j<=1;j++)B(j*.226,h*.313,s*.067,.195,.31,.025,glass,'lime');
  if(old){
   for(let i=-2;i<=2;i++)B(i*.179,0,s*.045,.169,h-.09,.021,c.door);
   for(const y of [-.64,.63])B(-.12,y,s*.077,.72,.073,.052,metal);
   for(let j=0;j<8;j++){
    const a=j*Math.PI/4,b=a+Math.PI/4;
    R(.08*Math.cos(a),.08*Math.sin(a),.08*Math.cos(b),.08*Math.sin(b),s*.113,.027,.028,metal);
   }
  }
  B(.338,-.082,s*.103,.084,.101,.105,gold);
 }
}
function wall(g,w,h,d,c,old,craft,id){
 const {face:Q,box:B,bar:R}=g,z=d/2+.014;
 const strips=old?1:Math.ceil(h/(craft?.235:.177));
 for(let i=0;i<strips;i++){
  const a=h*(i/strips-.5),b=a+h/strips;
  Q([-w/2,a,z],[w/2,a,z],[w/2,b,old?z:z-.009],[-w/2,b,old?z:z-.009],c.wall,old?'lime':'grain',.96+.019*(i%5));
  if(!old)Q([-w/2,a,z-.015],[w/2,a,z-.015],[w/2,a,z],[-w/2,a,z],c.wood);
 }
 if(old&&id.includes('_pier')&&w>1.25){
  const s=id.endsWith('0')?-1:1;
  R(-s*(w/2-.075),-h/2+.04,s*(w/2-.075),h/2-.04,z+.035,.139,.091,c.wood);
  for(const k of [-1,1])B(k*(w/2-.06),0,z+.041,.116,h,.098,c.wood);
 }
 if(id.endsWith('_lintel')){
  B(0,h/2-.022,z+.039,w,.1,.129,c.wood);
  if(old)for(let x=-w/2+.47;x<w/2;x+=.89)B(x,h/2-.102,z+.12,.138,.159,.282,c.light);
 }
}
export function details(row,entry,group){
 const {skin}=entry.options,old=skin==='medieval_european',craft=skin==='craftsman',colonial=skin==='colonial';
 const c=families[skin],id=row.id.replace(/^p\d+_/,'');
 const [w,h,d]=row.size,front=group.find(r=>r.motion?.kind==='hinge');
 const turned=/^f\d+_w|_gable/.test(id)&&outward(row,entry.position);
 const g=surface(row,turned),{box:B,face:Q,bar:R}=g;
 if(/^r0_(front|rear)$/.test(id)||id==='porchroof')roof(g,w,h,d,c,old,craft);
 else if(id==='r0_ridge'){
  B(0,.079,0,w,.144,.277,c.edge);
  if(old)for(let i=0;i<Math.ceil(w/.35);i++)B(-w/2+(i+.5)*w/Math.ceil(w/.35),.136,0,.34,.114,.31,c.roof);
 }else if(id.includes('_gable')){
  for(const s of [-1,1])R(s*w/2,-h/2,0,h/2,.142,.128,.11,c.wood);
  B(0,-h/2+.04,.132,w,.108,.11,c.wood);
  if(!colonial){
   B(0,-.04,.147,.145,h-.08,.119,c.wood);
   for(const s of [-1,1])R(s*.16,-h/2+.08,s*w*.251,-.06,.144,.144,.111,c.wood);
  }
 }else if(id==='chimney'){
  B(0,h/2-.41,0,w+.025,.9,d+.025,old?'#c7ae91':'#b3583b','masonry');
  B(0,h/2,0,w+.16,.15,d+.16,c.base,'masonry');
  B(0,h/2+.1,0,w+.079,.108,d+.079,c.wood);
  if(colonial)for(const x of [-.19,.19])B(x,h/2+.29,0,.235,.35,.235,'#b25837','masonry');
 }else if(/_glass\d+$/.test(id))windowFrame(g,w,h,c,old,craft,colonial);
 else if(id.endsWith('_door'))entryLeaf(g,w,h,c,old,craft);
 else if(id.includes('shutter')){
  for(let i=0;i<10;i++)B(0,h*((i+.5)/10-.5),d/2+.023,w*.86,h/11,.031,c.door);
  for(const y of [-1,1])B(0,y*h*.38,d/2+.04,w*.92,.038,.023,metal);
 }else if(/^f\d+_w\d+_(pier\d+|sill\d+|lintel|solid)$/.test(id)){
  wall(g,w,h,d,c,old,craft,id);
  if(front&&row.id===front.id.replace(/door$/,'lintel')){
   const x=(turned?-1:1)*localX(row,front),y=-h/2;
   B(x,y+.089,.192,1.52,.166,.215,old?c.base:c.wood,old?'masonry':'grain');
   if(old)for(let k=0;k<9;k++){
    const a=(k-4)*.255;
    B(x+.66*Math.sin(a),y-.245+.543*Math.cos(a),.191,.165,.154,.185,c.base,'lime',-a);
   }
   B(x-.944,y-.323,.295,.16,.41,.177,metal);
   B(x-.944,y-.337,.315,.179,.266,.202,glass,'lime');
   B(x-.944,y-.115,.211,.063,.064,.35,metal);
  }
 }else if(id==='fnd0'){
  for(let i=0;i<4;i++){
   const t=i%2?d:w,x=i%2?w/2+.01:0,z=i%2?0:d/2+.01;
   const s=i<2?1:-1;
   for(let j=0;j<Math.ceil(t/1.7);j++){
    const a=t*(j/Math.ceil(t/1.7)-.5),b=a+t/Math.ceil(t/1.7);
    const point=(u,v)=>i%2?[s*x,v,-s*u]:[s*u,v,s*z];
    Q(point(a,-h/2),point(b,-h/2),point(b,h/2),point(a,h/2),c.base,'masonry');
   }
  }
  for(let i=0;i<Math.ceil(d/.24);i++)B(0,h/2+.003,-d/2+(i+.5)*d/Math.ceil(d/.24),w-.37,.006,d/Math.ceil(d/.24)-.003,craft?'#ac683e':'#bb8255');
 }else if(id==='entrance_ramp'){
  // Four granite treads. Keep the continuous physical ramp for the walker.
  const run=Math.hypot(1.2,.3)/4,dy=run*.25;
  for(let i=0;i<4;i++){
   const z=d/2-(i+.5)*run;
   const tread=(x,s)=>[x,h/2+.011+s*dy*.5,z+s*run*.5];
   Q(tread(-w/2,1),tread(w/2,1),tread(w/2,-1),tread(-w/2,-1),c.base,'masonry');
   Q([-w/2,h/2-.04,z+run*.5],[w/2,h/2-.04,z+run*.5],tread(w/2,1),tread(-w/2,1),c.base,'lime',.86);
  }
 }else if(id.startsWith('porchpost')){
  B(0,-h/2+.353,0,w+.126,.706,d+.126,c.base,'masonry');
  for(const y of [-h/2+.719,h/2-.144])B(0,y,0,w+.151,.108,d+.151,c.light);
  for(const s of [-1,1])R(0,h/2-.57,s*.535,h/2,0,.129,.137,c.wood);
 }else if(id.startsWith('flight')){
  const n=17,run=d/n,drop=run*2.8/Math.sqrt(d*d-2.8*2.8)/2;
  for(let i=0;i<n;i++){
   const y=h/2+drop+.009,z=-d/2+(i+.5)*run;
   Q([-w/2,y-drop,z+run/2],[w/2,y-drop,z+run/2],[w/2,y+drop,z-run/2],[-w/2,y+drop,z-run/2],c.light);
   Q([-w/2,y-drop,z+run/2],[w/2,y-drop,z+run/2],[w/2,y+drop,z+run/2],[-w/2,y+drop,z+run/2],c.wood);
  }
 }else if(id.endsWith('sofa_seat')||id.endsWith('sofa_back')){
  B(0,0,0,w+.036,h+.042,d+.04,craft?'#627344':'#a4493d','lime');
 }
 return g;
}
function localX(row,door){
 const [x,y,z,a]=row.rotation;
 return (door.center[0]-row.center[0])*(1-2*(y*y+z*z))+(door.center[2]-row.center[2])*2*(x*z-y*a);
}
