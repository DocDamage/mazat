import {readFile,stat,realpath} from 'node:fs/promises';
import {dirname,resolve,relative,isAbsolute,extname,sep} from 'node:path';
import {packGlb} from '../../src/kinds/structure/static-container.js';
import {LIMIT} from '../../src/kinds/structure/production/architecture/skin/scene.js';
import {sha256} from '../../src/kinds/structure/hash.js';

export async function local(root,name){
 const p=await realpath(resolve(root,name)),r=relative(await realpath(root),p);
 if(isAbsolute(r)||r==='..'||r.startsWith('..'+sep))throw Error('Source outside input folder');
 return p;
}
export async function readSource(path){
 const dependencies=[];
 let total=0;
 async function read(p,label){
  const info=await stat(p);
  if(!info.isFile()||(total+=info.size)>LIMIT)throw Error('File missing or 64 MiB source limit');
  const bytes=await readFile(p);
  dependencies.push({name:label,hash:await sha256(bytes)});
  return bytes;
 }
 const raw=await read(path,'source');
 if(extname(path).toLowerCase()==='.glb')return {bytes:raw,dependencies};
 if(extname(path).toLowerCase()!=='.gltf')throw Error('Select GLB or glTF');
 const doc=JSON.parse(raw.toString('utf8'));
 if(!doc.buffers?.length||doc.buffers.length>128)throw Error('Invalid buffers');
 const chunks=[],offsets=[];
 let length=0;
 async function append(uri){
  if(typeof uri!=='string'||/^[a-z]+:|^[/\\]|[?#]/i.test(uri))throw Error('Use local glTF sidecars or embedded GLB');
  const b=await read(await local(dirname(path),decodeURIComponent(uri)),uri);
  const pad=(4-b.length%4)%4;
  const start=length;
  chunks.push(b,new Uint8Array(pad));length+=b.length+pad;
  return {start,size:b.length};
 }
 for(const b of doc.buffers){
  const {start,size}=await append(b.uri);
  if(b.byteLength!==size)throw Error('Buffer length mismatch');
  offsets.push(start);
 }
 for(const v of doc.bufferViews){
  const offset=v.byteOffset??0;
  if(!Number.isSafeInteger(v.buffer)||!doc.buffers[v.buffer]||!Number.isSafeInteger(offset)||offset<0||
     offset+v.byteLength>doc.buffers[v.buffer].byteLength)throw Error('Invalid glTF view');
  v.byteOffset=offset+offsets[v.buffer];v.buffer=0;
 }
 for(const img of doc.images??[])if(img.uri!==undefined){
  const {start,size}=await append(img.uri);
  img.mimeType??=({'.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp'})[extname(img.uri).toLowerCase()];
  if(!img.mimeType)throw Error('Missing image type');
  img.bufferView=doc.bufferViews.push({buffer:0,byteOffset:start,byteLength:size})-1;delete img.uri;
 }
 doc.buffers=[{byteLength:length}];
 return {bytes:packGlb(doc,chunks,length),dependencies};
}
