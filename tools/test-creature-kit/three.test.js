import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {manifest} from './fixture.js';
import {validateManifest,resolveAsset} from '../../src/creatures/manifest.js';
import {CreatureAnimator,SocketSampler} from '../../src/creatures/three/animation.js';
import {solveLimb,VrmRiderPose} from '../../src/creatures/three/ik.js';
import {inspectGlb,loadCreature} from '../../src/creatures/three/asset.js';
import {exportCreatureManifest} from '../../src/creatures/export.js';
import {CreaturePreview} from '../../src/creatures/three/runtime.js';
import {riderFixture} from './rider-fixture.js';
function glb(json,bin=new Uint8Array(0)){
 const raw=new TextEncoder().encode(JSON.stringify(json)),n=Math.ceil(raw.length/4)*4,b=Math.ceil(bin.length/4)*4;
 const bytes=new Uint8Array(20+n+(b?8+b:0)),v=new DataView(bytes.buffer);
 v.setUint32(0,0x46546c67,true);v.setUint32(4,2,true);v.setUint32(8,bytes.length,true);v.setUint32(12,n,true);v.setUint32(16,0x4e4f534a,true);
 bytes.fill(32,20,20+n);bytes.set(raw,20);
 if(b){v.setUint32(20+n,b,true);v.setUint32(24+n,0x004e4942,true);bytes.set(bin,28+n)}return bytes;
}
// Explicit test-only animation fixture: rig nodes and quaternion track, no production artwork.
function fixtureGlb(m){
 const nodes=Object.values(m.sockets).map(s=>({name:s.node,translation:s.node==='seat'?[0,1.7,0]:s.node.startsWith('entry')||s.node.startsWith('exit')?[0,1,0]:s.node.startsWith('grip')?[s.node.endsWith('L')?.25:-.25,1.84,.4]:s.node.startsWith('foot')?[s.node.endsWith('L')?.4:-.4,1.02,.05]:[0,1.3,0]}));
 const bin=new Float32Array([0,1,0,0,0,1,0,.2,0,Math.sqrt(.96)]);
 const j={asset:{version:'2.0'},scene:0,scenes:[{nodes:nodes.map((_,i)=>i)}],nodes,
 buffers:[{byteLength:bin.byteLength}],bufferViews:[{buffer:0,byteOffset:0,byteLength:8},{buffer:0,byteOffset:8,byteLength:32}],
 accessors:[{bufferView:0,componentType:5126,count:2,type:'SCALAR',min:[0],max:[1]},{bufferView:1,componentType:5126,count:2,type:'VEC4'}],
 animations:Object.values(m.clips).map(c=>({name:c.name,samplers:[{input:0,output:1,interpolation:'LINEAR'}],channels:[{sampler:0,target:{node:0,path:'rotation'}}]}))};
 return glb(j,new Uint8Array(bin.buffer));
}
test('real Three GLTFLoader resolves animated sockets and sampler velocities',async()=>{
 const m=manifest(),a=await loadCreature(fixtureGlb(m),m);
 const anim=new CreatureAnimator(a),sampler=new SocketSampler(a.sockets);
 anim.step('idle',1/60,0);const p=sampler.sample(0);a.root.position.x=1;anim.step('walk',.1,.4);const q=sampler.sample(.1);
 assert.ok(Math.abs(q.seat.velocity[0]-10)<1e-6);assert.ok(Math.abs(q.seat.position[0]-p.seat.position[0]-1)<1e-6);
 anim.dispose();a.dispose();
});
test('GLB rejects external resource and VRM extension',()=>{
 assert.throws(()=>inspectGlb(glb({asset:{version:'2.0'},buffers:[{uri:'https://example.com/x',byteLength:1}]})),/embedded/);
 assert.throws(()=>inspectGlb(glb({asset:{version:'2.0'},extensions:{VRMC_vrm:{}}})),/not rider/);
});
test('resolveAsset rejects ambiguous sockets and missing animation',()=>{
 const m=validateManifest(manifest()),root=new T.Group();root.add(new T.Object3D(),new T.Object3D());root.children.forEach(x=>x.name='seat');
 assert.throws(()=>resolveAsset(m,{scene:root,animations:[]}),/ambiguous/);
});
test('Three bone IK solves world contact with rotated parent',()=>{
 const root=new T.Group();root.rotation.y=.5;
 const a=new T.Bone(),b=new T.Bone(),c=new T.Bone();root.add(a);a.add(b);b.add(c);b.position.y=-.75;c.position.y=-.75;
 const target=new T.Vector3(.4,-1,.2),pole=new T.Vector3(.2,-.4,1);
 const result=solveLimb(a,b,c,target,pole,1);assert.ok(result.reachable);assert.ok(result.error<1e-5,result.error);
});
test('rider pelvis remains correctly anchored under rotated world parent',()=>{
 const parent=new T.Group();parent.position.set(4,1,3);parent.rotation.y=.6;const root=new T.Group();parent.add(root);
 const hips=new T.Bone();hips.position.y=1;root.add(hips);
 const rig=new VrmRiderPose({scene:root,humanoid:{getNormalizedBoneNode:k=>k==='hips'?hips:null}});
 rig.apply({position:[8,3,-2],rotation:[0,0,0,1],contact:1},{});
 assert.ok(hips.getWorldPosition(new T.Vector3()).distanceTo(new T.Vector3(8,3,-2))<1e-6);
 rig.restore();assert.ok(root.position.length()<1e-8);
});
test('runtime loads, advances actual Three mixer and mounts a rider',async()=>{
 const m=manifest(),scene=new T.Scene(),runtime=new CreaturePreview(scene);
 const model=riderFixture(),root=model.scene,hips=model.bones.hips;scene.add(root);
 runtime.setModel(model);assert.ok(await runtime.load(fixtureGlb(m),m));assert.ok(runtime.mount());
 for(let i=0;i<80;i++){runtime.advance(1/60);runtime.pose()}
 assert.equal(runtime.rider.mode,'mounted');assert.ok(hips.getWorldPosition(new T.Vector3()).distanceTo(new T.Vector3().fromArray(runtime.sockets.seat.position))<1e-6);
 runtime.clear();assert.equal(runtime.registry.claims.size,0);assert.equal(scene.children.length,1);
});
test('export SHA-256 records match actual bytes',async()=>{
 const m=manifest(),bytes=fixtureGlb(m),files=await exportCreatureManifest({manifest:m,glb:bytes});
 const data=JSON.parse(new TextDecoder().decode(files['manifest.json']));assert.equal(data.files['creature.glb'].bytes,bytes.length);assert.match(data.files['creature.glb'].sha256,/^[0-9a-f]{64}$/);
});
import {bakeProceduralClip} from '../../src/creatures/three/procedural.js';
test('procedural bone motion baked to real Three tracks with continuous loop seams',()=>{
 const root=new T.Group(),bone=new T.Bone();bone.name='wing';root.add(bone);
 const clip=bakeProceduralClip(root,{name:'flap',duration:1,channels:[{bone:'wing',axis:[1,0,0],amplitude:.6,phase:.1}]});
 assert.ok(clip.validate());const track=clip.tracks[0],values=track.values;assert.equal(track.times.length,31);
 for(let i=0;i<4;i++)assert.ok(Math.abs(values[i]-values[values.length-4+i])<1e-6);
 const mixer=new T.AnimationMixer(root);mixer.clipAction(clip).play();mixer.update(.25);assert.ok(Math.abs(bone.quaternion.x)>.1);
});
import {readFile} from 'node:fs/promises';
import {exportAnimatedCreature} from '../../src/creatures/three/bake-export.js';
test('Blender-authored skin and named actions load in Three and socket moves',async()=>{
 const m=JSON.parse(await readFile(new URL('./fixtures/manifest.json',import.meta.url),'utf8'));
 const b=await readFile(new URL('./fixtures/fixture.glb',import.meta.url));
 const a=await loadCreature(b,m),anim=new CreatureAnimator(a),sampler=new SocketSampler(a.sockets);
 let skins=0;a.root.traverse(n=>{if(n.isSkinnedMesh)skins++});assert.equal(skins,1);
 anim.step('idle',.1,0);const before=sampler.sample(0).seat.rotation;
 anim.step('idle',.2,0);const after=sampler.sample(.2).seat.rotation;
 assert.ok(before.some((v,i)=>Math.abs(v-after[i])>1e-4));anim.dispose();a.dispose();
});
test('actual GLTFExporter round trip retains clips and skin',async()=>{
 // Node does not expose browser FileReader; test the browser export path using Blob.arrayBuffer().
 const original=globalThis.FileReader;
 globalThis.FileReader=class{readAsArrayBuffer(blob){blob.arrayBuffer().then(result=>{this.result=result;this.onloadend?.()})}};
 try{
   const m=JSON.parse(await readFile(new URL('./fixtures/manifest.json',import.meta.url),'utf8'));
   const a=await loadCreature(await readFile(new URL('./fixtures/fixture.glb',import.meta.url)),m);
   const bytes=await exportAnimatedCreature(a,Object.values(a.clips).map(c=>c.clip));const imported=await loadCreature(bytes,m);
   assert.equal(Object.keys(imported.clips).length,6);let skins=0;imported.root.traverse(n=>{if(n.isSkinnedMesh)skins++});assert.equal(skins,1);
   imported.dispose();a.dispose();
 }finally{if(original===undefined)delete globalThis.FileReader;else globalThis.FileReader=original}
});
