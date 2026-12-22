// Volumes that change the outline of a building: turrets, towers, chimneys,
// arcades and roofs between floors. Coordinates are those of detail-walls.
const mid=w=>(w.t0+w.t1)/2;
function tower(c,{d,rise,cone,glass=true}){
 const f=c.front,door=f.doors[0]?mid(f.doors[0]):f.lo,right=f.hi-door>=door-f.lo,s=right?1:-1;
 if(!f.outside[right?1:0])return c.skip('needs a free front corner');
 c.clip(f,right?1:0,d*.3);
 c.group('0',0,g=>{
  const R=d/2,t=(right?f.full[1]:f.full[0])+s*R*.36,n=R*.36,o={shape:'round',material:c.material,colour:'wall',through:c.solidWalls};let on=null;
  for(let k=0;k<c.floors;k++){
   const low=k?.3+2.8*k:0,high=.3+2.8*(k+1)+(k===c.floors-1?rise:0);
   on=g.wall(f,'drum'+k,t,(low+high)/2,n,[d,high-low,d],{...o,...(on?{on:[on]}:{ground:true})});
   if(k)g.wall(f,'belt'+k,t,low,n,[d+.14,.16,d+.14],{...o,colour:'trim',on:[on],through:[...c.solidWalls,...g.made()]});
   if(glass)for(const [i,a] of [0,.95,1.9].entries()){
    const yaw=s*a,x=t+Math.sin(yaw)*(R-.02),z=n+Math.cos(yaw)*(R-.02),y=.3+2.8*k+1.5,q={yaw:yaw*c.turnSign,on:[on],through:g.made()};
    g.wall(f,'glass'+k+i,x,y,z,[.62,1.35,.06],{...q,material:'glass',pattern:'glass'});
    g.wall(f,'sash'+k+i,t+Math.sin(yaw)*(R+.035),y,n+Math.cos(yaw)*(R+.035),[.78,1.5,.06],{...q,through:g.made(),shape:'form',form:{kind:'grid',nx:1,ny:2,bar:.05,frame:.09},colour:'trim'});
   }
  }
  const top=.3+2.8*c.floors+rise,eave=g.wall(f,'eave',t,top+.06,n,[d+.4,.14,d+.4],{...o,colour:'trim',on:[on]});
  const cap=g.wall(f,'spire',t,top+.13+cone/2,n,[d+.55,cone,d+.55],{shape:'cone',colour:'roof',on:[eave],through:c.solidWalls});
  g.wall(f,'finial',t,top+.13+cone+.12,n,[.12,.5,.12],{shape:'cone',colour:'trim',on:[cap],through:[cap]});
 });
}
export const MASSES={
 turret:c=>tower(c,{d:2.5,rise:.75,cone:3}),
 round_tower:c=>tower(c,{d:2.9,rise:.9,cone:3.4}),
 corner_towers(c){
  const low=c.faces.filter(f=>f.floor===0&&f.axis===c.front.axis);
  const spots=low.flatMap(f=>[0,1].filter(i=>f.outside[i]).map(i=>[f,i]));
  for(const [f,i] of spots)c.clip(f,i,.3);
  for(const [f,i] of spots)c.group(f.wall+'_'+i,f.rank,g=>{
   const s=i?1:-1,t=f.full[i]+s*.42,n=.42,top=.3+2.8*c.floors+.25,o={material:c.material,colour:'wall',through:c.solidWalls};
   const base=g.wall(f,'base',t,top/2,n,[1.36,top,1.36],{...o,ground:true}),neck=g.wall(f,'neck',t,top+.75,n,[1.14,1.5,1.14],{...o,on:[base]}),band=g.wall(f,'band',t,top+.04,n,[1.46,.14,1.46],{...o,colour:'trim',on:[base],through:[...c.solidWalls,...g.made()]});
   for(const [k,[a,b]] of [[-1,-1],[1,-1],[-1,1],[1,1]].entries())g.wall(f,'horn'+k,t+a*.4,top+1.72,n+b*.4,[.34,.44,.34],{...o,shape:'taper',taper:.35,on:[neck]});
   g.wall(f,'slit',t,top+.85,n+.575,[.2,.6,.03],{colour:'trim',on:[neck]});
  });
 },
 stone_chimney(c){
  const sides=c.faces.filter(f=>f.floor===0&&f.axis!==c.front.axis);
  for(const f of sides.slice(0,1)){
   const all=c.faces.filter(q=>q.wall===f.wall).flatMap(q=>q.windows),clear=t=>Math.min(...all.map(w=>Math.max(w.t0-t,t-w.t1)),9),spots=Array.from({length:Math.floor((f.hi-f.lo-2)*10)},(_,i)=>f.lo+1+i/10).filter(t=>clear(t)>.62),centre=(f.lo+f.hi)/2;
   if(!spots.length)return c.skip('no blank wall on the side');
   const t=spots.sort((a,b)=>Math.abs(a-centre)-Math.abs(b-centre))[0],w=Math.min(1.9,2*clear(t)-.3),y=2.6,high=c.across?.3+2.8*c.floors+2.9:c.peak+.9,o={material:'stone',pattern:'stone',colour:'foundation',through:c.solidWalls};
   for(const q of c.faces.filter(q=>q.wall===f.wall))q.blocks.push({t0:t-w/2,t1:t+w/2,y0:0,y1:high});
   c.group(f.wall,0,g=>{
   const base=g.wall(f,'base',t,y/2,.42,[w,y,.84],{...o,ground:true}),neck=g.wall(f,'shoulder',t,y+.3,.38,[w,.6,.76],{...o,pattern:'plain',shape:'taper',taper:.72,on:[base]}),stack=g.wall(f,'stack',t,(y+.6+high)/2,.36,[w*.72,high-y-.6,.72],{...o,on:[neck]});
   g.wall(f,'cap',t,high+.07,.36,[w*.72+.24,.14,.96],{...o,pattern:'plain',on:[stack]});
   });
  }
 },
 arcade(c){
  if(!c.porch)return c.skip('needs a porch');
  const {posts}=c.porch;
  for(let i=1;i<posts.length;i++)c.group(String(i),0,g=>{
   const a=posts[i-1],b=posts[i],w=b.t-a.t-.17,way=c.porch.ramp&&c.porch.ramp.t0<b.t&&c.porch.ramp.t1>a.t,h=Math.min(way?.62:.95,w*.42);
   g.wall(c.front,'arch',(a.t+b.t)/2,a.top-h/2-.005,a.n,[w,h,.2],{material:c.material,colour:'wall',shape:'form',form:{kind:'spandrel'},on:['porchbeam']});
  });
 },
 pent_roof(c){
  const list=c.faces.filter(f=>f.floor>0&&!(c.porch&&f.front));if(!list.length)return c.skip('needs an upper floor');
  for(const f of list.filter(f=>f.front||c.region!=='machiya'))c.group(f.key,f.rank,g=>{
   const y=f.y+.42,w=f.hi-f.lo+(f.axis==='u'?.8:0),t=(f.lo+f.hi)/2,ledge=g.wall(f,'ledge',t,y-.12,.05,[f.hi-f.lo-.3,.16,.1],{colour:'trim'});
   const plane=g.pane(f,'roof',[t,y-.52,1.05],[t,y,.1],w,.12,{on:[ledge]});
   for(const [i,k] of [.08,.36,.64,.92].entries())g.bar(f,'strut'+i,[f.lo+(f.hi-f.lo)*k,y-.95,.05],[f.lo+(f.hi-f.lo)*k,y-.5,.72],.08,.08,{colour:'trim',may:true},true);
   return plane;
  });
 },
 jetty(c){
  const list=c.faces.filter(f=>f.floor>0);if(!list.length)return c.skip('needs an upper floor');
  for(const f of list)c.group(f.key,f.rank,g=>{
   const e=f.axis==='u'?.18:0,beam=g.wall(f,'beam',(f.lo+f.hi)/2,f.y-.1,.09,[f.hi-f.lo+2*e,.18,.18],{colour:'trim'}),n=Math.max(4,Math.round((f.hi-f.lo)/.75));
   for(let i=0;i<=n;i++)g.wall(f,'joist'+i,f.lo+.1+(f.hi-f.lo-.2)*i/n,f.y-.1,.23,[.13,.14,.1],{colour:'trim',on:[beam]});
  });
 }
};
