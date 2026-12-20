import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {inspectGlb} from './asset.js';
export async function exportAnimatedCreature(asset,clips){
 if(!asset?.gltf?.scene||!Array.isArray(clips)||!clips.length)throw Error('No creature scene or clips');
 const seen=new Set();
 for(const clip of clips){if(!clip.validate()||seen.has(clip.name)||clip.duration<=0)throw Error('Invalid or duplicate clip '+clip.name);seen.add(clip.name)}
 // Export original creature scene, not runtime wrapper, riders, arena or debug objects.
 const result=await new GLTFExporter().parseAsync(asset.gltf.scene,{binary:true,animations:clips,onlyVisible:false,trs:true});
 inspectGlb(result);return new Uint8Array(result);
}
