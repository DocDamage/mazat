import {validateProject,transformFor,STATES} from "./schema.js";
import {sha256} from "./hash.js";
import {StaticBuilder,readStatic} from "./glb.js";
export function stateInfo(instance,piece){
  return {kind:"structure",pieceId:instance.id,piece:instance.piece,state:instance.state,cell:instance.cell,facing:instance.facing,maxHealth:instance.health??piece.health};
}
export async function verifiedState(state,loadBytes){
  const bytes=await loadBytes(state.file);
  if(!(bytes instanceof Uint8Array)||bytes.length!==state.bytes||await sha256(bytes)!==state.sha256)throw Error("Structure state hash/size mismatch: "+state.file);
  readStatic(bytes);return bytes;
}
export async function buildStructure(project,index,loadBytes){
  const p=validateProject(project,index),kit=index.kits[p.kit];
  const builder=new StaticBuilder(p.palette,{kind:"structure",schemaVersion:1,kit:p.kit,name:p.name});
  const cache=new Map();
  for(const r of p.pieces){
    const def=kit.pieces[r.piece],s=def.states[r.state];
    if(!cache.has(s.sha256))cache.set(s.sha256,await verifiedState(s,loadBytes));
    builder.add(s.sha256,cache.get(s.sha256),transformFor(r,kit,def),stateInfo(r,def));
  }
  return builder.finish();
}
// "All" is a native engine sidecar + separate state GLBs, never hidden glTF meshes.
export async function buildStructureKit(project,index,loadBytes){
  const p=validateProject(project,index),kit=index.kits[p.kit],files=new Map(),stateCache=new Map();
  const manifest={version:1,kind:"structure",name:p.name,kit:p.kit,kitRevision:p.kitRevision,palette:p.palette,damagedAt:p.destruction.damagedAt,pieces:[],assets:{}};
  for(const r of p.pieces){
    const def=kit.pieces[r.piece],transform=transformFor(r,kit,def);
    if(!manifest.assets[r.piece]){
      const states={};
      for(const name of STATES){
        const s=def.states[name];
        if(!stateCache.has(s.sha256)){
          const original=await verifiedState(s,loadBytes);
          const recolored=new StaticBuilder(p.palette,{kind:"structure",schemaVersion:1,kit:p.kit,state:name});
          recolored.add(s.sha256,original,{translation:[0,0,0],rotation:[0,0,0,1]},{kind:"structure",pieceId:r.piece,state:name,piece:r.piece});
          const result=recolored.finish(),digest=await sha256(result),file="states/"+digest+".glb";
          files.set(file,result);stateCache.set(s.sha256,{path:file,sha256:digest,bytes:result.length});
        }
        states[name]={...stateCache.get(s.sha256),sourceSha256:s.sha256,colliders:s.colliders,chunks:s.chunks};
      }
      manifest.assets[r.piece]={license:def.license,states};
    }
    manifest.pieces.push({...stateInfo(r,def),...transform});
  }
  const bytes=await buildStructure(p,index,loadBytes);files.set("current.glb",bytes);
  manifest.current={path:"current.glb",sha256:await sha256(bytes),bytes:bytes.length};
  files.set("manifest.json",new TextEncoder().encode(JSON.stringify(manifest,null,2)));
  return {manifest,files};
}
