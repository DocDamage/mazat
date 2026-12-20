// Run from the INSTALLED real MAZAT checkout. Uses its actual composer, VRM
// loader, existing body assets and grip metadata. No saved avatar is altered.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {VRMLoaderPlugin} from '@pixiv/three-vrm';
import {compose} from '../../src/compose.js';
import {fromTemplate} from '../../src/templates.js';
import {readAvatar,packAvatar} from '../../src/avatar.js';
import {wardrobeCatalog} from '../../src/wardrobe.js';
import {loadCreature} from '../../src/creatures/three/asset.js';
import {SocketSampler} from '../../src/creatures/three/animation.js';
import {VrmRiderPose} from '../../src/creatures/three/ik.js';
import {chooseMountScale,scaledSockets} from '../../src/creatures/three/body-fit.js';
import {sampleRiderClip} from '../../src/creatures/rider/sample.js';
import {COMBAT_RIDER_CLIPS} from '../../src/creatures/mounted-combat/rider-clips.js';
import {ATTACKS} from '../../src/creatures/mounted-combat/catalog.js';
import {CombatRig} from '../../src/creatures/three/combat-rig.js';
const libRoot=resolve(process.argv[2]??'public/library'),creatureRoot=resolve(process.argv[3]??libRoot+'/creatures');
const get=async path=>new Uint8Array(await readFile(resolve(libRoot,path)));
const json=async path=>JSON.parse(new TextDecoder().decode(await get(path)));
const lib={...await json('index.json'),pieces:wardrobeCatalog(await json('pieces/index.json'))};
const cases=['mika','elio'].flatMap(id=>['Sculpt','PS2','Chibi'].map(build=>({id,build,variant:'default'})));
if(process.argv.includes('--extended'))for(const id of ['mika','elio'])for(const build of ['Sculpt','PS2'])for(const n of [-100,100])cases.push({id,build,variant:'limbs'+n,values:{armLength:n,legLength:n,handSize:n,footSize:n}});
// Keep topology, all skin indices/weights, morphs, bone graph, fitted weapon
// metadata. Remove texture bindings on a transient copy for a GPU-less Node
// load; this is NOT a modified export or a materials/render test.
function geometryOnly(bytes){
 const {doc,binary}=readAvatar(bytes),d=structuredClone(doc);
 delete d.images;delete d.textures;delete d.samplers;
 d.materials=(d.materials??[]).map(m=>({name:m.name,alphaMode:'OPAQUE',doubleSided:true,extras:m.extras,pbrMetallicRoughness:{baseColorFactor:[.8,.8,.8,1],metallicFactor:0,roughnessFactor:1}}));
 const remove=new Set(['VRMC_materials_mtoon','KHR_materials_unlit','KHR_texture_transform','KHR_texture_basisu','EXT_texture_webp']);
 for(const key of ['extensionsUsed','extensionsRequired'])if(d[key])d[key]=d[key].filter(x=>!remove.has(x));
 if(d.extensions?.VRMC_vrm?.meta)delete d.extensions.VRMC_vrm.meta.thumbnailImage;
 return packAvatar(d,[binary],binary.length);
}
const loader=new GLTFLoader().register(parser=>new VRMLoaderPlugin(parser));
async function loadAvatar(spec){
 const recipe={...fromTemplate(spec.id),build:spec.build,weapon:'sword',offhand:'shield'};
 if(spec.values)recipe.sculpt={...recipe.sculpt,values:{...recipe.sculpt?.values,...spec.values}};
 const bytes=geometryOnly(await compose(recipe,lib,get)),gltf=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
 const vrm=gltf.userData.vrm;assert.ok(vrm,'VRM load');vrm.humanoid.update();vrm.scene.updateMatrixWorld(true);return vrm;
}
const v=()=>new T.Vector3();
function meshAudit(vrm){
 const meshes=[];vrm.scene.traverse(o=>{
  if(!o.isSkinnedMesh)return;const geo=o.geometry,pos=geo.attributes.position,w=geo.attributes.skinWeight,idx=geo.attributes.skinIndex;
  assert.ok(w&&idx&&pos,o.name+' invalid skin');
  for(let i=0;i<w.count;i++){let total=0;for(let k=0;k<4;k++){const weight=w.getComponent(i,k),joint=idx.getComponent(i,k);assert.ok(Number.isFinite(weight)&&weight>=0&&joint<o.skeleton.bones.length,o.name+' invalid influence');total+=weight}assert.ok(Math.abs(total-1)<.025,o.name+' weight sum '+total)}
  const edges=[],ix=geo.index;if(ix){const stride=Math.max(1,Math.floor(ix.count/3/220));for(let i=0;i+2<ix.count;i+=3*stride){const a=ix.getX(i),b=ix.getX(i+1),p=o.getVertexPosition(a,v()),q=o.getVertexPosition(b,v()),dist=p.distanceTo(q);if(dist>.0001)edges.push({a,b,dist})}}
  meshes.push({o,edges});
 });assert.ok(meshes.length);return meshes;
}
function evaluateMesh(vrm,meshes){
 vrm.humanoid.update();vrm.scene.updateMatrixWorld(true);let max=1,min=1,samples=0;
 for(const {o,edges} of meshes){o.skeleton.update();for(const e of edges){const p=o.getVertexPosition(e.a,v()),q=o.getVertexPosition(e.b,v());assert.ok([...p.toArray(),...q.toArray()].every(Number.isFinite),o.name+' nonfinite');const r=p.distanceTo(q)/e.dist;max=Math.max(max,r);min=Math.min(min,r);samples++}}
 return {max,min,samples};
}
const assets=[];
for(const id of ['horse','dragon','griffin','riverdrake']){
 const manifest=JSON.parse(await readFile(resolve(creatureRoot,id,id+'.creature.json'))),a=await loadCreature(await readFile(resolve(creatureRoot,id,id+'.glb')),manifest);a.root.updateMatrixWorld(true);assets.push({id,asset:a,sockets:new SocketSampler(a.sockets).sample(0)});
}
const results=[],failures=[];
for(const spec of cases){
 let vrm;
 try{
  vrm=await loadAvatar(spec);const rig=new VrmRiderPose(vrm),meshes=meshAudit(vrm),scene=new T.Scene(),combat=new CombatRig(scene);
  const mounts=[];
  for(const {id,sockets} of assets){
   const fit=chooseMountScale(rig,sockets,[0,0,0]);if(!fit.ok){failures.push({...spec,id,issue:'no safe mount fit'});continue}
   const adjusted=scaledSockets(sockets,[0,0,0],fit.scale),rider={...adjusted.seat,mode:'mounted'};
   let maxEdge=1,minEdge=1,maxContact=0,blockedActive=0,frames=0,deformSamples=0;
   for(const [name,clip] of Object.entries(COMBAT_RIDER_CLIPS)){
    const track=Object.values(ATTACKS).flatMap(a=>a.tracks).find(t=>t.clip===name);
    // Filter by real movement support at asset level.
    if(track&&name.includes('Air')&&!assets.find(x=>x.id===id).asset.manifest.capabilities.flight)continue;
    if(track&&name.includes('Water')&&!assets.find(x=>x.id===id).asset.manifest.capabilities.swim)continue;
    let activeClear=0;
    for(const phase of [0,.25,.38,.5,.62,.8,1]){
     const frame=sampleRiderClip(name,phase);if(track)frame.weapon=track.weapon;
     const contacts=rig.apply(rider,adjusted,{name,phase},'L',frame);
     for(const c of Object.values(contacts))if(c.weight>=.99)maxContact=Math.max(maxContact,c.error);
     if(track?.weapon){
      rig.equipment.show(track.weapon,true);
      const s=combat.solveClearance(track.weapon,rig,adjusted.seat,[0,0,0],1/60,true);
      if(track.active&&phase>=track.active[0]&&phase<=track.active[1]){if(s?.blocked)blockedActive++;else activeClear++}
     }
     const edge=evaluateMesh(vrm,meshes);maxEdge=Math.max(maxEdge,edge.max);minEdge=Math.min(minEdge,edge.min);frames++;deformSamples+=edge.samples;
    }
    if(track?.active&&!activeClear)failures.push({...spec,id,name,issue:'all sampled impact poses obstructed'});
   }
   if(maxContact>.07)failures.push({...spec,id,issue:'grip/stirrup residual',meters:maxContact});
   if(maxEdge>4||minEdge<.08)failures.push({...spec,id,issue:'extreme sampled deformation',maxEdge,minEdge});
   mounts.push({id,scale:fit.scale,frames,deformSamples,maxEdge,minEdge,maxContact,blockedActive});
  }
  combat.clear();rig.restore();results.push({...spec,meshCount:meshes.length,existingWeapons:[...rig.equipment.items.keys()],mounts});
 }catch(e){failures.push({...spec,issue:e.stack??String(e)})}
 finally{if(vrm)vrm.scene.traverse(o=>{o.geometry?.dispose();o.skeleton?.dispose()})}
}
for(const {asset} of assets)asset.dispose();
console.log(JSON.stringify({results,failures},null,2));if(failures.length)process.exitCode=1;
