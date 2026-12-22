import {Vector3} from 'three';
import {solidOf,depth} from './detail-clash.js';
// Reviewer changes to single pieces or whole groups. They are kept beside the
// generated defaults, never merged into them, and run after the pieces have
// their sections, so removing one piece never renames another.
const LIMIT=128,MOVE=.5,HEX=/^#[0-9a-f]{6}$/i;
const shade=(hex,k)=>'#'+[1,3,5].map(i=>Math.round(parseInt(hex.slice(i,i+2),16)*k).toString(16).padStart(2,'0')).join('');
export function validateDetails(details){
 if(!details||typeof details!=='object'||Array.isArray(details)||Object.keys(details).some(k=>k!=='edits'))throw Error('Details hold only a list of edits');
 const {edits=[]}=details,seen=new Set();
 if(!Array.isArray(edits)||edits.length>LIMIT)throw Error('List up to '+LIMIT+' detail edits');
 for(const e of edits){
  const target=e?.piece??e?.group,name='Edit of '+target;
  if(typeof target!=='string'||(e.piece===undefined)===(e.group===undefined))throw Error('Each detail edit names one piece or one group');
  if(seen.has(target))throw Error(name+': listed twice');seen.add(target);
  const extra=Object.keys(e).filter(k=>!['piece','group','remove','color','move'].includes(k));
  if(extra.length)throw Error(name+': unknown field '+extra[0]);
  if(e.remove===undefined&&e.color===undefined&&e.move===undefined)throw Error(name+': needs remove, color or move');
  if(e.remove!==undefined&&(e.remove!==true||e.color!==undefined||e.move!==undefined))throw Error(name+': remove stands alone and is true');
  if(e.color!==undefined&&(typeof e.color!=='string'||!HEX.test(e.color)))throw Error(name+': colours look like #a1b2c3');
  if(e.move!==undefined&&(!Array.isArray(e.move)||e.move.length!==3||!e.move.every(n=>Number.isFinite(n)&&Math.abs(n)<=MOVE)))throw Error(name+': move is [x,y,z], up to '+MOVE+' m each way');
 }
 // A piece and its own group must not both be edited. Group names are prefixes.
 for(const e of edits)if(e.piece&&edits.some(g=>g.group&&e.piece.startsWith(g.group+'_')))throw Error('Edit of '+e.piece+': its group is edited too');
}
export function applyEdits({edits,sections,groups,shell,solid,suppressed}){
 if(!edits.length)return {shell,applied:[]};
 const where=new Map(sections.flatMap(s=>s.rows.map(r=>[r.id,s]))),byGroup=new Map(groups.map(g=>[g.group,g])),gone=new Set(),moved=new Set(),applied=[];
 let base=shell;
 const recolour=(r,c)=>{if(r.material==='glass')throw Error('Edit of '+r.id+': glass cannot be painted');return {...r,colors:{mat_ext:c,mat_int:shade(c,.92),mat_trim:shade(c,.78)}}};
 for(const e of edits){
  const target=e.piece??e.group,ids=e.group?byGroup.get(target)?.pieces:where.has(target)?[target]:null;
  if(!ids){
   // Structural pieces can be painted but not moved or taken away.
   const r=e.piece&&shell.find(q=>q.id===target);
   if(!r)throw Error('Edit of '+target+': this building has no such '+(e.group?'group':'piece')+' now');
   if(e.remove||e.move)throw Error('Edit of '+target+': structural pieces can only be painted');
   base=base.map(q=>q.id===target?recolour(q,e.color):q);applied.push({...e,pieces:[target]});continue;
  }
  for(const id of ids){
   const s=where.get(id),i=s.rows.findIndex(r=>r.id===id);
   if(e.remove){gone.add(id);continue}
   if(e.color&&!(e.group&&s.rows[i].material==='glass'))s.rows[i]=recolour(s.rows[i],e.color);
   if(e.move){s.rows[i]={...s.rows[i],center:s.rows[i].center.map((v,k)=>v+e.move[k])};moved.add(id)}
  }
  if(e.remove)suppressed.push({feature:groups.find(g=>g.pieces.includes(ids[0])).feature,[e.group?'group':'piece']:target,reason:'removed by review'});
  applied.push({...e,pieces:[...ids]});
 }
 for(const s of sections){
  for(const r of s.rows)if(!gone.has(r.id)&&r.supports.some(id=>gone.has(id))){
   const left=r.supports.filter(id=>!gone.has(id));
   if(!left.length)throw Error('Removing '+r.supports.join(', ')+' leaves '+r.id+' unsupported. Remove it as well');
   r.supports=left;
  }
  s.rows=s.rows.filter(r=>!gone.has(r.id));s.links=s.links.filter(l=>!gone.has(l.id));
 }
 for(const g of groups)g.pieces=g.pieces.filter(id=>!gone.has(id));
 if(moved.size){
  // Moved pieces must still touch what carries them and stay out of the rest.
  const all=sections.flatMap(s=>s.rows),shapes=new Map(all.map(r=>[r.id,solidOf(r)])),group=id=>groups.find(g=>g.pieces.includes(id))?.group;
  for(const id of moved){
   const r=all.find(q=>q.id===id),s=where.get(id),on=[...r.supports,...s.links.filter(l=>l.id===id).map(l=>l.source)],mine=shapes.get(id),was=solidOf({...r,center:vecBack(r,edits,group)});
   const near=solidOf({...r,size:r.size.map(v=>v+.05)}),get=q=>shapes.get(q)??solid.get(q);
   if(!on.some(q=>depth(near,get(q))>0))throw Error('Edit of '+id+': moved off what carries it');
   for(const [q,b] of [...shapes,...solid])if(q!==id&&group(q)!==group(id)&&depth(mine,b)>Math.max(.012,depth(was,b)+.012))throw Error('Edit of '+id+': moved into '+q);
  }
 }
 return {shell:base,applied};
}
// Where a piece stood before its edit, so joints it always had are allowed.
function vecBack(r,edits,group){
 const e=edits.find(q=>q.move&&(q.piece===r.id||q.group===group(r.id)));
 return new Vector3(...r.center).sub(new Vector3(...e.move)).toArray();
}
