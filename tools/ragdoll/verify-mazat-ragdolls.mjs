// Run from the INSTALLED real MAZAT checkout. Universal ragdoll gate. Uses its actual composer, VRM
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
import {CollisionRuntime} from '../../src/creatures/collision/runtime.js';
import {RIDER_CLIPS} from '../../src/creatures/rider/clips.js';
import {role} from '../../src/creatures/collision/roles.js';
import {CreaturePreview} from '../../src/creatures/three/runtime.js';
import {worldVertices} from '../../src/creatures/collision/surface.js';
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
 const recipe={...fromTemplate(spec.id),build:spec.build,weapon:'sword',offhand:'shield',...spec.recipe};
 if(spec.values)recipe.sculpt={...recipe.sculpt,values:{...recipe.sculpt?.values,...spec.values}};
 const bytes=geometryOnly(await compose(recipe,lib,get)),gltf=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
 const vrm=gltf.userData.vrm;assert.ok(vrm,'VRM load');vrm.humanoid.update();vrm.scene.updateMatrixWorld(true);return vrm;
}
// Optional JSON array of exported/saved recipe objects with exact selected
// wardrobe, hair, plate armor, accessories and weapons; never save them back.
const recipes=process.argv.find(x=>x.startsWith('--recipes='));
if(recipes)for(const [i,recipe] of JSON.parse(await readFile(recipes.slice(10),'utf8')).entries())cases.push({id:'mika',build:recipe.build,variant:'custom-'+i,recipe});
const results=[],failures=[];
for(const spec of cases){
 let vrm,preview;
 try{
  vrm=await loadAvatar(spec);const stage=new T.Scene();stage.add(vrm.scene);preview=new CreaturePreview(stage,{strictTiming:true});
  vrm.scene.position.y=1.25;vrm.scene.updateMatrixWorld(true);preview.setModel(vrm);
  assert.ok(preview.physics.actors.has('rider'),JSON.stringify(preview.physics.report().issues));
  const source=[],bones=[];
  vrm.scene.traverse(o=>{if(o.isSkinnedMesh)source.push({o,g:o.geometry,skin:o.geometry.attributes.skinWeight.array.slice()});});
  for(const e of preview.physics.actors.get('rider').binding.entries)bones.push([e.node,e.node.position.clone(),e.node.scale.clone()]);
  assert.ok(preview.triggerFall('rider',{velocity:[1.25,-1.2,0],impulse:[.2,0,0]}));
  let minY=Infinity,maxJoint=0,maxVisual=0,maxClearance=0,maxStretch=1,frame=0;
  const states=new Set(),equipmentIssues=new Set();
  for(;frame<720;frame++){
   preview.advance(1/60);preview.pose();vrm.update(1/60);vrm.scene.updateMatrixWorld(true);
   const report=preview.physics.report(),a=report.actors.rider;assert.equal(Object.keys(report.issues).length,0,JSON.stringify(report.issues));
   states.add(a.state);maxJoint=Math.max(maxJoint,a.maxJoint);maxVisual=Math.max(maxVisual,a.maxVisual);
   if(frame%15===0||a.state==='animated'){
    for(const [b,p,s] of bones)if(a.state!=='animated'){assert.ok(b.position.distanceTo(p)<1e-5,b.name+' translation');assert.ok(b.scale.distanceTo(s)<1e-6,b.name+' scale')}
    for(const {o,g,skin} of source){assert.deepEqual(g.attributes.skinWeight.array,skin);for(const p of worldVertices(o)){assert.ok(p.toArray().every(Number.isFinite));if(role(o)==='body')minY=Math.min(minY,p.y)}}
    const collision=preview.deform(1/60);maxClearance=Math.max(maxClearance,collision.maxDepth??0);
    for(const mesh of collision.meshes??[])maxStretch=Math.max(maxStretch,mesh.maxStretch??1);
    for(const issue of collision.issues??[])if(issue!=='frame collision CPU target exceeded')equipmentIssues.add(issue);
   }
   if(a.state==='animated'&&frame>15)break;
  }
  const a=preview.physics.report().actors.rider;
  const row={spec,frames:frame,states:[...states],finalState:a.state,maxJoint,maxVisual,minY,maxClearance,maxStretch,equipmentIssues:[...equipmentIssues],fitCoverage:a.fitCoverage,injury:a.injury};results.push(row);
  if(a.state!=='animated'||maxJoint>.08||maxVisual>.12||minY<-.035||maxClearance>.006||maxStretch>1.25||equipmentIssues.size||!a.fitCoverage.length)failures.push(row);
 }catch(e){failures.push({spec,issue:e.stack??String(e)})}
 finally{preview?.clear();if(vrm)vrm.scene.traverse(o=>{o.geometry?.dispose();o.skeleton?.dispose()})}
}
console.log(JSON.stringify({results,failures},null,2));if(failures.length)process.exitCode=1;
