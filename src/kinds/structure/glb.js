// Static structure GLB only. Deliberately not a generic glTF merge routine.
// Creature and avatar GLBs always bypass this module byte-for-byte.
import {readGlb,packGlb} from "./static-container.js";
import {SLOTS} from "./schema.js";
import {factor,isSurface} from "./production/architecture/surfaces/library.js";
const req=(ok,msg)=>{if(!ok)throw Error(msg)};
const aligned=n=>Math.ceil(n/4)*4;
const srgb=x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4;
export const linearColor=(hex)=>[1,3,5].map(i=>srgb(parseInt(hex.slice(i,i+2),16)/255));
const ix=(v,a,label)=>{req(Number.isInteger(v)&&v>=0&&v<a.length,"Invalid "+label+" index");return v};
export function readStatic(bytes,{allowAnyMaterial=false}={}){
  req(bytes instanceof Uint8Array&&bytes.length>=28&&bytes.length<=50_000_000,"Invalid static model size");
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),jlen=view.getUint32(12,true);
  req(jlen%4===0&&20+jlen+8<=bytes.length,"Invalid aligned GLB JSON chunk");
  const {doc,binary}=readGlb(bytes);
  req(doc.asset?.extras?.mazat?.kind===undefined||doc.asset.extras.mazat.kind==="structure","Nonstructure asset supplied to static builder");
  req(doc.asset?.version==="2.0"&&!doc.skins?.length&&!doc.animations?.length&&!doc.extensionsUsed?.length&&!doc.extensionsRequired?.length&&!doc.extensions,"Use plain, static embedded glTF 2.0");
  req(Number.isInteger(doc.buffers[0].byteLength)&&doc.buffers[0].byteLength===binary.length,"Invalid embedded buffer length");
  req(Array.isArray(doc.nodes)&&doc.nodes.length>0&&doc.nodes.length<=10000&&Array.isArray(doc.meshes)&&doc.meshes.length>0,"Missing/oversized static geometry");
  for(const b of doc.bufferViews??[])req(b.buffer===0&&Number.isInteger(b.byteOffset??0)&&(b.byteOffset??0)>=0&&Number.isInteger(b.byteLength)&&b.byteLength>0&&(b.byteOffset??0)+b.byteLength<=binary.length&&!b.extensions,"Invalid bufferView");
  const bv=doc.bufferViews??[];
  const componentBytes={5120:1,5121:1,5122:2,5123:2,5125:4,5126:4},elements={SCALAR:1,VEC2:2,VEC3:3,VEC4:4};
  for(const a of doc.accessors??[]){
    req(!a.sparse&&!a.extensions&&Number.isInteger(a.count)&&a.count>0&&a.count<=5_000_000,"Unsupported accessor");
    const size=componentBytes[a.componentType]*elements[a.type],v=bv[ix(a.bufferView,bv,"accessor bufferView")],offset=a.byteOffset??0,stride=v.byteStride??size;
    req(Number.isFinite(size)&&Number.isInteger(offset)&&offset>=0&&Number.isInteger(stride)&&stride>=size&&offset+(a.count-1)*stride+size<=v.byteLength,"Accessor exceeds bufferView");
  }
  for(const m of doc.materials??[])req((allowAnyMaterial||SLOTS.includes(m.name))&&!m.extensions,"Unsupported material slot: "+m.name);
  for(const im of doc.images??[])req(!im.uri&&ix(im.bufferView,bv,"image bufferView")>=0&&!im.extensions,"Use embedded images");
  for(const tx of doc.textures??[])req(!tx.extensions&&ix(tx.source,doc.images??[],"texture source")>=0,"Unsupported texture");
  for(const m of doc.meshes)for(const p of m.primitives??[]){
    req((p.mode??4)===4&&!p.targets&&!p.extensions,"Unsupported primitive");
    req(p.attributes?.POSITION!==undefined&&p.material!==undefined,"Missing position/material");
    for(const [name,i] of Object.entries(p.attributes)){req(!/^(JOINTS|WEIGHTS)_/.test(name),"Skinned primitive not permitted");ix(i,doc.accessors??[],"primitive attribute")}
    ix(p.material,doc.materials??[],"material");if(p.indices!==undefined)ix(p.indices,doc.accessors??[],"indices");
  }
  for(const n of doc.nodes){
    req(!n.skin&&n.skin===undefined&&n.camera===undefined&&!n.extensions&&!n.weights,"Unsupported node kind");
    req(!n.scale||(n.scale.length===3&&n.scale.every(x=>x===1)),"Apply object scale before export");
    req(!n.matrix,"Export static nodes as unit-scale TRS, not matrices");
    req(!n.translation||(n.translation.length===3&&n.translation.every(Number.isFinite)),"Invalid translation");
    req(!n.rotation||(n.rotation.length===4&&n.rotation.every(Number.isFinite)&&Math.abs(Math.hypot(...n.rotation)-1)<1e-4),"Invalid rotation");
    if(n.mesh!==undefined)ix(n.mesh,doc.meshes,"mesh");
    if(n.children)for(const c of n.children)ix(c,doc.nodes,"child");
  }
  const scene=doc.scenes?.[doc.scene??0];req(scene?.nodes?.length,"Missing default scene");
  const used=new Set(),visit=i=>{ix(i,doc.nodes,"root");req(!used.has(i),"Cyclic or shared node");used.add(i);for(const c of doc.nodes[i].children??[])visit(c)};
  for(const i of scene.nodes)visit(i);
  return {doc,binary,roots:scene.nodes};
}
export class StaticBuilder {
  constructor(palette,metadata){
    this.palette=palette;this.doc={asset:{version:"2.0",generator:"MAZAT asset kinds V8",extras:{mazat:metadata}},scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],materials:[],accessors:[],bufferViews:[],images:[],textures:[],samplers:[],buffers:[{byteLength:0}]};
    this.chunks=[];this.length=0;this.assets=new Map();this.mats=new Map();
  }
  register(key,bytes){
    if(this.assets.has(key))return this.assets.get(key);
    const src=readStatic(bytes),d=src.doc,o=this.doc;
    const pad=aligned(this.length)-this.length;if(pad)this.chunks.push(new Uint8Array(pad));
    const start=this.length+pad;this.chunks.push(src.binary);this.length=start+src.binary.length;
    const map=(name,fn)=> (d[name]??[]).map(x=>o[name].push(fn(structuredClone(x)))-1);
    const views=map("bufferViews",x=>({...x,buffer:0,byteOffset:start+(x.byteOffset??0)}));
    const accessors=map("accessors",x=>({...x,bufferView:views[x.bufferView]}));
    const images=map("images",x=>({...x,bufferView:views[x.bufferView]}));
    const samplers=map("samplers",x=>x);
    const textures=map("textures",x=>({...x,source:images[x.source],...(x.sampler===undefined?{}:{sampler:samplers[ix(x.sampler,d.samplers??[],"sampler")]})}));
    const mats=(d.materials??[]).map(m=>{
      const x=structuredClone(m),p=x.pbrMetallicRoughness??={};
      for(const b of [p.baseColorTexture,p.metallicRoughnessTexture,x.normalTexture,x.occlusionTexture,x.emissiveTexture])if(b){req(!b.extensions,"Unsupported texture binding");b.index=textures[ix(b.index,d.textures??[],"texture")]}
      const tint=linearColor(this.palette[x.name]),surface=x.extras?.surface;
      p.baseColorFactor=[...(isSurface(surface)?factor(surface,tint):tint),p.baseColorFactor?.[3]??1];
      const k=JSON.stringify(x);if(!this.mats.has(k))this.mats.set(k,o.materials.push(x)-1);return this.mats.get(k);
    });
    const meshes=map("meshes",x=>({...x,primitives:x.primitives.map(p=>({...p,attributes:Object.fromEntries(Object.entries(p.attributes).map(([k,i])=>[k,accessors[i]])),...(p.indices===undefined?{}:{indices:accessors[p.indices]}),material:mats[p.material]}))}));
    const record={src,meshes};this.assets.set(key,record);return record;
  }
  add(key,bytes,transform,info){
    const {src,meshes}=this.register(key,bytes),o=this.doc;
    const copy=i=>{
      const n=structuredClone(src.doc.nodes[i]);if(n.mesh!==undefined)n.mesh=meshes[n.mesh];
      if(n.children)n.children=n.children.map(copy);
      return o.nodes.push(n)-1;
    };
    const node={name:"piece_"+info.pieceId,translation:transform.translation,rotation:transform.rotation,extras:{mazat:info},children:src.roots.map(copy)};
    o.scenes[0].nodes.push(o.nodes.push(node)-1);
  }
  finish(){
    for(const key of ["images","textures","samplers"])if(!this.doc[key].length)delete this.doc[key];
    return packGlb(this.doc,this.chunks,this.length);
  }
}
