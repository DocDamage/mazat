export function furniture(kind,{block:B,tube:T,mat}){
 function legs(w,d,h,r=.065){
  const out=[];
  for(const x of [-1,1])for(const z of [-1,1])
   out.push(B('leg'+out.length,x*(w/2-r),0,z*(d/2-r),r,h,r));
  return out;
 }
 const sides=[-1,1];
 switch(kind){
  case 'dining_chair':{
   const seat=B('seat',0,.42,0,.49,.07,.48,legs(.49,.48,.42),mat,'horizontal');
   const posts=sides.map(k=>B('post'+(1+k),k*.19,.49,-.19,.055,.48,.065,seat));
   B('rest',0,.75,-.19,.325,.19,.055,posts,mat,'vertical');break;
  }
  case 'task_chair':case 'bar_stool':{
   const office=kind==='task_chair',h=office?.39:.66;
   const foot=T('foot',[0,0,0],[0,.06,0],office?.57:.39);
   const post=T('column',[0,.06,0],[0,h,0],.105,foot);
   if(office){
    const seat=B('seat',0,h,0,.55,.11,.48,post,'plastic','horizontal');
    B('back',0,h+.11,-.22,.52,.52,.095,seat,'plastic','vertical');
    for(const k of sides)B('arm'+(1+k),k*.245,h+.11,.065,.055,.18,.32,seat);
   }else{
    T('cushion',[0,h,0],[0,h+.11,0],.41,post,'wood');
    B('footrest',0,.24,.1425,.3,.05,.18,post);
   }break;
  }
  case 'armchair':case 'sectional_sofa':{
   const n=kind==='armchair'?1:3,w=.67*n;
   const frame=B('frame',0,0,0,w+.28,.31,.89,[],mat,'horizontal');
   for(const k of sides)B('arm'+(1+k),k*(w/2+.07),.31,0,.14,.32,.89,frame,mat,'vertical');
   for(let i=0;i<n;i++){
    const x=.67*(i-(n-1)*.5);
    B('back'+i,x,.31,-.34,.665,.58,.21,frame,'plastic','vertical');
    B('seat'+i,x,.31,.105,.665,.16,.68,frame,'plastic','panel');
   }
   if(n===3){
    const ext=B('chaise',-.67,0,.835,.67,.31,.78);
    B('pad',-.67,.31,.835,.67,.16,.78,ext,'plastic','panel');
   }break;
  }
  case 'coffee_table':case 'dining_table':case 'writing_desk':{
   const desk=kind==='writing_desk',coffee=kind==='coffee_table';
   const w=coffee?.85:1.6,d=coffee?.49:.8,h=coffee?.38:.71;
   const top=B('top',0,h,0,w,.07,d,legs(w,d,h),coffee?'glass':mat,coffee?'glass':'vertical');
   if(desk){
    const drawer=B('drawer',-.42,.535,.03,.5,.175,.57,top,mat,'panel');
    B('pull',-.42,.6,.344,.22,.05,.058,drawer,'aluminum');
    B('apron',0,.35,-.32,1.38,.36,.07,top,mat,'horizontal');
   }else if(coffee)B('shelf',0,.125,0,.655,.048,.34,['leg0','leg1','leg2','leg3']);
   break;
  }
  case 'single_bed':case 'double_bed':{
   const twin=kind==='double_bed',w=twin?1.64:1;
   const frame=B('frame',0,0,0,w,.285,2.04,[],mat,'horizontal');
   B('headboard',0,.285,-.98,w,.675,.08,frame,mat,'vertical');
   const mattress=B('mattress',0,.285,.04,w-.04,.22,1.93,frame,'plaster','panel');
   B('quilt',0,.505,.29,w-.04,.11,1.42,mattress,'plastic','horizontal');
   for(const k of twin?sides:[0])B('pillow'+(1+k),k*.4,.505,-.675,.66,.145,.39,mattress,'plaster');
   break;
  }
  case 'dresser':case 'nightstand':{
   const n=kind==='dresser'?4:2,w=n===4?1.36:.5;
   const body=B('body',0,0,0,w,n*.22+.06,.45,[],mat,'vertical');
   for(let i=0;i<n;i++){
    const front=B('drawer'+i,0,.04+i*.22,.255,w-.04,.195,.06,body,mat,'horizontal');
    B('handle'+i,0,.12+i*.22,.31,.18,.045,.05,front,'aluminum');
   }
   B('top',0,n*.22+.06,.025,w+.06,.065,.545,body);
   break;
  }
  case 'kitchen_island':{
   const body=B('body',0,0,0,1.72,.835,.68,[],mat,'vertical');
   B('top',0,.835,.06,1.95,.085,.88,body,'stone','panel');
   for(const k of sides){
    const id=B('drawer'+(k+1),k*.42,.085,.368,.815,.68,.056,body,mat,'vertical');
    B('pull'+(k+1),k*.42,.61,.421,.2,.045,.05,id,'aluminum');
   }break;
  }
  case 'display_case':case 'bookcase':{
   const glass=kind==='display_case';
   const foot=B('foot',0,0,0,1,.14,.44,[],mat,'horizontal');
   const posts=sides.map(k=>B('side'+(1+k),k*.47,.14,0,.06,1.68,.44,foot));
   B('back',0,.14,-.195,.88,1.68,.05,foot,mat,'vertical');
   for(let i=0;i<3;i++){
    const shelf=B('shelf'+i,0,.49+i*.42,0,.88,.06,.32,posts,glass?'glass':mat,glass?'glass':'plain');
    if(!glass)B('books'+i,(i-1)*.115,.55+i*.42,0,.38,.28,.19,shelf,'plaster','vertical');
   }
   B('cap',0,1.82,0,1,.075,.44,posts);
   if(glass)B('pane',0,.14,.2,.87,1.68,.04,foot,'glass','glass');
   break;
  }
  case 'floor_lamp':{
   const foot=T('foot',[0,0,0],[0,.065,0],.42);
   const pole=T('stem',[0,.065,0],[0,1.42,0],.06,foot);
   const shade=T('shade',[0,1.42,0],[0,1.74,0],.48,pole,'plaster');
   T('cap',[0,1.74,0],[0,1.81,0],.11,shade);break;
  }
  default:return false;
 }
 return true;
}
