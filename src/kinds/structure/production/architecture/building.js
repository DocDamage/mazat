import {Quaternion,Vector3} from 'three';
import {BUILDINGS,SIZES,selection,WINDOW_SPAN} from './catalog.js';
import {furnish} from './furnishings.js';
import {planner} from './plan.js';
import {transformMotion} from './mechanisms.js';
const yaw=a=>new Quaternion().setFromAxisAngle(new Vector3(0,1,0),a).toArray();
const pitch=a=>new Quaternion().setFromAxisAngle(new Vector3(1,0,0),a).toArray();
const rise=2.8,slab=.16,wall=.2,stairEdge=1.9;
export function buildingPlan(input,options={}){
 const s=selection(input.type,input.style,input.size,input.material),spec=BUILDINGS[s.type];if(!spec)throw Error('Choose a building type');
 const [defaultW,defaultD,defaultFloors,defaultRoof]=spec,w=options.width??defaultW,d=options.depth??defaultD,n=options.floors??defaultFloors,roof=options.roof??defaultRoof;
 if(!Number.isFinite(w)||!Number.isFinite(d)||w<6||d<6||w>18||d>18||!Number.isInteger(n)||n<1||n>4||!['flat','gable','hip','parapet','none'].includes(roof))throw Error('Building dimensions out of range');
 if(s.type==='city_block'){
  if(n!==1||w<14||d<14)throw Error('City block requires one storey per lot and at least 14 × 14 metres');
  const rows=[],lotW=(w-2)/2,lotD=(d-2)/2;
  for(let i=0;i<4;i++){
   const prefix='lot'+i+'_',type=['house','shop','village_hall','outpost'][i],inner=selection(type,s.style,s.size,s.material);
   const offset=[(i%2?1:-1)*(lotW/2+1),0,(i<2?-1:1)*(lotD/2+1)].map(v=>v*SIZES[s.size]);
   // All entrances face the central street, including the two southern lots.
   const turn=new Quaternion(...yaw(i<2?0:Math.PI));
   for(const r of shell(inner,lotW,lotD,1,roof==='none'?'none':BUILDINGS[type][3],true)){
    const center=new Vector3(...r.center).applyQuaternion(turn).add(new Vector3(...offset)).toArray();
    rows.push({...r,id:prefix+r.id,center,rotation:turn.clone().multiply(new Quaternion(...r.rotation)).toArray(),supports:r.supports.map(id=>prefix+id),...(r.motion?{motion:transformMotion(r.motion,turn,offset,prefix)}:{})});
   }
  }
  const {box,rows:paths}=planner(s);box('street_x',[0,.05,0],[w,.1,1.7],[],'asphalt','plain');
  for(const k of [-1,1])box('street_z'+(k+1),[0,.05,k*(d/4+.43)],[1.7,.1,d/2-.86],[],'asphalt','plain');
  return rows.concat(paths);
 }
 return shell(s,w,d,n,roof,false);
}

function shell(s,w,d,n,roof,lot){
 const {rows,box:B,bar:A}=planner(s),mat=s.material;
 const accent=({medieval:'wood',japanese:'wood',cyberpunk:'steel',steampunk:'copper',modern:'aluminum',scifi:'aluminum',gothic:'stone',classical:'plaster',wasteland:'steel',colonial:'wood'})[s.style];
 const foundation=B('foundation',[0,.15,0],[w,.3,d],[],'reinforced_concrete','plain');
 let base=[foundation],deck=foundation;
 for(let level=0;level<n;level++){
  const y=.3+rise*level,h=rise-slab,tag='f'+level+'_',cols=[],post=!lot&&n<4?.36:wall;
  const rearPost=!lot&&n<=2?.36:wall;
  if(!lot&&n<4)for(const x of [-1,1])for(const z of n===3?[1]:[-1,1]){
   cols.push(B(tag+'column'+cols.length,[x*(w/2-.18),y+h/2,z*(d/2-.18)],[.36,h,.36],base,accent));
  }
  const simple=lot||n>=3;
  const opening=level===0?Math.min(2,w*.24):Math.min(3,w*.4),top=level===0?2.18:2.15;
  // Frame the front opening and glazed bays with discrete jambs and lintels.
  function bay(id,cx,cz,len,aperture,sill,rotated=false){
   if(sill>0)aperture=Math.min(len-.58,aperture*WINDOW_SPAN[s.type]);
   const add=(name,offset,low,width,height,depth,parents,m=mat,pattern='panel')=>
    B(tag+id+name,[cx+(rotated?0:offset),y+low+height/2,cz-(rotated?offset:0)],[width,height,depth],parents,m,pattern,yaw(rotated?Math.PI/2:0));
   const jambs=[-1,1].map(k=>add('jamb'+(k+1),k*(len+aperture)/4,0,(len-aperture)/2,top,wall,base));
   const lintel=add('lintel',0,top,len,h-top,wall,[...jambs,...cols]);
   if(sill>0){
    // Tall façades use floor-level glazing instead of a separate masonry sill.
    const low=n>=3?0:sill;
    const ledge=low?add('sill',0,0,aperture,low,wall,base):null;
    add('glass',0,low,aperture,top-low,.055,ledge?[ledge,lintel]:[...base,lintel],'glass','glass');
   }
   return lintel;
  }
  const rearWidth=w-2*rearPost;
  // Split the rear load path around the tower portal. No hidden solid
  // collider may span the opening at an upper landing.
  const rear=n>1?[-1,1].map(side=>B(tag+'rear'+(side+1),
   [side*(rearWidth+1.4)/4,y+h/2,-d/2+.1],[(rearWidth-1.4)/2,h,wall],base,mat,'panel')):
   [lot?B(tag+'rear',[0,y+h/2,-d/2+.1],[rearWidth,h,wall],base,mat,'panel'):bay('rear',0,-d/2+.1,rearWidth,w*.48,.95)];
  const lintel=bay('front',0,d/2-.1,w-2*post,opening,level===0?0:.8);
  if(level===0){
   // Start in the open pose. The panel folds inward beside the clear aisle.
   const x=-opening/2+.063,z=d/2-.175,len=opening-.126,scale=SIZES[s.size];
   const moving=()=>{rows.at(-1).motion={kind:'hinge',group:'entry',pivot:[x*scale,y*scale,z*scale],axis:[0,1,0],amount:-Math.PI/2}};
   const glazed=['mall','hospital','station','hotel','shop','tower'].includes(s.type);
   const leaf=B('entry_leaf',[x,y+1.08,z-len*.5],[len,2.12,.064],[tag+'frontjamb0'],
    glazed?'glass':'wood',glazed?'glass':'vertical',yaw(Math.PI/2));moving();
   B('entry_pull',[x+.070,y+1,z-len+.16],[.13,.34,.076],[leaf],'steel','plain',yaw(Math.PI/2));moving();
  }
  const supports=[...cols,...rear,lintel];
  for(const k of [-1,1]){
   const x=k*(w/2-.1),len=d-post-rearPost,cz=(rearPost-post)/2;
   if(!simple&&(k>0||n===1))supports.push(bay('side'+(k+1),x,cz,len,len*.45,.85,true));
   else supports.push(B(tag+'side'+(k+1),[x,y+h/2,cz],[len,h,wall],base,mat,'panel',yaw(Math.PI/2)));
  }
  // Each floor bears directly on the finished deck, offset above its soffit.
  furnish(B,s,level,w,d,y,[deck],{floors:n,lot});
  if(!lot&&n<=3){
   const partition=w/2-1;
   B(tag+'partition',[1+partition/2-.1,y+1.15,0],[partition-.2,2.3,.13],[deck],s.type==='hospital'?'plastic':'drywall','panel');
  }
  if(level===0&&n<4&&!lot)B(tag+'stoop',[0,.075,d/2+.29],[opening+.35,.15,.58],[foundation],'stone');
  if(!level&&n<4){
   const projecting=level===0&&['shop','mall','hospital','station','hotel','factory','tower'].includes(s.type);
   const width=projecting?w*.65:opening+.66,depth=projecting?.95:.46;
   B(tag+'canopy',[0,y+2.45,d/2+depth/2],[width,.14,depth],[lintel],accent,projecting?'vertical':'plain');
   if(!level&&n===1&&!lot){
    for(const k of [-1,1])A(tag+'bracket'+(k+1),[k*(width/2-.064),y+2.08,d/2],[k*(width/2-.064),y+2.38,d/2+depth*.8],.085,.085,[lintel],accent);
   }
   if(n<=2){
    B(tag+'fascia',[0,y+h-.055,d/2+.065],[w,.10,.13],[lintel],accent,'horizontal');
    if(!lot)for(const k of [-1,1]){
     B(tag+'entrytrim'+(k+1),[k*(opening/2+.12),y+1.17,d/2+.08],[.18,2.34,.16],[tag+'frontjamb'+(k+1)],accent,'vertical');
    }
   }
  }
  if(level<n-1){
   // Stack flights in the same direction. The full-length aisle alongside
   // them allows access to both landings without intersecting the flight above.
   const stairX=-w/2+stairEdge/2,flight=Math.min(d-2.7,4.2),count=n===4?12:13,run=flight/count;
   const tall=y+rise-slab/2;
   const next=B(tag+'deck',[stairEdge/2,tall,0],[w-stairEdge,slab,d],supports,'concrete','plain');
   const ends=[-1,1].map(k=>B(tag+(k<0?'start':'landing'),[stairX,tall,k*(d+flight)/4],[stairEdge,slab,(d-flight)/2],supports,'concrete'));
   let prior=level?[base[1]]:[foundation];
   for(let i=0;i<count;i++){
    const tread=B(tag+'step'+i,[stairX+.12,y+(i+.5)*rise/count,-flight/2+(i+.5)*run],[1.38,rise/count,run],prior,'steel');
    prior=[tread];
   }
   base=[next,...ends];deck=next;
  }else base=supports;
 }
 const y=.3+n*rise-slab;
 if(roof==='flat'||roof==='parapet'){
  const lid=B('roof',[0,y+.12,0],[w+.25,.24,d+.25],base,mat,'plain');
  if(roof==='parapet')for(const k of [-1,1])B('parapet'+(k+1),[0,y+.55,k*d/2],[w,.62,.22],[lid],mat,'panel');
 }
 if(roof==='gable'||roof==='hip'){
  const lift=Math.min(2,d*.26),ridge=A('ridge',[-w/2,y+lift,0],[w/2,y+lift,0],.2,.2,base,'wood');
  for(const k of [-1,1]){
   const length=Math.hypot(d/2+.2,lift);
   B('roof'+(k+1),[0,y+lift/2,k*(d/4+.1)],[w+.4,.17,length],[ridge,...base],s.style==='scifi'?'steel':'wood','horizontal',pitch(k*Math.atan2(lift,d/2+.2)));
   if(roof==='hip')A('hip'+(k+1),[k*w/2,y+lift,0],[k*w*.43,y,d/2],.17,.17,[ridge],'wood');
  }
 }
 if(rows.length>96)throw Error('Building exceeds live module budget; use fewer floors');
 return rows;
}
