// One independently transacted floor per region. All transforms are authored
// in a single building coordinate frame so room admission never moves a mesh.
import {Quaternion,Vector3} from 'three';
import {BUILDINGS,SIZES,selection,WINDOW_SPAN} from './catalog.js';
import {furnish} from './furnishings.js';
import {planner} from './plan.js';

const rise=2.8,slab=.16,h=rise-slab,stairWidth=1.9;
const pitch=a=>new Quaternion().setFromAxisAngle(new Vector3(1,0,0),a).toArray();
const region=i=>i?'level_'+i:'main';
const finishes={medieval:'wood',japanese:'wood',cyberpunk:'steel',steampunk:'copper',modern:'aluminum',
 scifi:'aluminum',gothic:'stone',classical:'plaster',wasteland:'steel'};
export function tallSections(input,options={}){
 const s=selection(input.type,input.style,input.size,input.material),spec=BUILDINGS[s.type];
 if(!spec||s.type==='city_block')throw Error('Choose a single-lot high-rise building');
 const {width=spec[0],depth=spec[1],floors=10,roof=spec[3]}=options;
 if(![width,depth].every(n=>Number.isFinite(n)&&n>=6&&n<=18)||
  !Number.isInteger(floors)||floors<5||floors>20||!['none','flat','parapet','gable','hip'].includes(roof))
  throw Error('Tall building requires 5–20 floors and 6–18 m dimensions');
 return Array.from({length:floors},(_,i)=>storey(s,width,depth,floors,roof,i));
}

function storey(s,w,d,n,roof,i){
 const p=planner(s),{rows,box:B,bar:A}=p,links=[],y=.3+i*rise;
 const scale=SIZES[s.size],trim=finishes[s.style],mat=s.material;
 const flight=Math.min(d-2.7,4.2),count=13,run=flight/count;
 const edge=-w/2+stairWidth,stairX=-w/2+stairWidth/2;
 // The landing pads have their own load paths and leave the entire run
 // unobstructed. A missing bearing only drops the pieces depending on it.
 const deck=i?B('deck',[stairWidth/2,y-slab/2,0],[w-stairWidth,slab,d],[],'reinforced_concrete','plain'):
  B('foundation',[0,y/2,0],[w,y,d],[],'reinforced_concrete','plain');
 const pad=side=>i?(side<0?'stair_start':'stair_landing'):deck;
 const sides=[-1,1];
 if(i){
  for(const source of ['post_right_rear','post_right_front','east_header','rear_header','front_header'])
   links.push({id:deck,source,region:region(i-1)});
  for(const side of sides){
   const id=pad(side),name=side<0?'rear':'front';
   B(id,[stairX,y-slab/2,side*(d+flight)/4],[stairWidth,slab,(d-flight)/2],[],'concrete');
   for(const source of ['post_left_'+name,name+'_header'])links.push({id,source,region:region(i-1)});
  }
 }
 const bearings=[];
 for(const side of sides){
  const front=side>0,name=front?'front':'rear';
  const center=side*(d/2-.1),aperture=front?(i?Math.min(3,w*.39)*WINDOW_SPAN[s.type]:1.64):1.4;
  const lintelBase=front?2.18:2.22,span=w-.64;
  const jambs=[];
  for(const k of sides){
   const foot=k<0?pad(side):deck;
   const post=B('post_'+(k<0?'left_':'right_')+name,[k*(w/2-.16),y+h/2,side*(d/2-.16)],
    [.32,h,.32],[foot],'reinforced_concrete','vertical');
   bearings.push(post);
   jambs.push(B(name+(k<0?'_left':'_right'),[k*(span+aperture)/4,y+lintelBase/2,center],
    [(span-aperture)/2,lintelBase,.2],[foot,post],mat,'panel'));
  }
  const header=B(name+'_header',[0,y+(h+lintelBase)/2,center],[span,h-lintelBase,.2],jambs,'steel');
  bearings.push(header);
  if(front){
   if(i){
    const sill=B('front_sill',[0,y+.36,center],[aperture,.72,.2],[deck],mat,'panel');
    B('front_glass',[0,y+1.45,center],[aperture,1.46,.062],[sill,header],'glass','glass');
    B('spandrel',[0,y+.66,d/2+.115],[aperture+.14,.09,.23],[sill],trim,'horizontal');
   }else{
    B('approach',[0,.075,d/2+.28],[2.04,.15,.56],[deck],'stone');
    const pivot=[-.76,y,d/2-.18],q=[0,Math.SQRT1_2,0,Math.SQRT1_2];
    const enter=()=>{rows.at(-1).motion={kind:'hinge',group:'entry',pivot:pivot.map(v=>v*scale),axis:[0,1,0],amount:-Math.PI/2}};
    const home=['house','mansion','castle','outpost'].includes(s.type);
    const leaf=B('entry_leaf',[-.76,y+1.08,pivot[2]-.76],[1.52,2.12,.064],[jambs[0]],home?'wood':'glass',home?'vertical':'glass',q);
    enter();
    B('entry_pull',[-.69,y+1,pivot[2]-1.32],[.13,.34,.076],[leaf],'steel','plain',q);enter();
   }
   const projection=i?.34:1.08;
   B('canopy',[0,y+2.42,d/2+projection/2],[w*.58,.12,projection],[header],trim,'horizontal');
  }else{
   // Guard panels are removable parts of the floor, allowing the lift
   // controller to reserve its own module budget for twenty sets of gates.
   for(const k of sides){
    const support=jambs[k<0?0:1];
    const pane=B('lift_guard'+(k+1),[k*.995,y+.47,-d/2-.58],[.08,.94,1.16],[support],'glass','glass');
    B('lift_cap'+(k+1),[k*.995,y+.98,-d/2-.58],[.11,.08,1.16],[pane],'steel');
   }
  }
 }
 const sideLen=d-.64,glassWidth=sideLen*.49*WINDOW_SPAN[s.type],eastX=w/2-.1;
 const west=B('west_wall',[-eastX,y+h/2,0],[.2,h,sideLen],[pad(-1),pad(1)].filter((e,j,a)=>a.indexOf(e)===j),mat,'vertical');
 const east=sides.map(k=>B('east_jamb'+(k+1),[eastX,y+1.08,k*(sideLen+glassWidth)/4],[.2,2.16,(sideLen-glassWidth)/2],[deck],mat,'panel'));
 const head=B('east_header',[eastX,y+(h+2.16)/2,0],[.2,h-2.16,sideLen],east,mat);
 const sill=B('east_sill',[eastX,y+.43,0],[.2,.86,glassWidth],[deck],mat);
 B('east_glass',[eastX,y+1.51,0],[.062,1.30,glassWidth],[head,sill],'glass','glass');
 bearings.push(west,head);

 // Upper-floor pocket door slides on the north face of the dividing wall.
 // The start pose leaves a clear 1.34 m route between the common landings.
 const left=B('partition_west',[(edge-.67)/2,y+1.10,0],[-.67-edge,2.2,.13],[deck],'drywall','panel');
 const right=B('partition_east',[(w/2-.2+.67)/2,y+1.10,0],[w/2-.2-.67,2.2,.13],[deck],'drywall','panel');
 const track=B('track',[(w/2-.2+edge)/2,y+2.29,0],[w-stairWidth-.2,.18,.13],[left,right],trim);
 B('interior_leaf',[1.35,y+1.097,-.105],[1.32,2.15,.066],[track],s.type==='hospital'?'glass':'wood','vertical');
 rows.at(-1).motion={kind:'slide',group:'suite',pivot:[0,(y+1.1)*scale,-.105*scale],axis:[-1,0,0],amount:1.35*scale};
 const fascia=B('display',[1.68,y+1.46,.10],[1.45,.88,.07],[right],trim);
 B('display_face',[1.68,y+1.46,.155],[1.31,.74,.04],[fascia],s.type==='school'?'plaster':'glass','panel');
 const shelf=B('console',[1.68,y+.86,.20],[1.52,.071,.27],[right],'wood');
 B('directory',[1.68,y+.9475,.21],[.51,.104,.19],[shelf],trim,'rib');
 furnish(B,s,i,w,d,y,[deck],{floors:n,lot:false,full:true});

 if(i<n-1){
  let prior=pad(-1);
  for(let j=0;j<count;j++)prior=B('step'+j,[stairX+.12,y+(j+.5)*rise/count,-flight/2+(j+.5)*run],
   [1.38,rise/count,run],[prior],'steel','plain');
  const pts=[0,count-1].map(j=>[edge-.21,y+(j+1)*rise/count,-flight/2+(j+.5)*run]);
  const posts=pts.map((v,j)=>A('handrail_post'+j,v,[v[0],v[1]+.86,v[2]],.055,.055,['step'+(j?count-1:0)],'steel'));
  A('handrail',[pts[0][0],pts[0][1]+.86,pts[0][2]],[pts[1][0],pts[1][1]+.86,pts[1][2]],.055,.066,posts,'steel');
 }else if(roof!=='none')cap(p,roof,w,d,y+h,bearings,trim);

 // Two wall-mounted luminaires leave the deck and stair openings clear.
 for(const k of sides){
  const x=(edge-.67)/2,z=.10*k;
  const plate=B('light'+(k+1),[x,y+1.82,z],[.33,.41,.07],[left],trim);
  B('shade'+(k+1),[x,y+1.82,k*.16],[.24,.31,.05],[plate],'glass','glass');
 }
 if(rows.length>96)throw Error('Floor '+(i+1)+' exceeds the 96-piece regional budget');
 return {id:region(i),rows,links};
}
function cap(p,roof,w,d,y,bearings,trim){
 const {box:B}=p;
 if(roof==='flat'||roof==='parapet'){
  const plate=B('roof',[0,y+.10,0],[w+.2,.20,d+.2],bearings,'reinforced_concrete','plain');
  if(roof==='parapet')for(const k of [-1,1]){
   B('parapet'+(k+1),[0,y+.49,k*d/2],[w+.2,.58,.16],[plate],trim,'panel');
   B('return'+(k+1),[k*w/2,y+.49,0],[.16,.58,d-.16],[plate],trim,'panel');
  }
 }else{
  // Seat each pitched panel on the wall and butt the inner edge against
  // a supported ridge beam instead of superimposing two pitched boxes.
  const slope=Math.min(2,d*.26)/(d/2),a=Math.atan(slope),z0=.13+.08*Math.sin(a),z1=d/2+.14;
  const axisHeight=z=>y+.08/Math.cos(a)+(d/2-z)*slope;
  const summit=axisHeight(z0),legs=[];
  for(const k of [-1,1]){
   const height=summit-y-.12;
   legs.push(B('kingpost'+(k+1),[k*(w/2-.1),y+height/2,0],[.18,height,.24],
    [k<0?'west_wall':'east_header'],'wood'));
  }
  const ridge=B('ridge',[0,summit,0],[w+.2,.24,.26],legs,'wood');
  for(const k of [-1,1]){
   const center=(z0+z1)/2;
   B('roof'+(k+1),[0,axisHeight(center),k*center],[w+.20,.16,(z1-z0)/Math.cos(a)],[ridge,...bearings],trim,
    'horizontal',pitch(k*a));
   if(roof==='hip')for(const j of [-1,1]){
    const x0=j*w*.36,x1=j*(w/2-.34),z0=.29,z1=d/2-.35;
    const dz=k*(z1-z0)/Math.cos(a),dx=x1-x0,mid=(z0+z1)/2;
    const q=new Quaternion(...pitch(k*a)).multiply(new Quaternion().setFromAxisAngle(new Vector3(0,1,0),Math.atan2(dx,dz)));
    B('hip'+(k+1)+'_'+(j+1),[(x0+x1)/2,axisHeight(mid)-.15/Math.cos(a),k*mid],[.14,.14,Math.hypot(dx,dz)],
     ['roof'+(k+1)],'wood','plain',q.toArray());
   }
  }
 }
}
