import {Quaternion,Vector3} from 'three';
import {pot} from './surfaces/fittings.js';
// Ornament on roofs, gables, parapets and the chimney, placed in the frame of
// the roof piece that carries it: x along the eave, y up the slope, z outwards.
const up=(r,axis)=>new Vector3(...axis).applyQuaternion(new Quaternion(...r.rotation)).y;
const roof=(c,pattern)=>c.shell.filter(r=>pattern.test(r.id)),wing=r=>r.id.split('_')[0];
const PANES=/^r\d+_(front|rear)\d$/,LOWEST=/^r\d+_(front0|rear0|[FRAB]0(_0)?)$/,GABLES=/^r\d+_gable[02](_\d)?$/;
export const ROOFS={
 rafter_tails(c){
  if(c.eave<.35)return c.skip('the eaves are too short');
  const list=roof(c,LOWEST);if(!list.length)return c.skip('needs a sloped roof');
  for(const r of list)c.group(r.id,c.facing(r)?0:5,g=>{
   const [w,h,t]=r.size,sin=up(r,[0,1,0]),cos=Math.sqrt(1-sin*sin),proud=c.has('posts')||c.has('cornice')?.11:c.has('timber_frame')?.06:.01;
   const tail=Math.min(c.eave*.8,c.eave-.13*sin-.03*cos-.02-proud)/cos,side=w-2*c.eave-.4,n=Math.max(3,Math.min(12,Math.round(side/.8)));
   if(c.form.layout){
    // Exposed rafter ends that show past the eave.
    const l=(c.eave-.2)/cos+.05,k=Math.round((w-2*c.verge-.3)/.7);if(l<.12)return g.fail('the eaves are too short');
    for(let i=0;i<=k;i++)g.on(r,'tail'+i,[(w-2*c.verge-.3)*(i/k-.5),-h/2+l/2-.06,-t/2-.08],[.14,l,.16],{colour:'trim',may:true});return;
   }
   if(tail<.12)return g.fail('the eaves are too short');
   for(let i=0;i<=n;i++)g.on(r,'tail'+i,[-side/2+side*i/n,-h/2+tail/2+.03,-t/2-.06],[.1,tail,.12],{colour:'trim',may:true});
  });
 },
 bargeboards(c){
  const list=roof(c,PANES);if(!list.length)return c.skip('needs a gable');
  for(const id of [...new Set(list.map(wing))])for(const s of [-1,1])c.group(id+(s<0?'_a':'_b'),1,g=>{
   for(const r of list.filter(r=>wing(r)===id))g.on(r,r.id.split('_')[1],[(/_rear/.test(r.id)?-s:s)*(r.size[0]/2+.031),0,-.05],[.06,r.size[1],r.size[2]+.12],{colour:'trim',through:g.made()});
  });
 },
 gable_frame(c){
  // The tallest wall piece of each gable end carries the framing.
  const ends=new Map();for(const r of roof(c,GABLES)){const k=r.id.split('_').slice(0,2).join('_');if(!ends.has(k)||r.size[1]>ends.get(k).size[1])ends.set(k,r)}
  if(!ends.size)return c.skip('needs a gable');
  for(const [key,r] of ends)c.group(key,2,g=>{
   const [w,h]=r.size,ax=(r.apex??0)*w,top=(r.taper??0)*w/2,z=r.size[2]/2+.025,o={colour:'trim'},at=k=>[-w/2*(1-k)+(ax-top)*k,w/2*(1-k)+(ax+top)*k];
   g.on(r,'base',[0,-h/2+.12,z],[at(.24/h)[1]-at(.24/h)[0]-.1,.14,.05],o);
   const rows=h>2.6?[.32,.6]:[.42];
   for(const [i,k] of rows.entries()){const [a,b]=at(k+.12/h);if(b-a>.7)g.on(r,'collar'+i,[(a+b)/2,-h/2+h*k,z],[b-a-.08,.13,.05],o)}
   const low=-h/2+.19,high=-h/2+h*rows[0]-.065;
   if(high-low>.35){
    const [a,b]=at(rows[0]),n=Math.max(2,Math.round((b-a)/.9));
    for(let i=0;i<=n;i++){const x=a+.12+(b-a-.24)*i/n;g.on(r,'stud'+i,[x,(low+high)/2,z],[.11,high-low,.05],o)}
   }
   const l2=-h/2+h*rows.at(-1)+.065,h2=h/2-(top?.05:h*.2);if(h2-l2>.3)g.on(r,'king',[ax,(l2+h2)/2,z],[.13,h2-l2,.05],o);
  });
 },
 gable_lights(c){
  for(const r of c.shell.filter(r=>/_cross\d_wall$/.test(r.id)||!c.has('gable_frame')&&!c.has('stepped_gable')&&GABLES.test(r.id)&&(r.taper??0)===0))c.group(r.id,1,g=>{
   const [w,h]=r.size,ax=(r.apex??0)*w,z=c.outward(r)*r.size[2]/2,low=-h/2+Math.max(.3,h*.16);let sw=Math.min(1.1,w*.26),sh=Math.min(1.15,h*.42);
   // Shrink the light until it clears both slopes.
   while(sh>.4&&w*(.5-(low+sh+.1)/h)<sw+.75){sw*=.93;sh*=.93}
   if(sw<.3||sh<.4)return;const y=low+sh/2;const glass=g.on(r,'glass',[ax*.4,y,z+Math.sign(z)*.012],[sw,sh,.03],{material:'glass',pattern:'glass'});
   g.on(r,'sash',[ax*.4,y,z+Math.sign(z)*.05],[sw+.16,sh+.16,.06],{shape:'form',form:{kind:'grid',nx:Math.min(3,c.sash[0]),ny:Math.min(3,c.sash[1]),bar:.03,frame:.1},colour:'trim',on:[glass]});
  });
 },
 stepped_gable(c){
  const ends=new Map();for(const r of roof(c,GABLES)){const k=r.id.split('_').slice(0,2).join('_');ends.set(k,[...ends.get(k)??[],r])}
  if(!ends.size)return c.skip('needs a gable');
  const through=roof(c,/^r\d+_(front\d|rear\d|ridge)$/).map(r=>r.id);
  for(const [key,list] of ends)c.group(key,1,g=>{
   const r=list[0],base=r.center[1]-r.size[1]/2,h=list.at(-1).center[1]+list.at(-1).size[1]/2-base,total=h+.75,n=Math.max(5,Math.round(total/.62)),thick=c.verge+.2;
   const half=y=>{for(const p of list){const lo=p.center[1]-p.size[1]/2-base;if(y<=lo+p.size[1])return p.size[0]/2*(1-(1-(p.taper??0))*Math.max(0,y-lo)/p.size[1])}return 0};let prior=null;
   for(let i=0;i<n;i++){const y=total*i/n,w=2*(half(y)+.34);prior=g.on(r,'step'+i,[0,-r.size[1]/2+y+total/n/2,r.size[2]/2+thick/2],[w,total/n,thick],{material:'brick',pattern:'brick',colour:'wall',on:prior?[prior]:undefined,through});
    if(i<n-1)for(const s of [-1,1]){const next=half(total*(i+1)/n)+.34,l=w/2-next;if(l>.12)g.on(r,'cap'+i+(s<0?'a':'b'),[s*(w/2-l/2+.02),-r.size[1]/2+total*(i+1)/n+.04,r.size[2]/2+thick/2],[l+.02,.08,thick+.08],{material:'stone',colour:'trim',on:[prior],through})}}
   g.on(r,'cap',[0,-r.size[1]/2+total+.05,r.size[2]/2+thick/2],[2*(half(total*(n-1)/n)+.4),.1,thick+.08],{material:'stone',colour:'trim',on:[prior]});
   const eye=-r.size[1]/2+h*.42,behind=y=>'stepped_gable_'+key+'_step'+Math.floor((y+r.size[1]/2)/total*n);
   if(c.facing(r)){g.on(r,'loft',[0,eye,r.size[2]/2+thick+.02],[.95,1.25,.04],{colour:'shutter',pattern:'vertical',on:[behind(eye)]});g.on(r,'hoist',[0,eye+1.05,r.size[2]/2+thick+.3],[.14,.16,.6],{colour:'trim',on:[behind(eye+1.05)]})}
  });
 },
 dormers(c){
  const r=roof(c,/^r0_(front|F)\d$/).sort((a,b)=>b.size[1]-a.size[1])[0];
  if(!r)return c.skip('needs a sloped roof');
  const s=c.slope(r),W=1.25,H=1.2,G=.62,foot=/0$/.test(r.id)?.3+c.eave*s.tan:.25,deep=(H+.1)/s.tan,peak=(H+G)/s.tan;
  if(s.rise<foot+H+.2)return c.skip('the roof is too low');
  const free=s.width(foot+H)-W-.4;if(free<0)return c.skip('the roof is too narrow');
  const n=free>4?3:free>1.5?2:1,through=c.shell.filter(q=>wing(q)===wing(r)).map(q=>q.id);
  for(let i=0;i<n;i++)c.group(String(i),1,g=>{
   const t=n===1?0:(i/(n-1)-.5)*Math.min(free,(n-1)*2.3),n0=foot/s.tan,y=s.y+foot;
   const body=g.roof(s,'body',[t,y+H/2-.06,n0+deep/2],[W,H+.12,deep],{material:c.material,colour:'wall',on:[r.id],through});
   g.roof(s,'roof',[t,y+H+G/2,n0+peak/2-.12],[W+.4,G,peak+.24],{shape:'taper',taper:0,colour:'roof',on:[body],through});
   g.roof(s,'glass',[t,y+.62,n0-.02],[.74,.9,.03],{material:'glass',pattern:'glass',on:[body]});
   g.roof(s,'sash',[t,y+.62,n0-.035],[.92,1.06,.06],{shape:'form',form:{kind:'grid',nx:c.sash[0],ny:Math.min(3,c.sash[1]),bar:.035,frame:.1},colour:'trim',on:[body]});
   g.roof(s,'sill',[t,y+.05,n0-.06],[1.06,.07,.12],{colour:'trim',on:[body]});
  });
 },
 merlons(c){
  const list=roof(c,/^r\d+_parapet\d$/);if(!list.length)return c.skip('needs a parapet');
  for(const r of list)c.group(r.id,c.facing(r)?0:5,g=>{
   const k=r.size[0]>r.size[2]?0:2,l=r.size[k],n=Math.max(2,Math.min(10,Math.floor(l/1.05))),stepped=c.region==='moroccan';
   for(let i=0;i<n;i++){
    const p=[0,.52,0],q=[.22,.32,.22];p[k]=(l-.8)*(n===1?0:i/(n-1)-.5);q[k]=.62;const block=g.on(r,'block'+i,p,q,{material:c.material,colour:'wall',may:true});
    if(stepped){const a=[...p],b=[...q];a[1]=.8;b[1]=.24;b[k]=.3;g.on(r,'step'+i,a,b,{material:c.material,colour:'wall',on:[block]})}
   }
  });
 },
 ridge_cap(c){
  const list=roof(c,/^r\d+_ridge$/),high=Math.max(...c.shell.filter(r=>/^r\d+_(?!edge|tip)/.test(r.id)).map(r=>c.solid.get(r.id).hi[1])),crest=c.shell.filter(r=>/^r\d+_(?!edge|tip)/.test(r.id)&&c.solid.get(r.id).hi[1]>high-.3&&!/ridge$/.test(r.id)).map(r=>r.id);
  if(!list.length){
   const tips=roof(c,/^r\d+_F2_\d$/);if(!tips.length)return c.skip('needs a ridge');
   c.group(wing(tips[0]),0,g=>{const p=g.world('crown',[c.middle[0],high+.04,c.middle[1]],[.7,.4,.7],{material:'stone',shape:'round',colour:'trim',on:crest,through:c.shell.map(r=>r.id)});g.world('finial',[c.middle[0],high+.7,c.middle[1]],[.42,.95,.42],{shape:'cone',material:'stone',colour:'trim',on:[p]})});
   return;
  }
  for(const r of list)c.group(wing(r),0,g=>{
   const l=r.size[0],tall=['chinese_courtyard','hanok'].includes(c.region),thatch=c.cover==='thatch',h=thatch?.3:tall?.34:.18,lift=high-r.center[1]+h/2-.05,through=roof(c,/^r\d+_/).map(q=>q.id);
   const cap=g.on(r,'cap',[0,lift,0],[l-.02,h,thatch?.75:.36],{colour:thatch?'trim':'roof',on:[r.id,...crest.filter(id=>wing({id})===wing(r))].slice(0,8),through});
   if(thatch){const n=Math.max(3,Math.round(l/.9));for(let i=0;i<n;i++)g.on(r,'saddle'+i,[(l-.5)*(i/(n-1)-.5),lift+.02,0],[.14,h+.16,1],{colour:'trim',shape:'taper',taper:.99,on:[cap],through:[...through,cap]});return}
   for(const s of [-1,1])g.on(r,s<0?'left':'right',[s*(l/2-.14),lift+h/2+(tall?.3:.15),0],[.42,tall?.6:.3,.3],{shape:'taper',taper:.3,apex:s*.34,colour:'roof',on:[cap]});
  });
 },
 chimney_cap(c){
  const r=c.shell.find(r=>r.id==='chimney');if(!r)return c.skip('needs a chimney');
  c.group('0',1,g=>{
   if(c.form.layout){
    // Two oversailing courses and a stone cap; clay pots on brick stacks.
    const h=r.size[1]/2,stone=c.form.finish?.brick==='block',o=stone?{finish:'block',colour:'foundation',material:'stone'}:{finish:'brick',colour:'brick',material:'brick'},a=g.on(r,'course',[0,h+.07,0],[.87,.14,.87],o);
    const cap=g.on(r,'cap',[0,h+.2,0],[.98,.12,.98],{material:'stone',colour:'foundation',finish:'stone',on:[a]});
    if(!stone)for(const s of [-1,1])g.on(r,'pot'+(s<0?0:1),[s*.2,h+.46,0],[.25,.4,.25],{...pot(.25,.4),material:'brick',colour:'pot',finish:'adobe',on:[cap]});
    return;
   }
   const h=r.size[1]/2,cap=g.on(r,'cap',[0,h+.06,0],[.95,.12,.95],{material:'stone',colour:'foundation'});
   for(const s of [-1,1])g.on(r,'pot'+(s<0?0:1),[s*.2,h+.32,0],[.24,.4,.24],{material:'brick',shape:'round',colour:'brick',on:[cap]});
  });
 },
 dome(c){
  const lid=c.shell.find(r=>r.id==='r0_lid');if(!lid)return c.skip('needs a flat roof');
  c.group('0',0,g=>{
   const y=lid.center[1]+.12,[u,v]=[c.middle[0]-c.span[0]*.18,c.middle[1]],d=Math.min(3.2,Math.min(...c.span)*.46);
   const drum=g.world('drum',[u,y+.5,v],[d,1,d],{material:c.material,shape:'round',colour:'wall',on:['r0_lid']}),ball=g.world('shell',[u,y+1,v],[d*.96,d*.98,d*.96],{material:c.material,shape:'blob',colour:'shutter',on:[drum],through:[drum,'r0_lid']});
   g.world('finial',[u,y+1+d*.49+.2,v],[.14,.55,.14],{shape:'cone',colour:'wall',on:[ball],through:[ball]});
  });
 },
 bell_gable(c){
  const r=roof(c,/^r0_parapet\d$/).filter(c.facing)[0];if(!r)return c.skip('needs a parapet');
  c.group('0',0,g=>{
   const f=c.front,top=r.center[1]+r.size[1]/2,t=(f.lo+f.hi)/2,o={material:c.material,colour:'wall'},wall=(id,x,y,s,on,q={})=>g.wall(f,id,t+x,top+y,-.12,s,{...o,on,...q});
   const base=wall('base',0,.3,[3.2,.6,.28],[r.id]),piers=[-1,1].map(s=>wall(s<0?'left':'right',s*.75,1.1,[.6,1,.28],[base])),arch=wall('arch',0,1.38,[.9,.44,.28],piers,{shape:'form',form:{kind:'spandrel'}}),head=wall('head',0,1.7,[2.1,.2,.32],[...piers,arch],{colour:'trim'});
   wall('top',0,2.15,[1.9,.7,.28],[head],{shape:'taper',taper:.25});wall('bell',0,1.05,[.5,.5,.5],[arch],{shape:'cone',material:'steel',colour:'brick',through:[arch]});
   for(const s of [-1,1])wall(s<0?'foota':'footb',s*1.3,.85,[.5,.5,.26],[base],{shape:'taper',taper:.2,apex:-s*.35});
  });
 }
};
