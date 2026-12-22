import {SURFACES,isSurface} from './library.js';
import {Quaternion,Vector3} from 'three';
// Which painted surface each part of a regional building wears.
const COVER={shake:'shake',slate:'slate',thatch:'thatch',clay:'pantile',seam:'metal',earth:'adobe'};
const FLAT_TILE=['fachwerk','tudor','medieval_european','normandy','bavarian'],OILED=['craftsman','adirondack','canadian_mountain','alpine','minka','machiya','pnw_coastal','swiss'],RAW_TIMBER=['fachwerk','normandy','tudor','medieval_european','bavarian','adobe','kasbah','himalayan','english_cottage','hanok','minka','machiya','balinese','adirondack','canadian_mountain','alpine','craftsman','kura','andalusian'];
export function regionalFinish(id,form,material){
 return {wall:material==='brick'?'brick':material==='stone'?'block':material==='plaster'?['adobe','kasbah','moroccan','greek_mediterranean','kura'].includes(id)?'adobe':'plaster':form.walls==='logs'?'timber':OILED.includes(id)?'siding':'clapboard',
  roof:FLAT_TILE.includes(id)&&form.cover!=='slate'?'tile':['colonial','new_england_coastal','dutch'].includes(id)&&form.cover!=='clay'?'slate':COVER[form.cover],
  trim:RAW_TIMBER.includes(id)?'timber':'paint',sash:'paint',shutter:'paint',foundation:'fieldstone',brick:material==='stone'?'block':'brick',iron:'iron',door:'paint',floor:'floor',...form.finish};
}
const WALL=/^f\d+_w\d+_(?!.*(glass|door|shutter))|^r\d+_(gable|cross\d+_wall|parapet|coping)/,ROOF=/^r\d+_(front|rear|[FRAB]\d|edge|tip|cross\d+_(left|right)|lip)|^porchroof$/;
export function finishShell(rows,f){
 for(const r of rows){
  if(r.finish||r.material==='glass')continue;
  r.finish=/^fnd|ramp|step/.test(r.id)?f.foundation:r.id==='chimney'?f.brick:ROOF.test(r.id)?f.roof:WALL.test(r.id)?(/gable/.test(r.id)?f.gable:null)??f.wall:/^(deck|landing|flight|porch$)/.test(r.id)?f.floor:/door/.test(r.id)?f.door:/^r\d+_lid$/.test(r.id)?'adobe':r.material==='plaster'?'plaster':r.material==='stone'?'stone':r.material==='brick'?'brick':r.material==='steel'?'iron':f.trim;
 }
 // Plain tiles lie flat; their courses come from the picture.
 for(const r of rows)if(r.finish==='tile'&&r.form?.kind==='ribs')r.form={kind:'courses',n:1,lap:.01,taper:r.form.taper,apex:r.form.apex};
 return rows;
}
export function checkFinish(finish){
 const list=typeof finish==='string'?[finish]:Object.entries(finish??{}).map(([k,v])=>['mat_ext','mat_int','mat_trim'].includes(k)?v:'?');
 if(!list.length||!list.every(isSurface))throw Error('Invalid module finish');
}
// Texture coordinates in metres, measured from the world origin along the
// module's own axes, so a surface runs on across the pieces of one wall.
export function origin(row){
 const q=new Quaternion(...row.rotation),c=new Vector3(...row.center);
 return [[1,0,0],[0,1,0],[0,0,1]].map(a=>Math.round(c.dot(new Vector3(...a).applyQuaternion(q))*1000)/1000);
}
const GRAIN=new Set(['timber','paint','floor','iron']);
export function layUV(pos,nor,index,surface,row){
 const s=SURFACES[surface],o=origin(row),long=row.size.indexOf(Math.max(...row.size)),out=new Map();
 for(const k of index){
  if(out.has(k))continue;
  const p=[0,1,2].map(i=>pos[k*3+i]+o[i]),n=[0,1,2].map(i=>Math.abs(nor[k*3+i])),a=n[2]>=n[0]-1e-6&&n[2]>=n[1]-1e-6?2:n[0]>=n[1]?0:1;
  let u=a===0?2:0,v=a===1?2:1;
  // Wood grain follows the longest side of the piece.
  if(GRAIN.has(surface)&&u===long)[u,v]=[v,u];
  out.set(k,[p[u]/s.size[0],-p[v]/s.size[1]]);
 }
 return out;
}
