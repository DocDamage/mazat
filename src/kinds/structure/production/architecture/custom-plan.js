import {planner} from './plan.js';
import {outlinePlan} from './outline-building.js';
export const STOREY=2.8;
export const CUSTOM={wall_segment:'concrete',floor_panel:'reinforced_concrete',roof_panel:'wood',outline_building:'wood'};
export function customPlan(s,options={}){
 if(s.type==='outline_building')return outlinePlan(s,options);
 const {rows,box:B}=planner({...s,size:'standard'}),w=options.length??3,h=options.height??2.6,d=options.thickness??.2,opening=options.opening??'none';
 if(![w,h,d].every(Number.isFinite)||w<.5||w>18||h<.15||h>5||d<.05||d>18||!['none','door','window'].includes(opening))throw Error('Invalid custom dimensions');
 if(s.type!=='wall_segment'){B('panel',[0,h/2,0],[w,h,d],[],s.material,'panel');return rows}
 if(d>.8||h<2||opening!=='none'&&w<2)throw Error('Wall or opening dimension out of range');
 if(opening==='none'){B('wall',[0,h/2,0],[w,h,d],[],s.material,'panel');return rows}
 const ow=Math.min(w*.45,opening==='door'?1.2:1.8),sill=opening==='window'?.85:0,top=Math.min(h-.25,2.15),side=(w-ow)/2;
 for(const k of [-1,1])B('jamb'+(k+1),[k*(ow/2+side/2),top/2,0],[side,top,d],[],s.material,'panel');
 B('lintel',[0,(h+top)/2,0],[w,h-top,d],['jamb0','jamb2'],s.material,'panel');
 if(sill){B('sill',[0,sill/2,0],[ow,sill,d],[],s.material,'panel');B('glass',[0,(sill+top)/2,0],[ow,top-sill,.04],['sill','lintel'],'glass','glass')}
 return rows;
}
export function wallPlacement(a,b,y,style='modern',material='concrete',opening='none',rise=STOREY){
 const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
 if(length<.5||length>18)throw Error('Draw a wall between .5 and 18 metres');
 return {type:'wall_segment',category:'custom',style,size:'standard',material,position:[(a[0]+b[0])/2,y,(a[1]+b[1])/2],rotation:(360-Math.atan2(dz,dx)*180/Math.PI)%360,options:{length,height:Math.round((rise-.2)*100)/100,thickness:.2,opening}};
}
export function roomPlacements(a,b,y,style,material,roof=true,rise=STOREY){
 if(rise!==STOREY&&rise!==3)throw Error("Invalid storey height");
 const x0=Math.min(a[0],b[0]),x1=Math.max(a[0],b[0]),z0=Math.min(a[1],b[1]),z1=Math.max(a[1],b[1]),w=x1-x0,d=z1-z0;
 if(w<3||d<3||w>18||d>18)throw Error('Room must be 3–18 metres on each axis');
 const panel=(type,height,at,mat)=>({type,category:'custom',style,size:'standard',material:mat,position:[(x0+x1)/2,at,(z0+z1)/2],rotation:0,options:{length:w,height,thickness:d,rise}});
 const out=[panel('floor_panel',.2,y,'reinforced_concrete')];
 const points=[[x0,z0],[x1,z0],[x1,z1],[x0,z1]];
 for(let i=0;i<4;i++)out.push(wallPlacement(points[i],points[(i+1)%4],y+.2,style,material,i===2?'door':i===0?'window':'none',rise));
 if(roof)out.push(panel('roof_panel',.2,y+rise,'wood'));
 return out;
}
