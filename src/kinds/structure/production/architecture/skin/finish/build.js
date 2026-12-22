import {sha256} from '../../../../hash.js';
import {checkStyle,details} from './details.js';
import {surfaceGLB} from './surface.js';
const encode=obj=>new TextEncoder().encode(JSON.stringify(obj,null,2));
export async function addFinish(kit,entries){
 const items=[],owners=[],groups=new Map();
 for(const row of kit.rows){
  const tag=/^p(\d+)_/.exec(row.id);
  if(!tag)continue;
  const e=entries[+tag[1]];
  if(!e?.options?.artPass)continue;
  checkStyle(e.options);
  if(e.type!=='outline_building')throw Error('Expected outline building');
  if(!groups.has(e))groups.set(e,[]);
  groups.get(e).push(row);
 }
 for(const [entry,rows] of groups){
  const door=rows.find(r=>r.motion?.kind==='hinge');
  if(!door)throw Error('One painted house per intact footprint, no split sections');
  for(const r of rows){
   const mesh=details(r,entry,rows);
   if(!mesh.indices.length)continue;
   items.push(mesh);
   owners.push({piece:r.id,node:'finish_'+r.id,triangles:mesh.indices.length/3,
    profile:entry.options.skin,uid:entry.uid??null});
  }
 }
 if(!items.length)return;
 const cost=owners.reduce((n,p)=>n+p.triangles,0);
 if(cost+kit.triangles[0]>20000)throw Error('Near budget exceeded including finish. Split the reviewed composition.');
 const bytes=surfaceGLB(items);
 if(bytes.length>4*1024*1024)throw Error('Finish exceeds 4 MiB per section');
 const info={kind:'mazat-finish',version:1,kitRevision:kit.manifest.kitRevision,
  digest:await sha256(bytes),file:'finish.glb',owners,triangles:cost,totalNear:cost+kit.triangles[0]};
 kit.finish={items,info};
 kit.files.set('finish.json',encode(info));
 kit.files.set('finish.glb',bytes);
}
