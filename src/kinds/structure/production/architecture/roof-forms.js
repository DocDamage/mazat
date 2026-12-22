import {Quaternion,Vector3,Matrix4} from 'three';
import {cover} from './skin/forms.js';
// Regional roofs over one wing. Every plane is a module whose width runs along
// the eave, height up the slope and depth outwards. The underside of a plane
// lies on the roof line, so walls and gables meet it from below.
const EPS=1e-6,Y=new Vector3(0,1,0),rad=d=>d*Math.PI/180;
// Roof line from the eave to the ridge: [distance from the wall, height above
// the wall head]. The line passes through [0,0], where the wall stands.
export function roofLine(line,run,pitch,eave){
 const t=Math.tan(rad(pitch)),top=run*t;
 if(line==='bell'){const k=Math.min(.9,run*.22),s=Math.tan(rad(Math.max(16,pitch*.5)));return [[-eave,-eave*s],[k,k*s],[run,k*s+(run-k)*t]]}
 if(line==='curve')return [[-eave,-eave*t*.42],[run*.28,run*.28*t*.55],[run*.64,run*.64*t*.76],[run,top]];
 if(line==='steep'){const k=run*.42,s=Math.tan(rad(Math.max(18,pitch*.6)));return [[-eave,-eave*t],[k,k*t],[run,k*t+(run-k)*s]]}
 if(line==='gambrel'){const k=run*.4,a=Math.tan(rad(63)),b=Math.tan(rad(27));return [[-eave,-eave*a],[k,k*a],[run,k*a+(run-k)*b]]}
 return [[-eave,-eave*t],[run,top]];
}
export function regionalRoof({raw,rect,tag,form,look,sup,yTop,front,wall,paint,wallMat}){
 const span=[rect.u[1]-rect.u[0],rect.v[1]-rect.v[0]],mid=[(rect.u[0]+rect.u[1])/2,(rect.v[0]+rect.v[1])/2];
 // a runs along the ridge and b across it. b is positive towards the street
 // when the slope faces it; a is positive towards it when the gable does.
 let along=span[0]>=span[1];if(form.roof==='gable'&&front)along=(front.axis==='u')!==form.across;
 const A=along?span[0]:span[1],B=along?span[1]:span[0],faces=!!front&&(front.axis==='u')===along,sign=front?front.out:1;
 const at=(a,b,y)=>{const p=faces?[a,b*sign]:[a*sign,b];return along?new Vector3(mid[0]+p[0],yTop+y,mid[1]+p[1]):new Vector3(mid[0]+p[1],yTop+y,mid[1]+p[0])};
 const roof=paint(form.tone??look.roofs[0]),trim=paint(look.trim),skin=paint(look.sidings[0]),half=B/2,e=form.eave,verge=form.verge;
 const surface=form.cover,thick=form.thick;
 // One plane from the middle of its lower edge to the middle of its upper edge.
 const pane=(id,low,high,wLow,wHigh,refs,t=thick,shape=surface)=>{
  const y=high.clone().sub(low),l=y.length();y.normalize();
  const z=Y.clone().addScaledVector(y,-y.y).normalize(),x=new Vector3().crossVectors(y,z),q=new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x,y,z));
  return raw(tag+id,low.clone().add(high).multiplyScalar(.5).addScaledVector(z,t/2),q,[wLow,l,t],refs,'wood',{shape:'form',form:{...cover(shape,wLow,l),taper:Math.min(1,Math.max(0,wHigh/wLow))},taper:Math.min(1,Math.max(0,wHigh/wLow)),colors:roof});
 };
 const beam=(id,a0,a1,b,y,refs,s=.18)=>{const p=at(a0,b,y),r=at(a1,b,y),d=r.clone().sub(p),l=d.length();return raw(tag+id,p.add(r).multiplyScalar(.5),new Quaternion().setFromUnitVectors(new Vector3(1,0,0),d.normalize()),[l,s,s],refs,'wood',{colors:trim})};
 // Wooden gables carry the siding or logs of the wall below.
 const boards=(h,taper,apex)=>wallMat!=='wood'?{shape:'taper',taper,apex}:{shape:'form',taper,apex,form:{kind:'courses',taper,apex,...(form.walls==='logs'?{n:Math.max(1,Math.round(h/.29)),lap:.07,round:true}:{n:Math.max(1,Math.round(h/.25)),lap:.02})}};
 // An upright triangle or trapezoid in a gable wall, facing along a.
 const gable=(id,a,b,y,wLow,h,wHigh,refs,apex=0,t=wall)=>{
  const z=at(a+(a<0?-1:1),0,0).sub(at(a,0,0)).normalize(),x=new Vector3().crossVectors(Y,z),flip=x.dot(at(a,1,0).sub(at(a,0,0)));
  return raw(tag+id,at(a,b,y+h/2),new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x,Y,z)),[wLow,h,t],refs,wallMat,{...boards(h,wHigh/wLow,apex*Math.sign(flip)),colors:skin});
 };
 if(form.roof==='flat'||form.roof==='parapet'){
  const big=form.roof==='flat'?.5:.02,box=(id,a,b,y,size,refs,mat,extra)=>raw(tag+id,at(a,b,y),new Quaternion(),along?size:[size[2],size[1],size[0]],refs,mat,extra);
  const lid=box('lid',0,0,.12,[A+big,.24,B+big],sup,'wood',{colors:form.roof==='flat'?roof:skin});
  if(form.roof==='flat'){
   // Layered brushwood and slate edges under a flat earth roof.
   const band=box('band',0,0,.33,[A+.12,.18,B+.12],[lid],'wood',{colors:paint('#7d3b2c')});box('lip',0,0,.48,[A+.7,.12,B+.7],[band],'stone',{colors:roof});
   return {top:.54,ridge:lid};
  }
  for(const [k,[s,end]] of [[-1,0],[1,0],[-1,1],[1,1]].entries()){
   const l=end?B-.48:A,t=.24,size=end?[t,.72,l]:[l,.72,t],p=end?[s*(A/2-t/2),0]:[0,s*(B/2-t/2)];
   const w=box('parapet'+k,p[0],p[1],.6,size,[lid],wallMat,{colors:skin});
   if(form.coping){
    const c=form.coping,a=end?[p[0],-B/2]:[-A/2,p[1]],b=end?[p[0],B/2]:[A/2,p[1]],from=at(a[0],a[1],.98),to=at(b[0],b[1],.98),d=to.clone().sub(from);
    raw(tag+'coping'+k,from.add(to).multiplyScalar(.5),new Quaternion().setFromUnitVectors(Y,d.clone().normalize()),[c,d.length(),c],[w],wallMat,{shape:'round',colors:{...skin,mat_trim:skin.mat_ext}});
   }
  }
  return {top:.96,ridge:lid};
 }
 // Four sloping sides between two rings, given as insets from the walls. Ridge
 // tiles cover the joint at each corner.
 const ring=(id,[d0,y0],[d1,y1],a,b,refs)=>{
  const sides=[['F',0,1],['R',0,-1],['A',1,0],['B',-1,0]].map(([k,da,db])=>{
   const w=d=>2*Math.max(0,(da?b:a)-d);
   return pane(k+id,at(da*(a-d0),db*(b-d0),y0),at(da*(a-d1),db*(b-d1),y1),w(d0),w(d1),refs);
  }),lift=thick*Math.hypot(d1-d0,y1-y0)/(d1-d0)-(surface==='thatch'?.1:.07);
  for(const [i,da] of [1,-1].entries())for(const [j,db] of [1,-1].entries()){
   const p=at(da*(a-d0),db*(b-d0),y0+lift),q=at(da*(a-d1),db*(b-d1),y1+lift),y=q.clone().sub(p),l=y.length();y.normalize();
   const z=Y.clone().addScaledVector(y,-y.y).normalize(),turn=new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3().crossVectors(y,z),y,z));
   raw(tag+'edge'+i+j+id,p.clone().add(q).multiplyScalar(.5),turn,[surface==='thatch'?.3:.24,l+.06,.14],[sides[j],sides[2+i]],'wood',{colors:roof});
   if(form.flare&&d0<0&&/^0/.test(id)){
    // An upturned tile closes the corner of a curved eave.
    const tip=at(da*(a-d0+.3),db*(b-d0+.3),y0+lift+form.flare),n=tip.clone().sub(p),m=n.length();n.normalize();const up=Y.clone().addScaledVector(n,-n.y).normalize();
    raw(tag+'tip'+i+j,p.clone().add(tip).multiplyScalar(.5),new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3().crossVectors(n,up),n,up)),[.26,m+.1,.16],[tag+'edge'+i+j+id],'wood',{shape:'taper',taper:.25,colors:roof});
   }
  }
  return sides;
 };
 if(form.roof==='tiers'){
  let a=A/2,b=B/2,y=0,refs=sup,last=null;
  for(let k=0;k<3;k++){
   const run=b*(k<2?.5:1),line=roofLine('curve',b,form.pitch,e*(1-k*.18)),slope=line.at(-1)[1]/b,stop=k<2?[run,run*slope*.72]:null;
   const pts=stop?[line[0],stop]:[line[0],line[2],line[3]];let prior=refs;
   for(let i=0;i<pts.length-1;i++)prior=ring(k+'_'+i,[pts[i][0],y+pts[i][1]],[pts[i+1][0],y+pts[i+1][1]],a,b,prior);
   refs=prior;last=y+pts.at(-1)[1];
   if(stop){
    // A short neck carries the next, smaller roof.
    a-=run-.12;b-=run-.12;const h=.6,c=at(0,0,last+h/2-.1);
    refs=[raw(tag+'neck'+k,c,new Quaternion(),along?[a*2,h+.2,b*2]:[b*2,h+.2,a*2],prior,'wood',{colors:trim})];y=last+h;
   }
  }
  return {top:last,ridge:refs[0],apex:last};
 }
 if(form.roof==='hip'||form.roof==='irimoya'){
  const line=roofLine(form.line,half,form.pitch,e),slab=thick/Math.cos(rad(form.pitch));
  let refs=sup,top=line.at(-1)[1],ridge=null;
  if(form.deck){
   // A flat deck cuts the top off a steep roof.
   const cut=half-form.deck/2,y=cut*Math.tan(rad(form.pitch));refs=ring('0',line[0],[cut,y],A/2,B/2,refs);
   const size=[A-2*cut+.3,.2,2*(half-cut)+.3];ridge=raw(tag+'deck',at(0,0,y+slab*.6),new Quaternion(),along?size:[size[2],size[1],size[0]],refs,'wood',{colors:trim});crosses(y,[line[0],[cut,y]]);
   return {top:y+slab*.6+.1,ridge};
  }
  if(form.roof==='hip'){
   const len=A-B;
   for(let i=0;i<line.length-1;i++)refs=ring(String(i),line[i],line[i+1],A/2,B/2,refs);
   ridge=len>.3?beam('ridge',-len/2,len/2,0,top+slab*.6,refs,.22):refs[0];
  }else{
   // Hipped skirt, then a gable that rises from it.
   const cut=half*.46,k=line.findIndex(p=>p[0]>=cut),p=line[k-1],q=line[k],y=p[1]+(q[1]-p[1])*(cut-p[0])/(q[0]-p[0]),skirt=[...line.slice(0,k),[cut,y]],upper=[[cut-.02,y],...line.slice(k)],over=.42,w=A-2*cut+2*over;
   for(let i=0;i<skirt.length-1;i++)refs=ring(String(i),skirt[i],skirt[i+1],A/2,B/2,refs);
   ridge=beam('ridge',-w/2,w/2,0,top+slab*.6,refs,.24);
   for(let i=0;i<upper.length-1;i++)for(const [n,s] of [['front',1],['rear',-1]])pane(n+i,at(0,s*(half-upper[i][0]),upper[i][1]),at(0,s*(half-upper[i+1][0]),upper[i+1][1]),w,w,[ridge,...refs]);
   for(const [n,s] of [['0',-1],['2',1]])gable('gable'+n,s*(A/2-cut-.08),0,y,2*(half-cut),top-y,0,refs);
  }
  crosses(top,line);
  return {top:top+slab,ridge};
 }
 // Gables. Both slopes start at the ridge, so a long rear slope stays above
 // its wall head instead of cutting through it.
 const salt=form.line==='salt',shift=salt?B*.14:0,F=half-shift,R=half+shift,line=roofLine(salt?'straight':form.line,F,form.pitch,e),top=line.at(-1)[1],rear=salt?[[-e,-e*top/R],[R,top]]:line;
 const slab=thick/Math.cos(rad(form.pitch)),len=A+2*verge,ridge=beam('ridge',-len/2,len/2,shift,top-.1,sup,.18);
 for(const [n,s,run,pts] of [['front',1,F,line],['rear',-1,R,rear]])for(let i=0;i<pts.length-1;i++)
  pane(n+i,at(0,shift+s*(run-pts[i][0]),pts[i][1]),at(0,shift+s*(run-pts[i+1][0]),pts[i+1][1]),len,len,[ridge,...sup]);
 const wallLine=[[0,0],...line.filter(p=>p[0]>EPS)];
 for(const [n,s] of [['0',-1],['2',1]]){
  let refs=sup;
  for(let i=0;i<wallLine.length-1;i++){const [p,q]=[wallLine[i],wallLine[i+1]];refs=[gable('gable'+n+(i?'_'+i:''),s*(A/2-wall/2),0,p[1],B-2*p[0],q[1]-p[1],salt?0:Math.max(0,B-2*q[0]),refs,salt?shift/B:0)]}
 }
 crosses(top,line);
 return {top:top+slab,ridge};
 // Smaller gables on the street slope, flush with the front wall.
 function crosses(limit,line){
  if(!form.cross||!front||!faces&&form.roof==='gable')return;
  const t=Math.tan(rad(form.crossPitch)),n=form.crosses,over=.28;let w=Math.min(form.cross,A/n-1);
  w=Math.min(w,2*(limit-.35)/t);if(w<1.4)return;
  const h=w/2*t,deep=line.findLast(p=>p[1]<=h)??[0,0],next=line[line.indexOf(deep)+1]??line.at(-1),back=deep[0]+(next[1]-deep[1]>EPS?(h-deep[1])*(next[0]-deep[0])/(next[1]-deep[1]):0);
  for(let i=0;i<n;i++){
   const a=n===1?-A*.2*(form.roof==='hip'?.6:1):(i-.5)*A*.5,id='cross'+i+'_',f=faces?1:1,face=half+.05,z=at(a,face+1,0).sub(at(a,face,0)).normalize(),x=new Vector3().crossVectors(Y,z);
   const wallId=raw(tag+id+'wall',at(a,face-wall/2,h/2),new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x,Y,z)),[w,h,wall],sup,wallMat,{...boards(h,0,0),colors:skin});
   const d=back+.05+over,m=face+over-d/2;
   for(const s of [-1,1])pane(id+(s<0?'left':'right'),at(a+s*(w/2+.22),m,-.22*t),at(a,m,h),d*f,d*f,[wallId,...sup],Math.min(thick,.2));
  }
 }
}
