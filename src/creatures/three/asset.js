import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {resolveAsset,validateManifest} from '../manifest.js';
export function inspectGlb(bytes){
 const b=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes);
 if(b.length<20||b.length>150*1024*1024)throw Error('GLB size unsupported');
 const v=new DataView(b.buffer,b.byteOffset,b.byteLength);
 if(v.getUint32(0,true)!==0x46546c67||v.getUint32(4,true)!==2||v.getUint32(8,true)!==b.length||v.getUint32(16,true)!==0x4e4f534a)throw Error('Invalid GLB header');
 const n=v.getUint32(12,true);if(n%4||20+n>b.length)throw Error('Invalid GLB JSON length');
 const j=JSON.parse(new TextDecoder().decode(b.subarray(20,20+n)));
 if(j.extensions?.VRMC_vrm)throw Error('Use creature GLB, not rider VRM');
 if([...(j.buffers??[]),...(j.images??[])].some(x=>x.uri))throw Error('Use fully embedded GLB (no external URIs)');
 if((j.nodes?.length??0)>2048||(j.animations?.length??0)>256)throw Error('GLB exceeds preview limits');
 return j;
}
export function disposeObject(root){
 const mats=new Set(),textures=new Set(),geometries=new Set(),skeletons=new Set();
 root.traverse(n=>{if(n.geometry)geometries.add(n.geometry);if(n.skeleton)skeletons.add(n.skeleton);for(const m of Array.isArray(n.material)?n.material:[n.material])if(m){mats.add(m);for(const x of Object.values(m))if(x?.isTexture)textures.add(x)}});
 root.removeFromParent();for(const x of textures)x.dispose();for(const x of mats)x.dispose();for(const x of geometries)x.dispose();for(const s of skeletons)s.dispose();
}
export async function loadCreature(bytes,rawManifest){
 const manifest=validateManifest(rawManifest);inspectGlb(bytes);
 const b=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes);
 const gltf=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
 try {
   const {sockets,clips,legs}=resolveAsset(manifest,gltf);
   // Motion stays on the simulation root. Reject tracks moving the exported scene itself.
   for(const {clip} of Object.values(clips))for(const t of clip.tracks){
     if(t.name===gltf.scene.name+'.position'||t.name==='.position')throw Error('Remove scene root translation: '+clip.name);
   }
   const root=new T.Group();root.name='MAZAT_Creature_'+manifest.id;root.add(gltf.scene);
   root.traverse(n=>{if(n.isMesh){
     const tag=n.userData?.mazatCollision??n.parent?.userData?.mazatCollision;
     if(tag?.colliderOnly){n.visible=false;n.castShadow=false}else n.castShadow=true;
   }});
   return {root,gltf,manifest,sockets,clips,legs,dispose:()=>disposeObject(root)};
 }catch(e){disposeObject(gltf.scene);throw e}
}
