// Ornament that hangs on walls. Every function adds groups of pieces; a group
// is placed or left out as a whole. Wall coordinates are t along the wall, y
// up and n out from its outer face.
import {louvre,planked,sash} from './surfaces/fittings.js';
const windows=c=>c.faces.flatMap(f=>f.windows.map((w,i)=>({f,w,key:f.key+'_'+i})));
const mid=w=>(w.t0+w.t1)/2,wide=w=>w.t1-w.t0;
// Free wall beside an opening, up to halfway to the next one or the corner.
function beside(f,w,side){
 const rest=[...f.windows,...f.doors].filter(o=>o!==w),near=side<0?Math.max(f.from,...rest.filter(o=>o.t1<=w.t0).map(o=>(o.t1+w.t0)/2)):Math.min(f.to,...rest.filter(o=>o.t0>=w.t1).map(o=>(o.t0+w.t1)/2));
 return Math.abs((side<0?w.t0:w.t1)-near);
}
// Wall stretches between the openings that cross the given heights.
function stretches(f,low,high,gap=.02){
 const cuts=[...f.doors,...f.windows,...f.blocks].filter(o=>o.y0<high&&o.y1>low).sort((a,b)=>a.t0-b.t0),out=[];let t=f.lo;
 for(const o of [...cuts,{t0:f.hi+gap,t1:f.hi}]){if(o.t0-gap-t>.12)out.push([t,o.t0-gap]);t=o.t1+gap}
 return out;
}
const base=(c,f)=>f.floor===0&&(c.has('plinth')||c.has('tile_dado'))?f.y+.48:f.y;
export const WALLS={
 sashes(c){
  const [nx,ny]=c.sash;
  for(const {f,w,key} of windows(c))c.group(key,f.rank+f.floor*.1,g=>{
   if(c.form.layout){
    const W=wide(w),H=w.y1-w.y0,k=c.form.ribbon,o=k?{...k,meet:false,units:Math.max(1,Math.round(W/.8))}:{cols:c.sash[0],rows:c.sash[1],units:c.form.lead?2:1,lead:!!c.form.lead,meet:!c.form.lead,mull:.06};
    return g.wall(f,'frame',mid(w),(w.y0+w.y1)/2,-.05,[W,H,.05],{...sash(W,H,.05,o),tones:{mat_int:'iron'},finish:{mat_ext:c.form.finish?.sash??'paint',mat_int:'iron',mat_trim:'paint'},colour:'sash',inset:true});
   }
   const wd=wide(w),h=w.y1-w.y0,cols=nx>4?nx:Math.max(1,Math.min(nx+2,Math.round(nx*wd/1.05)));
   g.wall(f,'frame',mid(w),(w.y0+w.y1)/2,-.055,[wd,h,.03],{shape:'form',form:{kind:'grid',nx:cols,ny,bar:nx>4||ny>4?.022:.032,frame:.06},colour:'sash',inset:true});
  });
 },
 belt(c){
  if(c.form.layout||c.floors<2||c.has('posts')&&!c.has('vigas')||c.has('jetty')||c.has('pent_roof'))return;
  for(const f of c.faces.filter(f=>f.floor>0&&!(f.front&&c.has('balcony'))))c.group(f.key,f.rank,g=>{const inset=c.has('quoins')?.4:c.has('corner_boards')||c.has('posts')?.2:0;for(const [i,[a,b]] of stretches({...f,blocks:[...f.blocks,...(f.front&&c.porch?[{t0:c.porch.posts[0].t-.4,t1:c.porch.posts.at(-1).t+.4,y0:0,y1:4}]:[])],lo:f.lo+inset,hi:f.hi-inset},f.y-.17,f.y+.01).entries())g.wall(f,'course'+i,(a+b)/2,f.y-.08,.02,[b-a,.18,.04],{material:c.material,colour:c.material==='wood'||c.material==='brick'||c.has('lintels')?'trim':'wall'})});
 },
 window_trim(c){
  for(const {f,w,key} of windows(c))c.group(key,f.rank,g=>{
   const h=w.y1-w.y0;
   for(const s of [-1,1])g.wall(f,s<0?'left':'right',s<0?w.t0-.045:w.t1+.045,(w.y0+w.y1)/2,.02,[.09,h,.04],{colour:'trim'});
   // Houses with a planned front get a frieze and a projecting cap.
   const cap=c.form.layout?Math.min(.2,c.under(f,.13)-w.y1-.01):0;
   if(cap>=.1)g.wall(f,'head',mid(w),w.y1+cap/2,.065,[wide(w)+.32,cap,.13],{shape:'form',form:{kind:'parts',parts:[{p:'prism',s:0,pts:[[-wide(w)/2-.09,-cap/2],[wide(w)/2+.09,-cap/2],[wide(w)/2+.09,cap/2-.05],[-wide(w)/2-.09,cap/2-.05]],z:[-.065,-.015],b:.004},{p:'prism',s:0,pts:[[-wide(w)/2-.16,cap/2-.05],[wide(w)/2+.16,cap/2-.05],[wide(w)/2+.16,cap/2],[-wide(w)/2-.16,cap/2]],z:[-.065,.065],b:.014}]},colour:'trim'});
   else g.wall(f,'head',mid(w),w.y1+.05,.03,[wide(w)+.2,.1,.06],{colour:'trim'});
   g.wall(f,'sill',mid(w),w.y0-.035,.05,[wide(w)+.2,.07,.1],{colour:'trim'});
  });
  if(!c.has('door_case'))for(const f of c.faces)for(const [i,d] of f.doors.entries())c.group(f.key+'_door'+i,f.rank,g=>{
   for(const s of [-1,1])g.wall(f,s<0?'left':'right',s<0?d.t0-.075:d.t1+.075,(base(c,f)+d.y1)/2,.02,[.1,d.y1-base(c,f),.04],{colour:'trim'});
   g.wall(f,'head',mid(d),d.y1+.07,.03,[wide(d)+.3,.12,.06],{colour:'trim'});
  });
 },
 lintels(c){
  for(const {f,w,key} of windows(c))c.group(key,f.rank,g=>{
   g.wall(f,'head',mid(w),w.y1+.1,.03,[wide(w)+.3,.18,.06],{material:'stone',colour:'trim'});
   g.wall(f,'sill',mid(w),w.y0-.05,.05,[wide(w)+.2,.09,.1],{material:'stone',colour:'trim'});
  });
 },
 arches(c){
  const over=(f,w,key,foot,door=false)=>c.group(key,f.rank,g=>{
   const a=wide(w)/2+.05,b=Math.min(.32,c.under(f,.06)-w.y1-.12),n=5;
   if(b<.12)return g.fail('no wall above the opening');
   for(const s of [-1,1])g.wall(f,s<0?'left':'right',mid(w)+s*(a+.02),(foot+w.y1)/2,.025,[.1,w.y1-foot,.05],{material:'stone',colour:'trim'});
   g.wall(f,'head',mid(w),w.y1-.17,-.019,[wide(w)-(door?.1:0),.34,.036],{shape:'form',form:{kind:'spandrel',pointed:c.region==='moroccan'},material:c.material,colour:'wall',inset:true});
   for(let i=0;i<n;i++){
    const p=k=>[mid(w)-(a+.02)*Math.cos(Math.PI*k/n),w.y1+b*Math.sin(Math.PI*k/n),.03];
    g.bar(f,'ring'+i,p(i),p(i+1),.1,.06,{material:'stone',colour:'trim',grow:.04});
   }
  });
  for(const {f,w,key} of windows(c))over(f,w,key,w.y0);
  for(const f of c.faces)for(const [i,d] of f.doors.entries())over(f,{...d,t0:d.t0-.05,t1:d.t1+.05},f.key+'_door'+i,base(c,f),true);
 },
 shutters(c){
  const edge=c.has('window_beams')?.06:c.has('window_trim')?.1:c.has('arches')?.13:.03;
  for(const {f,w,key} of windows(c).filter(q=>c.form.shutters!=='front'||q.f.front))c.group(key,f.rank,g=>{
   const room=Math.min(beside(f,w,-1),beside(f,w,1))-edge-.01,width=Math.min(.42,room);
   if(width<.16)return g.fail('no wall beside the window');
   for(const s of [-1,1])g.wall(f,s<0?'left':'right',s<0?w.t0-edge-width/2:w.t1+edge+width/2,(w.y0+w.y1)/2,.03,[width,w.y1-w.y0,.05],{...(c.form.finish?.shutter==='timber'?planked(width,w.y1-w.y0,.05,{straps:2}):louvre(width,w.y1-w.y0,.05)),...(c.form.finish?.shutter==='timber'?{tones:{mat_int:'iron'}}:{}),colour:'shutter'});
  });
 },
 lattice(c){
  for(const {f,w,key} of windows(c).filter(q=>q.f.front))c.group(key,f.rank,g=>g.wall(f,'screen',mid(w),(w.y0+w.y1)/2,.04,[wide(w)+.4,w.y1-w.y0+.3,.08],{shape:'form',form:{kind:'grid',nx:Math.max(6,Math.round(wide(w)/.11)),ny:2,bar:.04,frame:.08},colour:'trim'}));
 },
 corner_boards(c){
  for(const f of c.faces.filter(f=>f.floor===0))for(const [i,out] of f.outside.entries())if(out)c.group(f.wall+'_'+i,f.rank,g=>{
   const low=base(c,f),top=c.top(f),high=c.has('cornice')?Math.min(c.under(top,.05),c.under(top,.1)-.125):c.under(top,.05)-.06,t0=i?f.hi-.13:f.lo-(f.axis==='u'?.04:0),t1=i?f.hi+(f.axis==='u'?.04:0):f.lo+.13;
   g.wall(f,'board',(t0+t1)/2,(low+high)/2,.02,[t1-t0,high-low,.04],{colour:'trim'});
  });
 },
 quoins(c){
  for(const f of c.faces.filter(f=>f.floor===0&&f.axis==='u'))for(const [i,out] of f.outside.entries())if(out)c.group(f.wall+'_'+i,f.rank,g=>{
   const low=base(c,f)+.02,high=c.under(c.top(f),.05),n=Math.floor((high-low)/.56);
   for(let k=0;k<n;k++){const l=k%2?.24:.36;g.wall(f,'stone'+k,i?f.hi-l/2:f.lo+l/2,low+.14+k*.56,.025,[l,.28,.05],{material:'stone',colour:'trim'})}
  });
 },
 plinth(c){
  for(const f of c.faces.filter(f=>f.floor===0))for(const [i,[a,b]] of stretches(f,f.y,f.y+.46,c.has('stone_arch')?.31:.03).entries())c.group(f.wall+'_'+i,f.rank,g=>{
   const e=f.axis==='u'?.08:0,t0=a===f.lo&&f.outside[0]?a-e:a,t1=b>=f.hi-.001&&f.outside[1]?b+e:b;
   g.wall(f,'course',(t0+t1)/2,f.y+.23,.04,[t1-t0,.46,.08],{material:'stone',pattern:'stone',colour:'foundation'});
  });
 },
 tile_dado(c){
  for(const f of c.faces.filter(f=>f.floor===0))for(const [i,[a,b]] of stretches(f,f.y,f.y+.46,.03).entries())c.group(f.wall+'_'+i,f.rank,g=>{
   const band=g.wall(f,'band',(a+b)/2,f.y+.23,.02,[b-a,.46,.04],{material:'stone',colour:'shutter'}),n=Math.min(12,Math.floor((b-a)/.6));
   for(let k=0;k<n;k++)g.wall(f,'tile'+k,a+(b-a)*(k+.5)/n,f.y+.23,.05,[.22,.22,.02],{material:'stone',colour:'trim',roll:Math.PI/4,on:[band]});
  });
 },
 timber_frame(c){
  for(const f of c.faces)c.group(f.key,f.rank,g=>{
   const low=base(c,f),high=Math.min(f.y+2.46,c.under(f,.06)),w=.12;
   g.wall(f,'top',(f.lo+f.hi)/2,high-w/2,.025,[f.hi-f.lo,w,.05],{colour:'trim'});
   for(const [i,[a,b]] of stretches(f,low,low+w).entries())g.wall(f,'foot'+i,(a+b)/2,low+w/2,.025,[b-a,w,.05],{colour:'trim'});
   const gaps=[...f.windows,...f.doors].sort((a,b)=>a.t0-b.t0),post=(id,t)=>g.wall(f,id,t,(low+w+high-w)/2,.025,[w,high-low-2*w,.05],{colour:'trim'});
   let t=f.lo;
   for(const [i,o] of [...gaps,null].entries()){
    const end=o?o.t0-.02:f.hi,size=end-t;
    if(size>=w){
     if(size<.34)post('post'+i,(t+end)/2);
     else{post('post'+i+'a',t+w/2);post('post'+i+'b',end-w/2)}
     if(size>.8){
      // Braces lean towards the middle of the wall.
      const lean=(t+end)/2<(f.lo+f.hi)/2,y=[low+w+.06,high-w-.06],x=[t+w+.06,end-w-.06];
      if(x[1]-x[0]>.3)g.bar(f,'brace'+i,[lean?x[0]:x[1],y[0],.02],[lean?x[1]:x[0],y[1],.02],.1,.04,{colour:'trim',grow:.02});
     }
    }
    if(o)t=o.t1+.02;
   }
  });
 },
 posts(c){
  for(const f of c.faces.filter(f=>f.hi-f.lo>1.6))c.group(f.key,f.rank,g=>{
   const low=base(c,f)+(f.front&&f.floor&&c.porch&&c.form.layout?Math.max(.42,c.solid.get('porchroof').hi[1]+.03-base(c,f)):0),high=c.under(f,.11);
   for(const i of [0,1])if(f.outside[i])g.wall(f,'post'+i,i?f.hi-.08:f.lo+.08,(low+high)/2,.05,[.16,high-low,.1],{colour:'trim'});
   // Beam ends already mark the wall head where there are vigas.
   if(!c.has('vigas'))g.wall(f,'tie',(f.lo+f.hi)/2,high-.08,.05,[f.hi-f.lo-.36,.14,.1],{colour:'trim'});
  });
 },
 cornice(c){
  for(const f of c.faces.filter(f=>f===c.top(f)))c.group(f.wall,f.rank,g=>{
   const y=c.under(f,.1);if(y-.12<f.y+2.27)return g.fail('the roof comes too low');
   g.wall(f,'band',(f.lo+f.hi)/2,y-.06,.05,[f.hi-f.lo,.12,.1],{colour:'trim'});
  });
 },
 vigas(c){
  if(!['flat','parapet'].includes(c.roof))return c.skip('needs a flat roof');
  for(const f of c.faces.filter(f=>f===c.top(f)&&f.axis===c.front.axis))c.group(f.wall,f.rank,g=>{
   const n=Math.max(2,Math.min(12,Math.floor((f.hi-f.lo)/1.1)));
   for(let i=0;i<n;i++){const t=f.lo+(f.hi-f.lo)*(i+.5)/n;g.bar(f,'beam'+i,[t,f.y+2.44,.005],[t,f.y+2.44,.5],.15,.15,{colour:'trim',shape:'round'})}
  });
 },
 balcony(c){
  const upper=c.faces.filter(f=>f.front&&f.floor>0);if(!upper.length)return c.skip('needs an upper floor');
  for(const f of upper)c.group(f.key,f.rank,g=>{
   // End the balcony between windows, clear of their trim and shutters.
   const t=(f.lo+f.hi)/2,most=Math.min(f.hi-f.lo-.1,7),ends=l=>[t-l/2,t+l/2].every(e=>f.windows.every(w=>e<w.t0-.62||e>w.t1+.62));
   let len=most;while(len>=1.6&&!ends(len))len-=.1;if(len<1.6)len=most;
   const iron=c.region==='creole',o={colour:iron?'iron':'trim',material:iron?'steel':'wood'},a=t-len/2,b=t+len/2;
   if(len<1.6)return g.fail('the front is too narrow');
   const thick=c.porch?.075:.12; // A porch roof passes just below.
   const deck=g.wall(f,'deck',t,f.y-thick/2,.5,[len,thick,1],{colour:'trim',material:'wood'});
   if(!c.porch)for(const [i,k] of [.08,.5,.92].entries())g.bar(f,'bracket'+i,[a+len*k,f.y-.5,.04],[a+len*k,f.y-.15,.6],.1,.1,o,true);
   const n=Math.max(6,Math.min(26,Math.round(len/(iron?.2:.26)))),form=k=>({kind:'grid',nx:k,ny:iron?2:1,bar:iron?.025:.12,frame:.06}),rail=g.panel(f,'rail',[a,.95],[b,.95],f.y+.48,.94,.05,{...o,form:form(n),on:[deck]});
   for(const [i,x] of [a+.03,b-.03].entries())g.panel(f,'end'+i,[x,.02],[x,.92],f.y+.48,.94,.05,{...o,form:form(Math.max(3,Math.round(n/len*.9))),on:[deck]});
   const hand=g.wall(f,'hand',t,f.y+.98,.95,[len+.1,.06,.14],{...o,on:[rail]});
   if(['creole','caribbean_colonial'].includes(c.region)){const top=c.under(f,1.05),k=Math.max(3,Math.round(len/2)+1);for(let i=0;i<k;i++)g.wall(f,'column'+i,a+.08+(len-.16)*i/(k-1),(f.y+1.01+top)/2,.95,[.11,top-f.y-1.01,.11],{colour:'trim',on:[hand]})}
  });
 },
 door_hood(c){
  if(c.porch)return c.skip('the porch covers the door');
  for(const f of c.faces.filter(f=>f.floor===0))for(const [i,d] of f.doors.entries())c.group(f.key+'_'+i,f.rank,g=>{
   const w=wide(d)+.7,t=mid(d),y=d.y1+(c.has('window_trim')?.15:.02);
   const roof=g.wall(f,'roof',t,y+.19,.36,[w,.34,.7],{shape:'taper',taper:0,colour:'roof'});
   for(const s of [-1,1])g.bar(f,s<0?'left':'right',[t+s*(w/2-.09),y-.34,.05],[t+s*(w/2-.09),y+.0,.46],.08,.08,{colour:'trim'},true);
   return roof;
  });
 },
 porch_rail(c){
  if(!c.porch)return c.skip('needs a porch');
  const f=c.front,{deck,posts,ramp}=c.porch,line=posts[0]?.n,pad=c.form.porch==='piers'?.42:.1;
  const run=(key,a,b)=>c.group(key,0,g=>{
   const l=Math.hypot(b[0]-a[0],b[1]-a[1]);if(l<.5)return g.fail('too short');
   g.panel(f,'rail',a,b,c.floor+.46,.88,.06,{form:{kind:'grid',nx:Math.max(2,Math.min(20,Math.round(l/.17))),ny:1,bar:.045,frame:.07},colour:'trim',on:[deck]});
  });
  for(let i=1;i<posts.length;i++){
   const a=posts[i-1].t+pad,b=posts[i].t-pad;
   if(ramp&&ramp.t0<b+.05&&ramp.t1>a-.05){
    // Leave the way to the ramp open and rail what is left beside it.
    if(ramp.t0-.15-a>.5)run(i+'a',[a,line],[ramp.t0-.15,line]);if(b-ramp.t1-.15>.5)run(i+'b',[ramp.t1+.15,line],[b,line]);continue;
   }
   run(String(i),[a,line],[b,line]);
  }
  if(posts.length)for(const [k,p] of [['left',posts[0]],['right',posts.at(-1)]])run(k,[p.t,.14],[p.t,line-pad]);
 },
 porch_brackets(c){
  if(!c.porch)return c.skip('needs a porch');
  const {posts}=c.porch;
  for(const [i,p] of posts.entries())c.group(String(i),0,g=>{
   for(const s of [-1,1]){if(!posts[i+s])continue;g.bar(c.front,s<0?'left':'right',[p.t+s*.1,p.top-.42,p.n],[p.t+s*.42,p.top-.06,p.n],.07,.06,{colour:'trim',on:[p.id]})}
  });
 }
};
