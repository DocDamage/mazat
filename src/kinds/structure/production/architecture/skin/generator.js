import {selection} from '../catalog.js';
import {validatePlan} from '../floor-editing.js';
import {buildRegionalKit,mergedGLB} from '../regions.js';
import {loadAuthoredRoom} from '../../authored-room.js';
import {profile} from './profiles.js';
import {binding,ordered,isId} from './contract.js';
import {fit} from './analyze.js';
import {draftOpenings,openingOverlay} from './openings.js';
import {outlineSections,draftRooms} from '../interior-rooms.js';
import {roomPlan} from './rooms.js';

export function proposal(scan,uid,region){
 if(!isId(uid))throw Error('Use a permanent lowercase building UID');
 profile(region);
 const {outline,origin,front,floors}=scan.suggestion;
 return {version:1,uid,sourceHash:scan.source.sha256,region,outline,origin,front,floors,
  owner:'',license:'',approved:false,acceptGridChange:false,replaceOpenings:false};
}
// Start preservation from the traced openings. The reviewer corrects these rows,
// then signs the overlay that compares them with the source.
export function preserving(scan,review){
 return {...review,approved:false,replaceOpenings:false,preserveOpenings:false,openings:draftOpenings(scan,review).openings,openingOverlay:''};
}
function seed(uid){
 let value=2166136261;
 for(const c of uid)value=Math.imul(value^c.charCodeAt(0),16777619);
 return value&0x7fffffff;
}
export function placement(scan,review){
 const {uid,sourceHash,outline,origin,floors,front,owner,license,region}=review;
 if(review.version!==1||!isId(uid)||sourceHash!==scan.source.sha256)throw Error('Stale review or invalid ID');
 const keep=review.openings!==undefined;
 if(review.approved!==true||(keep?review.preserveOpenings!==true||review.replaceOpenings===true:review.replaceOpenings!==true||review.preserveOpenings===true))
  throw Error('Review footprint and authorize '+(keep?'preserved':'replanned')+' openings');
 if(![owner,license].every(s=>typeof s==='string'&&s.trim()&&s.length<=256))throw Error('Author and rights required');
 if(!Array.isArray(origin)||origin.length!==3||!origin.every(Number.isFinite))throw Error('Expected source origin [x,y,z]');
 if(!Number.isInteger(front)||!Number.isInteger(floors))throw Error('Select front edge and floors');
 const measured=fit(outline);
 if((measured.areaError>.01||measured.outside>.05)&&review.acceptGridChange!==true)throw Error('Review grid change '+JSON.stringify(measured));
 if(scan.buildings?.length>1&&review.isolated!==true)throw Error('Source contains '+scan.buildings.length+' separate buildings. Export one per source, or set isolated to true to rebuild only the traced outline');
 const p=profile(region);
 const options={outline,floors,front,seed:seed(uid),skin:region,roof:p.roof,porch:p.porch,chimney:p.chimney,widowsWalk:p.widowsWalk,...(keep?{openings:structuredClone(review.openings)}:{}),...(review.partitions!==undefined?{partitions:structuredClone(review.partitions)}:{}),...(review.rooms!==undefined?{rooms:structuredClone(review.rooms)}:{}),...(review.details!==undefined?{details:structuredClone(review.details)}:{})};
 if(review.artPass!==undefined)options.artPass=review.artPass;
 return {...selection('outline_building',p.style,'standard',p.material),uid,position:[0,0,0],rotation:0,options,
  provenance:{owner,license,sourceHash,origin,shift:measured.shift}};
}
// Suggest room uses for the reviewed shell and its interior walls.
export function furnishing(scan,review){
 const {rooms:_,...rest}=review,entry=placement(scan,{...rest,approved:true,...(rest.openings===undefined?{replaceOpenings:true,preserveOpenings:false}:{replaceOpenings:false,preserveOpenings:true}),owner:rest.owner||'draft',license:rest.license||'draft'});
 return {...structuredClone(review),approved:false,rooms:draftRooms(entry,entry.options)};
}
// Add regional ornament to a review. The reviewer may then edit single pieces.
export function detailing(scan,review){
 const next={...structuredClone(review),approved:false,details:structuredClone(review.details??{edits:[]})};
 const keep=next.openings!==undefined,entry=placement(scan,{...next,approved:true,replaceOpenings:!keep,preserveOpenings:keep,owner:next.owner||'draft',license:next.license||'draft'});
 return {review:next,...outlineSections(entry,entry.options).details};
}
export async function compile(entries){
 const list=ordered(entries);
 if(!list.length)throw Error('Empty composition');
 validatePlan(list);
 const kit=await buildRegionalKit(list[0],{composition:list,legacy:true});
 for(const {kit:k} of kit.sections){
  const {room}=await loadAuthoredRoom(k.manifest,k.profile,k.files.get('current.glb'));
  room.dispose();
  for(const a of Object.values(k.manifest.assets))for(const state of ['intact','damaged','fractured']){
   if(!k.files.has(a.states[state]?.path))throw Error('Missing Godot state '+state);
  }
 }
 const map=await binding(kit,list);
 const put=(name,obj)=>kit.files.set(name,new TextEncoder().encode(JSON.stringify(obj,null,2)));
 put('skin-binding.json',map);
 put('skin-prefab.json',{version:1,kind:'mazat-architecture-prefab',entries:list});
 kit.files.set('preview.glb',mergedGLB(kit));
 return {kit,map};
}
export async function generate(scan,review){
 const entry=placement(scan,review);
 let overlay=null;
 if(review.openings!==undefined){
  outlineSections(entry,entry.options); // Report a bad row before a stale signature.
  overlay=await openingOverlay(scan,review);
  if(review.openingOverlay!==overlay.revision)throw Error('Compare the opening overlay with the source and approve revision '+overlay.revision);
 }
 const result=await compile([entry]),inside=outlineSections(entry,entry.options),{suppressed}=inside;
 const {kit,map}=result;
 if(!map.actions.length)throw Error('Missing working entrance');
 const p=profile(review.region),rows=kit.allRows;
 if(p.chimney&&!rows.some(r=>/(^|_)chimney$|^stone_chimney_/.test(r.id))||
    p.porch==='front'&&!rows.some(r=>r.id.endsWith('_porch'))||
    p.widowsWalk&&!rows.some(r=>/(^|_)walk$/.test(r.id)))throw Error('Detail budget dropped a required feature');
 const plan=roomPlan(rows,entry.options);
 if(plan.problems.length)throw Error('Unusable interior. '+plan.problems.join('. '));
 const named=new Map(map.pieces.map(q=>[q.runtime,q.logical]));
 for(const q of plan.portals)q.pieces=q.pieces.map(id=>named.get(id));
 for(const q of plan.stairs)q.piece=named.get(q.piece);
 if(inside.rooms){
  for(const r of plan.rooms)Object.assign(r,(({id,use})=>({name:id,use}))(inside.rooms.find(q=>q.floor===r.floor&&q.inside(r.center))));
  const {zones,fixtures,connections}=inside,own=id=>named.get(id);
  kit.files.set('skin-services.json',new TextEncoder().encode(JSON.stringify({version:1,kind:'mazat-services',revision:map.revision,
   zones:zones.map(z=>({...z,id:'p0_'+z.id,grid:'p0_'+z.grid})),fixtures:fixtures.map(f=>({...f,pieces:f.pieces.map(own),seats:f.seats.map(q=>({...q,piece:own(q.piece)}))})),
   connections:connections.map(c=>({...c,pieces:c.pieces.map(own)}))},null,2)));
 }
 kit.files.set('skin-rooms.json',new TextEncoder().encode(JSON.stringify({...plan,revision:map.revision},null,2)));
 const [x,y,z]=review.origin,[dx,dz]=entry.provenance.shift;
 const audit={version:1,review,source:scan.source,analysis:{parts:scan.parts,notes:scan.notes,planes:scan.planes},
  grid:fit(review.outline),sceneTranslation:[x+dx,y,z+dz],revision:map.revision,
  modules:kit.allRows.length,triangles:kit.triangles,seed:entry.options.seed,rooms:plan.rooms.map(({id,floor,walkable,name,use})=>({id,floor,walkable,...(use?{name,use}:{})})),suppressed,...(inside.details?{details:inside.details}:{}),...(overlay?{openings:overlay}:{}),
  ...(kit.finish?{nearWithFinish:kit.finish.info.totalNear}:{})};
 kit.files.set('skin.json',new TextEncoder().encode(JSON.stringify(audit,null,2)));
 return {...result,entry,audit};
}
