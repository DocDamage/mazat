import {BoxGeometry,Mesh,MeshStandardMaterial,Group} from 'three';
import {material} from './materials.js';
// Independent closed solids enable runtime cuts; no geometry inside door openings.
export function interiorPlan({width=6,depth=6,height=3}={}){
 if(![width,depth,height].every(Number.isFinite)||width<4||depth<4||height<2.7||width>20||depth>20||height>5)throw Error('Invalid room dimensions');
 const rows=[],add=(id,center,size,gameMaterial,supports=['floor'])=>rows.push({id,center,size,gameMaterial,supports});
 add('floor',[0,-.12,0],[width,.24,depth],'reinforced_concrete',[]);
 add('left',[-width/2,height/2,0],[.18,height,depth],'brick');
 add('right',[width/2,height/2,0],[.18,height,depth],'brick');
 add('back_sill',[0,.45,-depth/2],[width,.9,.18],'brick');
 add('back_top',[0,height-.35,-depth/2],[width,.7,.18],'brick');
 const side=(width-1.4)/2;
 for(const s of [-1,1]){const tag=s<0?'l':'r';add('front_'+tag,[s*(.7+side/2),height/2,depth/2],[side,height,.18],'brick');add('back_'+tag,[s*(.8+(width-1.6)/4),(.9+height-.7)/2,-depth/2],[(width-1.6)/2,height-1.6,.18],'brick',['back_sill'])}
 add('lintel',[0,(height+2.2)/2,depth/2],[1.4,height-2.2,.18],'brick',['front_l','front_r']);
 add('door',[0,1.05,depth/2],[1.28,2.1,.08],'wood');
 add('window',[0,(.9+height-.7)/2,-depth/2],[1.6,height-1.6,.035],'glass',['back_sill']);
 add('ceiling',[0,height+.12,0],[width,.24,depth],'plaster',['left','right','front_l','front_r']);
 add('table',[0,.8,0],[1.4,.12,.8],'wood',['leg_lb','leg_lf','leg_rb','leg_rf']);
 for(const x of [-.57,.57])for(const z of [-.28,.28])add('leg_'+(x<0?'l':'r')+(z<0?'b':'f'),[x,.36,z],[.1,.72,.1],'wood');
 add('cabinet',[-width/2+.5,1,-depth/2+1],[.7,2,.65],'wood');
 return rows;
}
export function buildInterior(options){
 const rows=interiorPlan(options),group=new Group(),materials=new Map();
 for(const row of rows){const p=material(row.gameMaterial);if(!materials.has(row.gameMaterial))materials.set(row.gameMaterial,new MeshStandardMaterial({color:p.color,roughness:p.roughness}));const mesh=new Mesh(new BoxGeometry(...row.size),materials.get(row.gameMaterial));mesh.name=row.id;mesh.position.set(...row.center);mesh.userData={...row};group.add(mesh)}
 return {group,rows,triangleCount:rows.length*12,dispose(){for(const mesh of group.children)mesh.geometry.dispose();for(const mat of materials.values())mat.dispose();group.clear()}}
}
