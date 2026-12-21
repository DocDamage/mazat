import {readGlb} from '../static-container.js';
import {architectureGlb} from './architecture-mesh.js';
import {architecture} from './architecture-pieces.js';
import {sha256} from '../hash.js';

export function triangles(bytes){
  const {doc}=readGlb(bytes);
  return doc.nodes.reduce((total,n)=>total+(n.mesh===undefined?0:doc.meshes[n.mesh].primitives
    .reduce((sum,p)=>sum+doc.accessors[p.indices??p.attributes.POSITION].count/3,0)),0);
}
// Rebuild display meshes only. Do not change canonical recipes, state IDs or collision.
export async function optimizeBuilding(result,project,index,build,load,limit=150000){
  const {manifest,files}=result;
  const before=triangles(files.get('current.glb'));
  const replacements=new Map(),catalog=structuredClone(index);
  const profile={before,limit,states:{}};
  for(const [name,asset] of Object.entries(manifest.assets)){
    const def=architecture[name],original=asset.states.intact;
    if(!def?.boxes.some(b=>b.decor))continue;
    const parts=def.boxes.map((b,i)=>({...b,center:b.decor&&name==='tiled_floor'?[b.center[0],b.center[1]+.001,b.center[2]]:b.center,id:(b.decor?'detail_':'solid_')+String(i).padStart(2,'0'),
      role:b.decor?'detail':'static',faceOnly:b.decor?(name==='masonry_wall'?2:1):undefined}));
    const bytes=architectureGlb(name,'intact',parts);
    const hash=await sha256(bytes),file=hash+'.glb';
    replacements.set(file,bytes);
    Object.assign(catalog.kits.architectural_kit.pieces[name].states.intact,{file,sha256:hash,bytes:bytes.length});
  }
  const packed=await build(project,catalog,name=>replacements.get(name)??load(name));
  for(const [id,a] of Object.entries(packed.manifest.assets)){
    const counts={};
    for(const [state,s] of Object.entries(a.states)){
      counts[state]=triangles(packed.files.get(s.path));
      s.sourceSha256=manifest.assets[id].states[state].sourceSha256;
    }
    profile.states[id]=counts;
  }
  profile.after=triangles(packed.files.get('current.glb'));
  profile.worstCase=project.pieces.reduce((n,p)=>n+Math.max(...Object.values(profile.states[p.piece])),0);
  if(!Number.isSafeInteger(limit)||limit<1||profile.worstCase>limit)throw Error('Worst-case triangle budget exceeded '+profile.worstCase+' / '+limit);
  packed.files.set('manifest.json',JSON.stringify(packed.manifest,null,2));
  packed.files.set('triangles.json',JSON.stringify(profile,null,2));
  return packed;
}
