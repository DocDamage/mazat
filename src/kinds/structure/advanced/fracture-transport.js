import * as T from 'three';
// Copy source buffers so the live geometry never loses its backing ArrayBuffer.
// Worker-owned result buffers transfer without JSON expansion or redundant copies.
export function encodeGeometry(g,{copy=false,singleMaterial=false}={}){
 const attributes={};
 for(const name of ['position','normal','uv']){
  const a=g.getAttribute(name);if(!a)continue;
  if(a.isInterleavedBufferAttribute){
   const typed=new Float32Array(a.count*a.itemSize);
   for(let i=0;i<a.count;i++)for(let j=0;j<a.itemSize;j++)typed[i*a.itemSize+j]=a.getComponent(i,j);
   attributes[name]={array:typed,itemSize:a.itemSize,normalized:false};
  }else attributes[name]={array:copy?a.array.slice():a.array,itemSize:a.itemSize,normalized:a.normalized};
 }
 return {attributes,index:g.index?(copy?g.index.array.slice():g.index.array):null,groups:singleMaterial?[]:g.groups.map(x=>({...x}))};
}
export function decodeGeometry(data){
 const g=new T.BufferGeometry();
 for(const [name,a] of Object.entries(data.attributes))g.setAttribute(name,new T.BufferAttribute(a.array,a.itemSize,a.normalized));
 if(data.index)g.setIndex(new T.BufferAttribute(data.index,1));
 for(const group of data.groups)g.addGroup(group.start,group.count,group.materialIndex);
 return g;
}
export function transferGeometry(data){
 return [...new Set([...Object.values(data.attributes).map(a=>a.array.buffer),...(data.index?[data.index.buffer]:[])])];
}
