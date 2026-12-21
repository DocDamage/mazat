import {sha256} from '../hash.js';
const validId=id=>typeof id==='string'&&/^[a-f0-9]{64}$/.test(id);
// Content-addressed original asset bytes; metadata and bytes are written in a
// single IndexedDB transaction. No silent eviction of an asset referenced by saves.
export class AvatarAssetStore{
 constructor(storage,{maxAssets=4,maxBytes=64_000_000}={}){this.storage=storage;this.maxAssets=maxAssets;this.maxBytes=maxBytes;this.queue=Promise.resolve()}
 put(bytes){if(!(bytes instanceof ArrayBuffer)||!bytes.byteLength||bytes.byteLength>this.maxBytes)return Promise.reject(Error('Avatar asset byte limit'));
  const run=this.queue.then(async()=>{const id=await sha256(bytes),key='avatar:'+id;
   const work=async()=>{const ids=(await this.storage.getItem('avatar:index'))??[];if(!Array.isArray(ids)||!ids.every(validId)||ids.length>this.maxAssets)throw Error('Invalid avatar asset index');
    if(ids.includes(id)){const old=await this.storage.getItem(key);if(old instanceof ArrayBuffer&&await sha256(old)===id)return id}
    else if(ids.length>=this.maxAssets)throw Error('Avatar asset storage full; retain saved assets or use a fresh profile');
    const next=ids.includes(id)?ids:[...ids,id];if(!this.storage.putBatch)throw Error('Atomic avatar storage unavailable');
    await this.storage.putBatch([[key,bytes],['avatar:index',next]]);return id
   };return this.storage.lock?this.storage.lock('avatars',work):work()
  });this.queue=run.catch(()=>{});return run
 }
 async get(id){if(!validId(id))throw Error('Invalid avatar asset reference');const bytes=await this.storage.getItem('avatar:'+id);if(!(bytes instanceof ArrayBuffer)||bytes.byteLength>this.maxBytes||await sha256(bytes)!==id)throw Error('Avatar asset missing or corrupted; re-import the matching original file');return bytes}
}

// Portable binary archive: bounded JSON header followed by unmodified avatar
// bytes. No base64 expansion or texture re-encoding. Only one rigged actor is
// supported by the current lab, but the format validates explicit lengths.
export async function portableState(state,assets){
 const refs=[...new Set((state.actors??[]).map(r=>r[2]?.asset).filter(Boolean))];
 if(refs.length>1)throw Error('Portable avatar count exceeded');
 const buffers=await Promise.all(refs.map(id=>assets.get(id))),manifest=new TextEncoder().encode(JSON.stringify({version:1,state,assets:refs.map((id,i)=>[id,buffers[i].byteLength])}));
 if(manifest.byteLength>12_000_000)throw Error('State header exceeds budget');
 const header=new ArrayBuffer(8),view=new DataView(header);view.setUint32(0,0x4d5a5034);view.setUint32(4,manifest.byteLength);
 return new Blob([header,manifest,...buffers],{type:'application/octet-stream'})
}
export async function readPortableState(blob,assets){
 if(!(blob instanceof Blob)||blob.size<8||blob.size>76_000_008)throw Error('Portable archive byte budget');
 const v=new DataView(await blob.slice(0,8).arrayBuffer()),n=v.getUint32(4);if(v.getUint32(0)!==0x4d5a5034||n>12_000_000||n>blob.size-8)throw Error('Invalid portable header');
 const d=JSON.parse(await blob.slice(8,8+n).text());if(d?.version!==1||!d.state||!Array.isArray(d.assets)||d.assets.length>1)throw Error('Invalid portable manifest');
 const refs=[...new Set((d.state.actors??[]).map(r=>r[2]?.asset).filter(Boolean))];if(refs.length!==d.assets.length||d.assets.some(row=>!Array.isArray(row)||!refs.includes(row[0])))throw Error('Portable asset references mismatch');
 let at=8+n;const staged=[];for(const [id,length] of d.assets){
  if(!validId(id)||!Number.isSafeInteger(length)||length<1||length>64_000_000||at+length>blob.size)throw Error('Invalid portable asset length');
  const bytes=await blob.slice(at,at+length).arrayBuffer();if(await sha256(bytes)!==id)throw Error('Portable asset checksum mismatch');staged.push([id,bytes]);at+=length
 }
 if(at!==blob.size)throw Error('Unexpected portable archive data');
 for(const [id,b] of staged)if(await assets.put(b)!==id)throw Error('Portable asset admission failed');return d.state
}
