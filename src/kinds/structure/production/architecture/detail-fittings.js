import {doorCase,lantern,archStones,flowerBox,corbel,bracket,curtains,ridgeTiles,carving,cheek} from './surfaces/fittings.js';
// Fittings that turn a trimmed box into a house someone lives in: door
// surrounds, lamps, brackets, heavy framing, curtains and window boxes.
const mid=w=>(w.t0+w.t1)/2,wide=w=>w.t1-w.t0,GABLE=/^r\d+_gable[02](_\d)?$/;
const doors=c=>c.faces.filter(f=>f.front).flatMap(f=>f.doors.map((d,i)=>({f,d,key:f.key+'_'+i})));
export const FITTINGS={
 door_case(c){
  for(const {f,d,key} of doors(c))c.group(key,f.rank,g=>{
   const w=wide(d)-.02,h=d.y1-f.y,head=Math.min(c.under(f,.2),f.y+2.76),H=head-f.y;
   if(H<h+.28)return g.fail('no wall above the door');
   const W=w+.62;g.wall(f,'case',mid(d),f.y+H/2,.08,[W,H,.16],{...doorCase(W,H,.16,{w,h,transom:Math.min(.28,H-h-.2)}),colour:'trim',tones:{mat_int:'pane'},finish:{mat_ext:'paint',mat_int:'iron',mat_trim:'paint'}});
  });
 },
 stone_arch(c){
  for(const {f,d,key} of doors(c))c.group(key,f.rank,g=>{
   const w=wide(d)-.1,rise=.36,spring=d.y1-f.y-rise,W=w+.5,H=spring+rise+.26;
   g.wall(f,'stones',mid(d),f.y+H/2+.005,.05,[W,H,.1],{...archStones(W,H,.1,{w,spring:spring+.02,rise}),colour:'foundation',material:'stone'});
   g.wall(f,'spandrel',mid(d),d.y1-rise/2,-.03,[w+.1,rise,.055],{shape:'form',form:{kind:'spandrel'},material:'stone',colour:'foundation',finish:'stone',inset:true});
  });
 },
 lamp(c){
  for(const {f,d,key} of doors(c))c.group(key,f.rank,g=>{
   const side=[-1,1].map(s=>s<0?d.t0-.62:d.t1+.62).find(t=>t>f.lo+.25&&t<f.hi-.25&&f.windows.every(w=>t<w.t0-.3||t>w.t1+.3)&&(!c.porch||c.porch.posts.every(p=>Math.abs(p.t-t)>.2)));
   if(side===undefined)return g.fail('no wall beside the door');
   g.wall(f,'lantern',side,f.y+1.72,.2,[.3,.62,.4],{...lantern(.3,.62,.4),material:'steel',colour:'iron',tones:{mat_int:'glow'}});
  });
 },
 curtains(c){
  for(const f of c.faces)for(const [i,w] of f.windows.entries())c.group(f.key+'_'+i,f.rank+3,g=>{
   const W=wide(w)-.04,H=w.y1-w.y0-.04;g.wall(f,'pair',mid(w),(w.y0+w.y1)/2,-.14,[W,H,.05],{...curtains(W,H,.05),colour:'cloth',tones:{mat_trim:'brass'},inset:true,material:'wood',on:c.shell.filter(r=>r.id.startsWith(f.key+'_')&&/lintel$/.test(r.id)).map(r=>r.id)});
  });
 },
 flower_boxes(c){
  for(const f of c.faces.filter(f=>f.front))for(const [i,w] of f.windows.entries())c.group(f.key+'_'+i,0,g=>{
   const W=wide(w)+.24,key='shutters_'+f.key+'_'+i;g.wall(f,'box',mid(w),w.y0-.13,.185,[W,.52,.36],{...flowerBox(W,.52,.36,7+i),colour:'trim',tones:{mat_int:'leaf',mat_trim:'petal'},through:[key+'_left',key+'_right'],on:c.shell.filter(r=>r.id.startsWith(f.key+'_')&&/sill$/.test(r.id)).map(r=>r.id)});
  });
 },
 modillions(c){
  if(c.roof!=='gable'||c.across)return c.skip('needs an eave to the street');
  for(const f of c.faces.filter(f=>f===c.top(f)&&f.axis===c.front.axis))c.group(f.wall,f.rank,g=>{
   const y=c.under(f,.05),e=.02,frieze=g.wall(f,'frieze',mid({t0:f.lo,t1:f.hi}),y-.09,.02,[f.hi-f.lo-.28,.17,.04],{colour:'trim'});
   const deep=.17,top=c.under(f,deep+.05)-e,n=Math.round((f.hi-f.lo)/.62);
   for(let i=0;i<n;i++)g.wall(f,'block'+i,f.lo+.3+(f.hi-f.lo-.6)*i/(n-1),top-.05,.04+deep/2,[.12,.1,deep],{colour:'trim',may:true,on:[frieze]});
  });
 },
 // Storey beam on the ends of the floor joists, with carved corner corbels.
 joist_beam(c){
  if(c.floors<2)return c.skip('needs an upper floor');
  for(const f of c.faces.filter(f=>f.floor===1))c.group(f.key,f.rank,g=>{
   const u=f.axis==='u',e=u?.16:0,L=f.hi-f.lo,beam=g.wall(f,'beam',(f.lo+f.hi)/2,f.y-.02,.08,[L+2*e,.24,.16],{colour:'trim'}),n=Math.round(L/(u?.86:1));
   const low=c.faces.find(q=>q.wall===f.wall&&q.floor===0),arch=low.doors.map(d=>[d.t0-.3,d.t1+.3]);
   for(let i=0;i<n;i++){const t=f.lo+.62+(L-1.24)*i/(n-1);g.wall(f,'joist'+i,t,f.y-.225,.1,[.2,.17,.2],{colour:'trim',may:true,on:[beam]})}
   for(const [i,out] of f.outside.entries())if(out&&u)g.wall(f,'corbel'+i,i?f.hi-.12:f.lo+.12,f.y-.44,.19,[.2,.6,.16],{...corbel(.2,.6,.16),colour:'trim',on:[beam],may:true});
  });
 },
 // Ridge covering, interrupted by the chimney.
 ridge_tiles(c){
  const list=c.shell.filter(r=>/^r\d+_ridge$/.test(r.id));if(!list.length)return c.skip('needs a ridge');
  const roofs=c.shell.filter(r=>/^r\d+_/.test(r.id)),top=Math.max(...roofs.map(r=>c.solid.get(r.id).hi[1])),stack=c.shell.find(r=>r.id==='chimney');
  for(const r of list)c.group(r.id,0,g=>{
   const l=r.size[0],clay=c.form.finish?.brick==='block',h=clay?.2:.1,d=clay?.34:.26,y=top-r.center[1]+h/2-(clay?.1:.06),cut=stack?(()=>{const s=c.solid.get('chimney'),k=c.solid.get(r.id);const ax=k.hi[0]-k.lo[0]>k.hi[2]-k.lo[2]?0:2,m=(k.hi[ax]+k.lo[ax])/2;return [s.lo[ax]-m-.01,s.hi[ax]-m+.01]})():null;
   const spans=cut&&cut[0]>-l/2&&cut[1]<l/2?[[-l/2,cut[0]],[cut[1],l/2]]:[[-l/2,l/2]],on=roofs.filter(q=>/_(front|rear)\d$/.test(q.id)).map(q=>q.id).slice(0,4);
   for(const [i,[a,b]] of spans.entries())g.on(r,'run'+i,[(a+b)/2,y,0],[b-a,h,d],{...ridgeTiles(b-a,h,d,clay?.42:.6),colour:clay?'pot':'roof',finish:clay?'adobe':'stone',on:[r.id,...on],through:roofs.map(q=>q.id)});
  });
 },
 // Few, heavy members: corner posts, plates and one brace beside each corner.
 heavy_frame(c){
  for(const f of c.faces)c.group(f.key,f.rank,g=>{
   const top=f===c.top(f),low=f.floor?f.y+.1:f.y+(c.has('plinth')?.48:.02),high=top?c.under(f,.1):f.y+2.64,w=.29,o={colour:'trim'};
   for(const i of [0,1])if(f.outside[i])g.wall(f,'post'+i,i?f.hi-w/2+(f.axis==='u'?.1:0):f.lo+w/2-(f.axis==='u'?.1:0),(low+high)/2,.05,[w,high-low,.1],o);
   if(top)g.wall(f,'plate',(f.lo+f.hi)/2,high-.1,.04,[f.hi-f.lo-2*w,.18,.08],{...o,may:true});
   if(!f.floor){let t=f.lo+w;for(const [i,d] of [...f.doors,null].entries()){const e=d?d.t0-.3:f.hi-w;if(e-t>.3)g.wall(f,'sill'+i,(t+e)/2,low+.08,.04,[e-t,.16,.08],o);if(d)t=d.t1+.3}}
   const y0=low+(f.floor?.1:.24),y1=high-(top?.2:.04),run=Math.min(1.15,(f.hi-f.lo)*.17);
   for(const s of [-1,1]){
    const edge=s<0?f.lo+w:f.hi-w,a=edge+s*.05,b=edge-s*run,clear=[...f.windows,...f.doors].every(q=>s<0?q.t0-(q.y0>f.y?.58:.32)>b:q.t1+(q.y0>f.y?.58:.32)<b);
    if(clear)g.bar(f,'brace'+(s<0?0:1),[a,y0,.035],[b,y1,.035],.24,.07,{...o,may:true});
   }
  });
 },
 // King post, two struts and a tie beam in the gable.
 gable_truss(c){
  const list=c.shell.filter(r=>GABLE.test(r.id)&&(r.taper??0)===0);if(!list.length)return c.skip('needs a gable');
  for(const r of list)c.group(r.id,2,g=>{
   const [w,h]=r.size,z=c.outward(r)*(r.size[2]/2+.045),o={colour:'trim'},y0=-h/2+.12,k=(y0+.1+h/2)/h;
   const tie=g.on(r,'tie',[0,y0,z],[w*(1-k)-.02,.22,.09],o),peak=h/2-.5;g.on(r,'king',[0,(y0+.12+peak)/2,z],[.18,peak-y0-.12,.09],{...o,on:[r.id,tie]});
   for(const s of [-1,1]){const x0=s*.16,x1=s*w*.235,a=y0+.14,b=y0+h*.42,l=Math.hypot(x1-x0,b-a);g.on(r,'strut'+(s<0?0:1),[(x0+x1)/2,(a+b)/2,z],[.15,l-.08,.08],{...o,roll:Math.atan2(-(x1-x0),b-a),may:true})}
  });
 },
 // Timber head and sill to every window, as in a framed wall.
 window_beams(c){
  for(const f of c.faces)for(const [i,w] of f.windows.entries())c.group(f.key+'_'+i,f.rank,g=>{
   const cap=Math.min(.15,c.under(f,.09)-w.y1-.01);if(cap>.07)g.wall(f,'head',mid(w),w.y1+cap/2,.045,[wide(w)+.5,cap,.09],{colour:'trim',may:true});
   if(!(f.front&&c.has('flower_boxes')))g.wall(f,'sill',mid(w),w.y0-.065,.06,[wide(w)+.3,.13,.12],{colour:'trim',may:true});
  });
 },
 // Braced porch beam with a carved panel and exposed rafter ends.
 porch_frame(c){
  if(!c.porch||c.porch.posts.length!==2)return c.skip('needs a porch on two piers');
  const f=c.front,ps=c.porch.posts,line=ps[0].n,y=c.floor+2.5,roof=c.shell.find(r=>r.id==='porchroof');
  c.group('beam',0,g=>{
   for(const [i,p] of ps.entries()){const s=i?-1:1;g.wall(f,'brace'+i,p.t+s*.44,y-.25,line,[.13,.5,.52],{...bracket(.13,.5,.52),yaw:s*c.turnSign*Math.PI/2,colour:'trim',on:['porchbeam',p.id],through:['porchbeam',p.id]})}
   g.wall(f,'carving',(ps[0].t+ps[1].t)/2,y+.12,line+.16,[2.9,.22,.04],{...carving(2.9,.22,.04),colour:'sash',on:['porchbeam']});
  });
  if(roof)c.group('rafters',0,g=>{const [w,h,t]=roof.size,n=Math.round((w-.5)/.62);for(let i=0;i<=n;i++)g.on(roof,'tail'+i,[(w-.5)*(i/n-.5),-h/2+.12,-t/2-.065],[.12,.3,.13],{colour:'trim',may:true})});
 },
 // Knee braces from the corner posts to the eaves.
 eave_braces(c){
  if(c.across||c.eave<.6)return c.skip('needs deep eaves');
  for(const f of c.faces.filter(f=>f===c.top(f)&&f.axis===c.front.axis))c.group(f.wall,f.rank,g=>{
   const d=c.eave*.62,top=c.under(f,d)-.17,H=.62;for(const i of [0,1])if(f.outside[i])g.wall(f,'brace'+i,i?f.hi-.25:f.lo+.25,top-H/2,d/2,[.13,H,d],{...bracket(.13,H,d),colour:'trim',may:true});
  });
 },
 // Stone cheeks beside the porch steps, each with a newel post behind it.
 step_cheeks(c){
  if(!c.porch?.ramp)return c.skip('needs porch steps');
  const f=c.front,{ramp}=c.porch;c.group('front',0,g=>{
   for(const [i,t] of [ramp.t0-.21,ramp.t1+.21].entries()){g.wall(f,'cheek'+i,t,.24,2.4,[.4,.48,.78],{...cheek(.4,.48,.78),colour:'foundation',material:'stone',ground:true});g.wall(f,'newel'+i,t,c.floor+.46,1.86,[.24,.92,.24],{shape:'form',form:{kind:'parts',parts:[{p:'prism',s:0,ax:'y',pts:[[-.09,-.09],[.09,-.09],[.09,.09],[-.09,.09]],z:[-.46,.4]},{p:'prism',s:0,ax:'y',pts:[[-.12,-.12],[.12,-.12],[.12,.12],[-.12,.12]],z:[.4,.46],b:.012}]},colour:'trim',on:['porch']})}
  });
 },
 knee_braces(c){
  const list=c.shell.filter(r=>GABLE.test(r.id)&&(r.taper??0)===0);if(!list.length||c.across||c.verge<.4)return c.skip('needs a wide verge');
  for(const r of list)c.group(r.id,2,g=>{
   const [w,h]=r.size,s=c.outward(r),d=c.verge*.8,z=s*(r.size[2]/2+d/2);
   for(const [i,k] of [-.27,0,.27].entries()){const top=h/2-Math.abs(k)*2*h-(k?.2:.27),H=k?.4:.56;g.on(r,'brace'+i,[k*w,top-H/2,z],[.13,H,d],{...flip(bracket(.13,H,d),s),colour:'trim',may:true})}
  });
 },
 gable_band(c){
  for(const r of c.shell.filter(r=>GABLE.test(r.id)&&(r.taper??0)===0))c.group(r.id,2,g=>{const [w,h]=r.size,z=c.outward(r)*(r.size[2]/2+.035);g.on(r,'band',[0,-h/2+.1,z],[w*(1-.2/h)-.1,.2,.07],{colour:'trim'})});
 },
 // A light in each gable is made elsewhere; this one frames ribbon windows.
 casings(c){
  for(const f of c.faces)for(const [i,w] of f.windows.entries())c.group(f.key+'_'+i,f.rank,g=>{
   const h=w.y1-w.y0,o={colour:'trim'};for(const s of [-1,1])g.wall(f,s<0?'left':'right',s<0?w.t0-.06:w.t1+.06,(w.y0+w.y1)/2,.025,[.12,h,.05],o);
   const cap=Math.min(.16,c.under(f,.06)-w.y1-.02);if(cap>.05)g.wall(f,'head',mid(w),w.y1+cap/2,.035,[wide(w)+.36,cap,.07],o);g.wall(f,'sill',mid(w),w.y0-.05,.055,[wide(w)+.34,.1,.11],o);
  });
 }
};
const flip=(m,s)=>s>0?m:{...m,form:{...m.form,parts:m.form.parts.map(q=>({...q,pts:q.pts.map(([z,y])=>[-z,y])}))}};
