// Shared preview lifecycle. Static GLB resources are parsed once per state,
// cloned per instance, and owned by this attachment (not avatar/creature).
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {withStructures} from './physics-world.js';
import {sha256} from './hash.js';
import {validateIndex,validateProject} from './schema.js';
const vec3=x=>Array.isArray(x)&&x.length===3&&x.every(Number.isFinite);
const dispose=roots=>{
 const geos=new Set(),mats=new Set(),textures=new Set();
 for(const root of roots)root.traverse(o=>{if(o.geometry)geos.add(o.geometry);for(const m of o.material?[o.material].flat():[]){mats.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v)}});
 for(const a of geos)a.dispose();for(const a of mats)a.dispose();for(const a of textures)a.dispose();
};
export class MixedStructureScene{
 constructor(scene,{changed=()=>{},canPlace=()=>true}={}){
  this.scene=scene;this.changed=changed;this.canPlace=canPlace;this.ticket=0;this.current=null;
 }
 get root(){return this.current?.root??null}
 get manifest(){return this.current?.manifest??null}
 world(base){return this.manifest?withStructures(base,this.manifest):base}
 status(){return this.manifest?{name:this.manifest.name,offset:[...this.current.offset],pieces:this.manifest.pieces.map(({pieceId,state,piece})=>({id:pieceId,piece,state}))}:null}
 async loadProject(project,index,load,{offset=[6,0,0]}={}){
  const ticket=++this.ticket;
  if(!vec3(offset)||offset.some(v=>Math.abs(v)>5000))throw Error('Invalid preview offset');
  const {buildStructureKit}=await import('./build.js');
  const p=validateProject(project,validateIndex(index));
  const {manifest,files}=await buildStructureKit(p,index,load);
  return this.attach(manifest,files,{offset,ticket});
 }
 // Input must be produced by validated buildStructureKit; verify each state
 // file again before parsing. Never load arbitrary user-provided sidecar paths.
 async attach(manifest,files,{offset=[6,0,0],ticket=++this.ticket}={}){
  if(!vec3(offset)||offset.some(v=>Math.abs(v)>5000)||manifest?.kind!=='structure'||!Array.isArray(manifest.pieces)||!manifest.pieces.length||manifest.pieces.length>2000)throw Error('Invalid mixed preview manifest');
  const copy=structuredClone(manifest),group=new T.Group(),prototypes=new Map(),instances=new Map();
  group.name='MAZAT_Mixed_Structure';
  try{
   for(const [name,piece] of Object.entries(copy.assets)){
    for(const [state,s] of Object.entries(piece.states)){
     if(!/^[a-f0-9]{64}$/.test(s.sha256)||s.path!=='states/'+s.sha256+'.glb')throw Error('Unsafe state file');
     if(prototypes.has(s.sha256))continue;
     const bytes=files.get(s.path);if(!(bytes instanceof Uint8Array)||bytes.length!==s.bytes||await sha256(bytes)!==s.sha256)throw Error('State hash mismatch '+name+'/'+state);
     const b=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),g=await new GLTFLoader().parseAsync(b,'');
     if(g.animations.length)throw Error('Structure state must be static');
     prototypes.set(s.sha256,g.scene);
     if(ticket!==this.ticket){dispose(prototypes.values());return false}
    }
   }
   for(const r of copy.pieces){
    if(instances.has(r.pieceId)||!vec3(r.translation)||!Array.isArray(r.rotation)||r.rotation.length!==4||!r.rotation.every(Number.isFinite)||Math.abs(Math.hypot(...r.rotation)-1)>.001)throw Error('Invalid structure transform');
    r.translation=r.translation.map((v,i)=>v+offset[i]);
    const node=this.makeInstance(r,copy,prototypes);instances.set(r.pieceId,node);group.add(node);
   }
   if(ticket!==this.ticket){dispose(prototypes.values());return false}
   if(!this.canPlace(copy))throw Error('Structure would overlap an actor. Change preview offset or move actors first.');
   const old=this.current;
   this.current={manifest:copy,root:group,prototypes,instances,offset:[...offset]};
   this.scene.add(group);this.changed();
   if(old){old.root.removeFromParent();dispose(old.prototypes.values())}
   return true;
  }catch(e){group.removeFromParent();dispose(prototypes.values());throw e}
 }
 makeInstance(r,manifest,prototypes){
  const s=manifest.assets[r.piece]?.states[r.state],source=s&&prototypes.get(s.sha256);if(!source)throw Error('Unknown structure state');
  const node=source.clone(true);node.name='structure:'+r.pieceId;node.position.fromArray(r.translation);node.quaternion.fromArray(r.rotation);node.userData.structurePieceId=r.pieceId;return node;
 }
 setState(id,state){return this.setStates([[id,state]])}
 setStates(changes){
  const c=this.current;if(!c)return false;
  const next=structuredClone(c.manifest),records=new Map(next.pieces.map(p=>[p.pieceId,p])),staged=new Map(),previous=new Map();
  for(const [id,state] of changes){
   const r=records.get(id);if(!r||!Object.hasOwn(next.assets[r.piece].states,state)||staged.has(id))throw Error('Unknown/duplicate structure instance/state');
   if(r.state===state)continue;
   r.state=state;staged.set(id,this.makeInstance(r,next,c.prototypes));previous.set(id,c.instances.get(id));
  }
  if(!staged.size)return true;
  if(!this.canPlace(next))throw Error('State change would overlap an actor');
  const oldManifest=c.manifest;
  for(const [id,node] of staged){previous.get(id).removeFromParent();c.root.add(node);c.instances.set(id,node)}
  c.manifest=next;
  try{this.changed()}catch(e){
   for(const [id,node] of staged){node.removeFromParent();c.root.add(previous.get(id));c.instances.set(id,previous.get(id))}
   c.manifest=oldManifest;try{this.changed()}catch{}throw e;
  }
  return true;
 }
 clear(){
  ++this.ticket;const old=this.current;this.current=null;
  if(old){old.root.removeFromParent();dispose(old.prototypes.values());this.changed()}
 }
}
export async function fetchStructureLibrary(base=new URL('./library/structures/',document.baseURI),fetcher=fetch){
 const r=await fetcher(new URL('index.json',base));if(!r.ok)throw Error('Structure library unavailable');
 const index=validateIndex(await r.json()),cache=new Map();
 const load=async path=>{
  if(!/^[a-f0-9]{64}\.glb$/.test(path))throw Error('Unsafe structure filename');
  if(!cache.has(path)){const r=await fetcher(new URL(path,base));if(!r.ok)throw Error('Missing structure asset '+path);cache.set(path,new Uint8Array(await r.arrayBuffer()))}
  return cache.get(path);
 };return {index,load};
}
