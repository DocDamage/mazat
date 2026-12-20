import * as T from 'three';
import {RIG_DATA} from '../../src/creatures/rider/rig-data.js';
// Canonical motion reference, not a VRM skin or game avatar.
export function riderFixture(scale=1){
 const scene=new T.Group(),bones={};
 for(const [name,parent,offset] of RIG_DATA){const b=new T.Bone();b.name=name;b.position.fromArray(offset).multiplyScalar(scale);(parent?bones[parent]:scene).add(b);bones[name]=b}
 scene.updateMatrixWorld(true);return {scene,bones,humanoid:{getNormalizedBoneNode:k=>bones[k]??null},update(){}};
}
