import * as T from 'three';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {RIG_DATA} from '../../src/creatures/rider/rig-data.js';
import {loadCreature} from '../../src/creatures/three/asset.js';
import {SocketSampler} from '../../src/creatures/three/animation.js';
import {VrmRiderPose} from '../../src/creatures/three/ik.js';
import {chooseMountScale,scaledSockets} from '../../src/creatures/three/body-fit.js';
const root=resolve(process.argv[2]??'creature-assets');
const data=JSON.parse(await readFile(resolve(process.argv[3]??'tools/tests/fixtures/mazat-rest-bones.json')));
function fixture(points,style){
 const scene=new T.Group(),bones={},world={};for(const [name,parent,offset] of RIG_DATA){
  const b=new T.Bone();b.name=name;const p=points[name];
  // Sculpt and PS2 share the measured baseline. Chibi uses a deliberately
  // approximate compressed skeleton for stress testing, NOT composed geometry.
  const m=style==='Chibi'?[.72,.68,.82]:[1,1,1];
  world[name]=p?p.map((v,i)=>v*m[i]):offset.map((v,i)=>(world[parent]?.[i]??0)+v*m[i]);
  b.position.fromArray(world[name].map((v,i)=>v-(world[parent]?.[i]??0)));(parent?bones[parent]:scene).add(b);bones[name]=b;
 }scene.updateMatrixWorld(true);return {scene,humanoid:{getNormalizedBoneNode:k=>bones[k]??null}};
}
const checks=[];
for(const id of ['horse','dragon','griffin','riverdrake']){
 const m=JSON.parse(await readFile(resolve(root,id,id+'.creature.json'))),asset=await loadCreature(await readFile(resolve(root,id,id+'.glb')),m);
 asset.root.updateMatrixWorld(true);const sockets=new SocketSampler(asset.sockets).sample(0);
 for(const [body,bones] of Object.entries(data.rigs))for(const style of ['Sculpt','PS2','Chibi']){
  const rig=new VrmRiderPose(fixture(bones,style)),before=rig.fit(sockets),fit=chooseMountScale(rig,sockets,[0,0,0],1);
  checks.push({id,body,style,originalFits:before.ok,adaptedFits:fit.ok,scale:fit.scale??null,reason:fit.reason??null});
 }
 asset.dispose();
}
console.log(JSON.stringify({note:'Repository rig rest positions for Astrid and Rimor, Chibi stress fixture compressed; no actual composed body mesh',checks},null,2));
