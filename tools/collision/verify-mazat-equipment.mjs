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
import {CollisionRuntime} from '../../src/creatures/collision/runtime.js';
import {RIDER_CLIPS} from '../../src/creatures/rider/clips.js';
import {role} from '../../src/creatures/collision/roles.js';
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
const required=['rideIdle','rideGallop','mountGroundL','dismountGroundR','rideTakeoff','rideDive','rideRollLeft','mountAirL','dismountAirR','rideSubmergedSwim','mountWaterL','dismountWaterR',...Object.keys(COMBAT_RIDER_CLIPS).filter(x=>/Slash|Thrust|Bow|Swim/i.test(x))];
const all=process.argv.includes('--all'),names=all?Object.keys(RIDER_CLIPS):required.filter(n=>RIDER_CLIPS[n]);
const failures=[],results=[];
for(const spec of cases){
 let vrm;const collision=new CollisionRuntime({maxMilliseconds:10000,maxVertices:100000,maxTriangles:300000});
 try{
  vrm=await loadAvatar(spec);const rig=new VrmRiderPose(vrm),roles=new Set(),source=new Map();
  vrm.scene.traverse(m=>{if(m.isMesh){roles.add(role(m));source.set(m,m.geometry)}});
  for(const r of ['body','cloth','hair','weapon'])if(!roles.has(r))failures.push({spec,issue:'missing test fixture role '+r});
  if(spec.recipe&&!roles.has('armor'))failures.push({spec,issue:'custom recipe lacks rigid armor coverage'});
  for(const id of ['horse','dragon','griffin','riverdrake']){
   const manifest=JSON.parse(await readFile(resolve(creatureRoot,id,id+'.creature.json'))),asset=await loadCreature(await readFile(resolve(creatureRoot,id,id+'.glb')),manifest);
   try{
    const sockets=new SocketSampler(asset.sockets).sample(0),fit=chooseMountScale(rig,sockets,[0,0,0]);
    if(!fit.ok){failures.push({spec,id,issue:'no safe fit'});continue}
    const adjusted=scaledSockets(sockets,[0,0,0],fit.scale);asset.root.scale.setScalar(fit.scale);asset.root.updateMatrixWorld(true);
    let frames=0,residual=0,maxDepth=0,maxStretch=1,issues=new Set(),maxMs=0,simulated=0;
    for(const name of names){
     if(/Air|Takeoff|Flap|Glide|Hover|Bank|DiveStrike|Roll|Loop|Ascend|Brake|Flare/.test(name)&&!manifest.capabilities.flight&&!/Swim|Water/.test(name))continue;
     if(/Water|Swim|Surface|Submerged|Breach/.test(name)&&!manifest.capabilities.swim)continue;
     const track=Object.values(ATTACKS).flatMap(a=>a.tracks).find(t=>t.clip===name);
     for(const phase of all?Array.from({length:Math.max(2,Math.ceil(RIDER_CLIPS[name].duration*60))},(_,i)=>i/Math.max(1,Math.ceil(RIDER_CLIPS[name].duration*60)-1)):[0,.25,.5,.75,1]){
      const frame=sampleRiderClip(name,phase);if(track?.weapon)frame.weapon=track.weapon;
      // QA pose sweep; full trajectory and paired moving sockets are exercised
      // by existing verify-pairings, then browser capture. Here judge skin.
      rig.apply({...adjusted.seat,mode:'mounted'},adjusted,{name,phase},'L',frame);
      vrm.update(1/60);collision.captureCreature(asset.root);
      const report=collision.step(vrm,1/60,{creatureRoot:asset.root,water:/Water|Swim|Submerged/.test(name)});
      frames++;residual+=report.residual;maxDepth=Math.max(maxDepth,report.maxDepth);maxMs=Math.max(maxMs,report.ms);simulated+=report.meshes.length;
      for(const m of report.meshes)maxStretch=Math.max(maxStretch,m.maxStretch);
      for(const issue of report.issues)issues.add(issue);
     }
    }
    const row={spec,id,frames,simulated,residual,maxDepth,maxStretch,maxMs,issues:[...issues]};results.push(row);
    if(!simulated||maxDepth>.006||maxStretch>1.25||issues.size)failures.push(row);
   }finally{collision.clear();asset.dispose()}
  }
  rig.restore();collision.clear();for(const [m,g] of source)assert.equal(m.geometry,g,'source geometry restoration');
 }catch(e){failures.push({spec,issue:e.stack??String(e)})}
 finally{collision.clear();if(vrm)vrm.scene.traverse(o=>{o.geometry?.dispose();o.skeleton?.dispose()})}
}
console.log(JSON.stringify({results,failures},null,2));if(failures.length)process.exitCode=1;
