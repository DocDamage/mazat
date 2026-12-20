import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {VRMLoaderPlugin} from '@pixiv/three-vrm';
import {compose} from '../../src/compose.js';
import {fromTemplate} from '../../src/templates.js';
import {readAvatar,packAvatar} from '../../src/avatar.js';
import {wardrobeCatalog} from '../../src/wardrobe.js';
export async function openLibrary(root='public/library'){
 const get=async path=>new Uint8Array(await readFile(resolve(root,path)));
 const json=async path=>JSON.parse(new TextDecoder().decode(await get(path)));
 return {get,lib:{...await json('index.json'),pieces:wardrobeCatalog(await json('pieces/index.json'))}};
}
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
export async function loadAvatar(spec,library){
 const {lib,get}=library;
 const recipe={...fromTemplate(spec.id),build:spec.build,weapon:'sword',offhand:'shield',...spec.recipe};
 if(spec.values)recipe.sculpt={...recipe.sculpt,values:{...recipe.sculpt?.values,...spec.values}};
 const bytes=geometryOnly(await compose(recipe,lib,get)),gltf=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
 const vrm=gltf.userData.vrm;assert.ok(vrm,'VRM load');vrm.humanoid.update();vrm.scene.updateMatrixWorld(true);return vrm;
}
