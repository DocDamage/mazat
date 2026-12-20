import {readdir,readFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import * as T from 'three';
import {loadCreature} from '../../src/creatures/three/asset.js';
import {SocketSampler,CreatureAnimator} from '../../src/creatures/three/animation.js';
import {CreaturePreview} from '../../src/creatures/three/runtime.js';
import assert from 'node:assert/strict';
const root=resolve(process.argv[2]??'creature-assets');
const ids=(await readdir(root,{withFileTypes:true})).filter(e=>e.isDirectory()).map(e=>e.name);
if(!ids.length)throw Error('No creature assets');
const report=[];
for(const id of ids){
 const manifest=JSON.parse(await readFile(join(root,id,id+'.creature.json'),'utf8'));
 const bytes=await readFile(join(root,id,id+'.glb'));
 const asset=await loadCreature(bytes,manifest);
 let skins=0,vertices=0,triangles=0;
 asset.root.traverse(n=>{
   if(n.isSkinnedMesh){skins++;const g=n.geometry;vertices+=g.attributes.position.count;triangles+=(g.index?.count??g.attributes.position.count)/3;
   const weights=g.attributes.skinWeight;assert.ok(weights);
   for(let i=0;i<weights.count;i++)assert.ok(Math.abs(weights.getX(i)+weights.getY(i)+weights.getZ(i)+weights.getW(i)-1)<.003,'skin weights not normalized')}
 });
 assert.ok(skins>0);
 const mixer=new T.AnimationMixer(asset.gltf.scene);
 const bones=[];asset.root.traverse(n=>{if(n.isBone)bones.push(n)});
 let distinct=0;
 for(const [name,{clip,loop}] of Object.entries(asset.clips)){
   assert.ok(clip.validate()&&clip.duration>0);
   const action=mixer.clipAction(clip).setLoop(T.LoopOnce,1);action.clampWhenFinished=true;action.reset().play();
   const snapshots=[];
   for(const f of [0,.2,.4,.6,.8,1]){
      mixer.setTime(clip.duration*f);asset.root.updateWorldMatrix(true,true);
      for(const b of bones)assert.ok(b.matrixWorld.elements.every(Number.isFinite),'nonfinite bone '+b.name);
      snapshots.push(bones.flatMap(b=>[...b.position.toArray(),...b.quaternion.toArray()]));
   }
   const moves=snapshots.some(a=>a.some((v,i)=>Math.abs(v-snapshots[0][i])>1e-4));
   assert.ok(moves,'static clip '+id+' '+name);
   if(loop){const a=snapshots[0],b=snapshots[5];assert.ok(a.every((v,i)=>Math.abs(v-b[i])<.015),'loop seam '+id+' '+name)}
   distinct++;action.stop();mixer.uncacheAction(clip);
 }
 mixer.stopAllAction();
 // Evaluate actual runtime walking, airborne flight and swim where supported.
 const runtime=new CreaturePreview(new T.Scene());
 await runtime.load(bytes,manifest);runtime.setInput({throttle:.6,turn:0,run:false});
 for(let i=0;i<90;i++)runtime.advance(1/60);
 assert.equal(runtime.controller.state.mode,'ground');assert.ok(runtime.controller.state.position.every(Number.isFinite));
 if(manifest.capabilities.flight){runtime.command('takeoff');for(let i=0;i<200;i++)runtime.advance(1/60);assert.equal(runtime.controller.state.mode,'flight')}
 if(manifest.capabilities.swim){runtime.controller.state.position=[0,1,0];runtime.controller.state.mode='ground';runtime.setWater(true);for(let i=0;i<60;i++)runtime.advance(1/60);assert.equal(runtime.controller.state.mode,'swim')}
 runtime.clear();
 const anim=new CreatureAnimator(asset);anim.step('idle',.15,0);
 const sockets=new SocketSampler(asset.sockets).sample(0);
 if(manifest.capabilities.mount){
    assert.ok(sockets.seat.position[1]>.9);
    const q=new T.Quaternion().fromArray(sockets.seat.rotation);const forward=new T.Vector3(0,0,1).applyQuaternion(q);
    assert.ok(forward.z>.8,'seat forward is not +Z '+id+' '+forward.toArray());
 }
 anim.dispose();asset.dispose();report.push({id,skins,vertices,triangles,bones:bones.length,clips:distinct,sockets:Object.keys(sockets).length});console.log('VERIFIED',JSON.stringify(report.at(-1)));
}
console.log('ASSET_VALIDATION_OK',JSON.stringify(report));
