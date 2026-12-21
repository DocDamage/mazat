import {Quaternion,Vector3} from 'three';
import {SIZES,selection} from './catalog.js';
const V=(a)=>new Vector3(...a);
export function planner(s){
 const scale=SIZES[s.size],rows=[];
 function box(id,c,d,supports=[],material=s.material,pattern='plain',rotation=[0,0,0,1],shape='box'){
  if(rows.some(r=>r.id===id)||d.some(x=>!(x>.015)))throw Error('Invalid module '+id);
  rows.push({id,center:c.map(x=>x*scale),size:d.map(x=>x*scale),supports:[...supports],material,pattern,rotation,shape,style:s.style});return id;
 }
 function bar(id,a,b,w,d,supports=[],material=s.material,shape='box'){
  const delta=V(b).sub(V(a)),length=delta.length(),q=new Quaternion().setFromUnitVectors(new Vector3(0,1,0),delta.normalize());
  return box(id,a.map((v,i)=>(v+b[i])/2),[w,length,d],supports,material,'plain',q.toArray(),shape);
 }
 function frame(prefix,w,h,d,y=0,z=0,mat=s.material){
  const t=.12,l=box(prefix+'L',[-w/2+t/2,y+h/2,z],[t,h,d],[],mat),r=box(prefix+'R',[w/2-t/2,y+h/2,z],[t,h,d],[],mat);
  const top=box(prefix+'T',[0,y+h-t/2,z],[w-2*t,t,d],[l,r],mat);
  return [l,r,top];
 }
 return {rows,box,bar,frame};
}
export function componentPlan(s){
 s=selection(s.type,s.style,s.size,s.material);const {rows,box:B,bar:A,frame:F}=planner(s),m=s.material;
 const slab=(id='slab',w=3,h=.22,d=3,y=h/2,sup=[])=>B(id,[0,y,0],[w,h,d],sup,m,'panel');
 const post=(id='post',x=0,z=0,h=3,w=.3,sup=[],mat=m,shape='box')=>B(id,[x,h/2,z],[w,h,w],sup,mat,'plain',[0,0,0,1],shape);
 const rail=(prefix,a,b,y=1,sup=[],mat=m)=>{const left=A(prefix+'postL',[a,0,0],[a,y,0],.07,.07,sup,mat),right=A(prefix+'postR',[b,0,0],[b,y,0],.07,.07,sup,mat);A(prefix+'top',[a,y,0],[b,y,0],.08,.08,[left,right],mat);for(let i=1;i<5;i++){const x=a+(b-a)*i/5;A(prefix+'p'+i,[x,.1,0],[x,y-.05,0],.045,.045,[left,right],mat)}return [left,right]};
 const steps=(prefix,n=9,x=0,y=0,z=0,mat=m,sup=[])=>{let prev=sup;for(let i=0;i<n;i++)prev=[B(prefix+i,[x,y+.105+i*.2,z+i*.28],[1.25,.21,.29],prev,mat)];return prev};
 const panel=(prefix,w,h,z=0,y=0,mat=m,opening='none')=>{const supports=F(prefix,w,h,.13,y,z,mat==='glass'?'steel':mat);if(opening!=='open')B(prefix+'panel',[0,y+(h-.12)/2,z],[w-.24,h-.12,.055],supports,opening==='glass'?'glass':mat,opening==='glass'?'glass':'vertical');return supports};
 const roof=(prefix='roof',w=4,d=3,h=1,y=0,hip=false)=>{const beam=A(prefix+'ridge',[-w*.35,y+h,0],[w*.35,y+h,0],.16,.16,[],m);for(const k of [-1,1]){const len=Math.hypot(d/2,h),q=new Quaternion().setFromAxisAngle(new Vector3(1,0,0),k*Math.atan2(h,d/2));B(prefix+(k<0?'L':'R'),[0,y+h/2,k*d/4],[w,.14,len],[beam],m,'horizontal',q.toArray())}if(hip)for(const k of [-1,1])A(prefix+'hip'+(k+1),[k*w*.35,y+h,0],[k*w/2,y,d/2],.16,.16,[beam],m)};
 switch(s.type){
 case 'slab':case 'flat_roof':slab();break;
 case 'footing':{const a=slab('base',1.8,.32,1.8);B('neck',[0,.57,0],[.7,.5,.7],[a]);break}
 case 'pier':case 'piling':case 'column':case 'pilaster':case 'timber_post':{const a=slab('plinth',.65,.16,.65);B('shaft',[0,1.5,0],[.34,2.68,.34],[a],m,s.type==='timber_post'?'vertical':'plain',[0,0,0,1],['pier','piling','column'].includes(s.type)?'round':'box');B('capital',[0,2.92,0],[.58,.16,.58],['shaft']);break}
 case 'steel_column':case 'ibeam':case 'hbeam':{const vertical=s.type==='steel_column',q=vertical?[0,0,0,1]:[0,0,Math.SQRT1_2,Math.SQRT1_2],h=3;const w=s.type==='hbeam'?.4:.31;const mid=B('web',[0,vertical?h/2:.26,0],[.10,h,.32],[],m,'plain',q);for(const k of [-1,1])B('flange'+(k+1),vertical?[k*.15,h/2,0]:[0,.26+k*.15,0],[.07,h,w],[mid],m,'plain',q);break}
 case 'timber_beam':case 'concrete_beam':A('beam',[-1.8,.25,0],[1.8,.25,0],.32,.4,[],m);break;
 case 'floor':case 'tile_floor':case 'ceiling':case 'suspended_ceiling':{for(let i=0;i<4;i++)B('panel'+i,[(i%2-.5)*1.5,.09,(Math.floor(i/2)-.5)*1.5],[1.5,.18,1.5],[],m,s.type==='floor'?'vertical':'panel');break}
 case 'grating':for(let i=0;i<7;i++)A('slat'+i,[-1.5,.08,(i-3)*.3],[1.5,.08,(i-3)*.3],.075,.1,[],m);for(const x of [-1.45,1.45])A('cross'+(x<0?'L':'R'),[x,.16,-1],[x,.16,1],.1,.12,[],m);break;
 case 'gable_roof':case 'hip_roof':roof('roof',4,3,1,0,s.type==='hip_roof');break;
 case 'curved_roof':case 'arch':case 'tunnel':case 'rosette':{const R=s.type==='rosette'?.35:1.6,n=s.type==='rosette'?8:9,angle=s.type==='rosette'?2*Math.PI:Math.PI,pts=Array.from({length:n+1},(_,i)=>[Math.cos(i*angle/n)*R,Math.sin(i*angle/n)*R+(s.type==='rosette'?R:.2),0]);let prev=[];for(let i=0;i<n;i++)prev=[A('voussoir'+i,pts[i],pts[i+1],.22,s.type==='tunnel'?3:.45,prev,m)];break}
 case 'truss':case 'steel_truss':{const base=A('bottom',[-2,.12,0],[2,.12,0],.18,.18);for(let i=0;i<4;i++){const x=-2+i;A('diagonal'+i,[x,.2,0],[x+.5,1.1,0],.12,.12,[base]);A('brace'+i,[x+.5,1.1,0],[x+1,.2,0],.12,.12,[base])}A('upper',[-1.5,1.1,0],[1.5,1.1,0],.18,.18,[base]);break}
 case 'stairs':case 'floating_stairs':steps('tread',10);break;
 case 'switchback_stairs':{const a=steps('lower',6);const landing=B('landing',[.65,1.21,1.82],[2.6,.22,.75],a);for(let i=0;i<6;i++)B('upper'+i,[1.3,1.42+i*.2,1.54-i*.28],[1.25,.21,.29],[i?'upper'+(i-1):landing]);break}
 case 'spiral_stairs':{const core=post('core',0,0,2.8,.18,[],m,'round');for(let i=0;i<12;i++){const a=i*Math.PI/6,q=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),-a);B('tread'+i,[Math.cos(a)*.55,.13+i*.22,Math.sin(a)*.55],[.98,.13,.35],[core],m,'plain',q.toArray())}break}
 case 'balcony':case 'walkway':case 'platform':case 'dock':{let sup=[];for(const x of [-1.2,1.2])for(const z of [-.8,.8])sup.push(post('leg'+sup.length,x,z,.8,.16));slab('deck',3,.18,2,.89,sup);for(const k of [-1,1])A('edge'+(k+1),[-1.5,1.85,k*.95],[1.5,1.85,k*.95],.08,.08,['deck']);for(const x of [-1.4,1.4])for(const z of [-.95,.95])A('railpost'+x.toString().replace('.','_').replace('-','m')+'z'+(z>0?'p':'m'),[x,.98,z],[x,1.85,z],.08,.08,['deck']);break}
 case 'bracket':case 'anchor':{const b=B('base',[0,.08,0],[.6,.16,.5]);A('vertical',[0,.16,0],[0,.7,0],.12,.45,[b]);A('angle',[0,.65,0],[.45,.16,0],.10,.12,[b,'vertical']);break}
 case 'bolt':case 'finial':{const a=B('stem',[0,.2,0],[.16,.4,.16],[],m,'plain',[0,0,0,1],'round');B('head',[0,.44,0],[.28,.12,.28],[a],m,'plain',[0,0,0,1],'round');break}
 case 'window':case 'curtain_wall':case 'storefront':panel('frame',s.type==='window'?1.6:3,s.type==='window'?1.4:2.8,0,0,'steel','glass');break;
 case 'door':case 'double_door':case 'garage_door':{const w=s.type==='garage_door'?3:s.type==='double_door'?1.8:1.05,h=2.4;const su=F('jamb',w,h,.16);for(let i=0;i<(s.type==='double_door'?2:1);i++){const n=s.type==='double_door'?2:1;B('leaf'+i,[(i-(n-1)/2)*(w-.26)/n,h/2,0],[(w-.26)/n-.02,h-.2,.07],su,m,'vertical');B('handle'+i,[(i?1:-1)*.15,1.02,.07],[.12,.05,.06],['leaf'+i],'steel')}break}
 case 'shutters':for(const k of [-1,1])B('leaf'+(k+1),[k*.57,.75,0],[.58,1.5,.12],[],m,'horizontal');break;
 case 'awning':case 'canopy':{const a=A('wall_bar',[-1.4,2.5,0],[1.4,2.5,0],.1,.1,[],'steel');for(const x of [-1.3,1.3])A('arm'+(x>0?'R':'L'),[x,2.5,0],[x,2.05,1.4],.09,.09,[a],'steel');B('cover',[0,2.28,.7],[3,.08,1.47],[a],m,'vertical',new Quaternion().setFromAxisAngle(new Vector3(1,0,0),.31).toArray());break}
 case 'gutter':{const bottom=B('bottom',[0,.04,0],[2.5,.08,.24]);for(const k of [-1,1])B('lip'+(k+1),[0,.14,k*.1],[2.5,.12,.04],[bottom]);break}
 case 'downpipe':A('pipe',[0,0,0],[0,2.8,0],.14,.14,[],m,'round');A('elbow',[0,2.77,0],[0,3.1,.4],.14,.14,['pipe'],m,'round');break;
 case 'chimney':{const a=slab('base',.85,.15,.85);for(const k of [-1,1]){B('wallx'+(k+1),[k*.32,.9,0],[.16,1.5,.8],[a],m,'brick');B('wallz'+(k+1),[0,.9,k*.32],[.48,1.5,.16],[a],m,'brick')}break}
 case 'railing':case 'fence':case 'handrail':rail('rail',-1.5,1.5,s.type==='fence'?1.7:1);break;
 case 'cornice':case 'baseboard':{const a=B('profile',[0,.08,0],[3,.16,.13]);B('cap',[0,.19,.05],[3,.06,.21],[a]);break}
 case 'fire_escape':{const a=slab('landing',2,.15,1.4,2.8);A('ladderL',[-.4,0,.6],[-.4,2.8,.6],.08,.08,[a]);A('ladderR',[.4,0,.6],[.4,2.8,.6],.08,.08,[a]);for(let i=0;i<9;i++)A('rung'+i,[-.4,.2+i*.28,.6],[.4,.2+i*.28,.6],.05,.05,['ladderL','ladderR']);break}
 case 'roof_hvac':case 'vent':{const a=slab('base',1.2,.13,.7);B('housing',[0,.46,0],[1.2,.7,.7],[a],m,'rib');for(let i=0;i<5;i++)B('louver'+i,[0,.23+i*.11,.37],[1,.045,.055],['housing'],m);break}
 case 'ornament':case 'pediment':{const a=A('base',[-1,.1,0],[1,.1,0],.18,.25);A('left',[-1,.18,0],[0,.9,0],.18,.25,[a]);A('right',[0,.9,0],[1,.18,0],.18,.25,[a]);break}
 case 'cabinet':case 'closet':case 'shelf':{const h=s.type==='closet'?2.1:1.2,w=1.4,d=.48;const a=slab('base',w,.1,d);for(const k of [-1,1])B('side'+(k+1),[k*(w/2-.04),h/2,0],[.08,h,d],[a]);B('back',[0,h/2,-d/2+.035],[w-.16,h,.07],[a]);for(let i=1;i<4;i++)B('shelf'+i,[0,h*i/3,0],[w-.16,.08,d-.07],['side0','side2']);if(s.type!=='shelf')for(const k of [-1,1])B('leaf'+(k+1),[k*.34,h/2,.27],[.66,h-.11,.06],['side0','side2'],m,'vertical');break}
 case 'countertop':{const a=slab('counter',2,.12,.7,.9);for(const x of [-.8,.8])B('leg'+(x>0?'R':'L'),[x,.42,0],[.13,.84,.5],[a]);break}
 case 'sink':case 'bath':case 'toilet':case 'planter':{const w=s.type==='bath'?1.6:s.type==='toilet'?.48:.8,d=s.type==='bath'?.78:.55,h=s.type==='planter'?.65:.37;const a=slab('bowlbase',w,.12,d,s.type==='sink'?.72:.1);const y=s.type==='sink'?.72+h/2:.1+h/2;for(const k of [-1,1]){B('sidex'+(k+1),[k*(w/2-.055),y,0],[.11,h,d],[a]);B('sidez'+(k+1),[0,y,k*(d/2-.055)],[w-.22,h,.11],[a])}if(s.type==='sink')A('tap',[0,y+h/2,-.22],[0,y+h/2+.22,-.22],.06,.06,[a],'steel','round');if(s.type==='toilet')B('cistern',[0,.57,-.28],[.45,.45,.22],[a]);break}
 case 'partition':case 'sound_partition':case 'retaining_wall':{const w=3,h=s.type==='retaining_wall'?1.6:2.7;for(let i=0;i<3;i++)B('panel'+i,[(i-1),h/2,0],[1,h,s.type==='retaining_wall'?.35:.15],[],m,s.type==='retaining_wall'?'stone':'panel');break}
 case 'elevator':case 'elevator_shaft':case 'parking_bay':case 'passage':{const w=s.type==='parking_bay'?3.3:2,d=s.type==='passage'?4:2.4,h=2.7;const a=slab('floor',w,.18,d);for(const k of [-1,1])B('side'+(k+1),[k*(w/2-.09),h/2,0],[.18,h,d],[a]);B('roof',[0,h+.09,0],[w,.18,d],['side0','side2']);if(s.type==='elevator')B('back',[0,h/2,-d/2+.09],[w-.36,h,.18],[a]);break}
 case 'escalator':{const a=B('motor_base',[0,-.32,1.26],[1.65,.25,3.2],[],m,'rib');for(let i=0;i<24;i++){const u=i/24,k=u*24;const y=k<10?k*.2:k<12?2-(k-10)*.3:k<22?1.4-(k-12)*.2:-.6+(k-22)*.3;const z=k<10?k*.28:k<12?2.8:k<22?2.8-(k-12)*.28:0;B('step'+i,[0,y+.105,z],[1.25,.21,.29],[a],m,'rib')}for(const k of [-1,1]){A('rail'+(k+1),[k*.78,.8,0],[k*.78,2.8,2.8],.1,.1,[a],m);A('skirt'+(k+1),[k*.73,-.2,0],[k*.73,1.8,2.8],.16,.65,[a],m)}break}
 case 'socket':{const a=B('face',[0,.08,0],[.16,.16,.035]);for(const k of [-1,1])B('contact'+(k+1),[k*.035,.08,.024],[.018,.044,.022],[a],'copper');break}
 case 'bridge':{const d=5;const a=slab('deck',2,.22,d,.9);for(const k of [-1,1]){A('rail'+(k+1),[k*.94,2.1,-2.5],[k*.94,2.1,2.5],.14,.14,[a]);for(let i=0;i<5;i++){A('brace'+(k+1)+'_'+i,[k*.94,.99,-2.5+i],[k*.94,2.1,-1.5+i],.12,.12,[a]);A('post'+(k+1)+'_'+i,[k*.94,.99,-2.5+i],[k*.94,2.1,-2.5+i],.1,.1,[a])}}break}
 case 'scaffold':case 'water_tower':case 'utility_pole':{const h=s.type==='water_tower'?3.5:3;let sup=[];if(s.type==='utility_pole'){sup=[post('pole',0,0,h,.23,[],m,'round')];A('crossarm',[-.85,h-.3,0],[.85,h-.3,0],.12,.14,sup)}else{for(const x of [-.8,.8])for(const z of [-.8,.8])sup.push(post('leg'+sup.length,x,z,h,.12));for(const z of [-.8,.8])A('brace'+(z>0?'F':'B'),[-.8,0,z],[.8,h,z],.08,.08,sup);if(s.type==='water_tower')B('tank',[0,h+.6,0],[2,1.2,2],sup,m,'plain',[0,0,0,1],'round');else slab('deck',2,.14,2,h,sup)}break}
 case 'barrier':{const a=slab('foot',2,.22,.65);B('body',[0,.52,0],[1.9,.7,.34],[a],m,'panel');break}
 case 'utility_network':{A('main',[-1.5,.22,0],[1.5,.22,0],.22,.22,[],m,'round');A('branch',[0,.22,0],[0,.22,1.4],.16,.16,['main'],m,'round');B('coupling',[0,.22,0],[.32,.32,.32],['main'],m,'plain');break}
 case 'baluster':case 'obelisk':{const a=slab('pedestal',.65,.15,.65);B('body',[0,.8,0],[.35,1.3,.35],[a],m,'plain',[0,0,0,1],s.type==='baluster'?'round':'box');B('cap',[0,1.52,0],[.48,.14,.48],['body']);break}
 case 'trellis':case 'screen':{const a=F('frame',2.4,2.3,.12);for(let i=0;i<6;i++){A('upright'+i,[-1+i*.4,.12,0],[-1+i*.4,2.18,0],.065,.065,a);if(i<5)A('cross'+i,[-1.08,.36+i*.4,0],[1.08,.36+i*.4,0],.065,.065,a)}break}
 case 'lantern':{const a=slab('base',.35,.08,.35);for(const x of [-.14,.14])for(const z of [-.14,.14])B('post'+rows.length,[x,.25,z],[.04,.42,.04],[a]);B('light',[0,.25,0],[.22,.34,.22],[a],'glass','glass');B('top',[0,.5,0],[.38,.08,.38],[a]);break}
 case 'sign':{const a=post('post',0,0,2,.14);B('board',[0,1.65,0],[1.8,.65,.09],[a],m,'panel');break}
 default:throw Error('Unhandled component '+s.type)
 }
 return rows;
}
