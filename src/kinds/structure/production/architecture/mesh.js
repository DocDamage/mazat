import {CylinderGeometry} from 'three';
import {linearColor} from '../../glb.js';
import {packGlb} from '../../static-container.js';
import {wallMesh} from '../wall-mesh.js';
// Closed polygon column with actual circular-ish cross-section; box modules use
// tested wall grid. No runtime fracture is precomputed.
export function architectureMesh(row,palette,lod=0,state='intact'){
 if(row.shape!=='round')return wallMesh({...row,id:'module'},palette,{lod,state,name:'module'});
 const [w,h,d]=row.size,n=[12,8,6][lod],g=new CylinderGeometry(.5,.5,h,n,1,false);
 g.scale(w,1,d);const doc={asset:{version:'2.0',generator:'MAZAT architecture CC0'},scene:0,scenes:[{nodes:[0]}],nodes:[{name:'module',mesh:0}],meshes:[{primitives:[]}],materials:[{name:'mat_trim',pbrMetallicRoughness:{baseColorFactor:[...linearColor(palette.mat_trim).map(v=>v*(state==='damaged'?.76:1)),1],metallicFactor:row.material==='steel'?.75:0,roughnessFactor:.65}}],accessors:[],bufferViews:[],buffers:[{byteLength:0}]};
 const chunks=[];let length=0;
 function append(arr,type,size,target){const data=new Uint8Array(arr.buffer,arr.byteOffset,arr.byteLength),v=doc.bufferViews.push({buffer:0,byteOffset:length,byteLength:data.length,target})-1;chunks.push(data);length+=data.length;const a={bufferView:v,componentType:arr instanceof Uint16Array?5123:5126,count:arr.length/size,type};if(type==='VEC3'&&v===0){a.min=[Infinity,Infinity,Infinity];a.max=[-Infinity,-Infinity,-Infinity];for(let i=0;i<arr.length;i++){a.min[i%3]=Math.min(a.min[i%3],arr[i]);a.max[i%3]=Math.max(a.max[i%3],arr[i])}}return doc.accessors.push(a)-1}
 const attributes={POSITION:append(g.attributes.position.array,'VEC3',3,34962),NORMAL:append(g.attributes.normal.array,'VEC3',3,34962),TEXCOORD_0:append(g.attributes.uv.array,'VEC2',2,34962)},indices=append(g.index.array,'SCALAR',1,34963),triangles=g.index.count/3;
 const pad=(4-length%4)%4;if(pad){chunks.push(new Uint8Array(pad));length+=pad}doc.meshes[0].primitives.push({attributes,indices,material:0});g.dispose();return {bytes:packGlb(doc,chunks,length),triangles,bounds:row.size.slice()};
}
