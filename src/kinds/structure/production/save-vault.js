// Two independently verified journal slots. The previous valid generation is
// retained even when a write fails or the newest slot is corrupted.
const encoder=new TextEncoder();
async function digest(text){const bytes=await globalThis.crypto.subtle.digest('SHA-256',encoder.encode(text));return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')}
export class SaveVault{
 constructor(storage,key,{maxBytes=12_000_000,validate=()=>true}={}){
  this.storage=storage;this.key=key;this.maxBytes=maxBytes;this.validate=validate;this.queue=Promise.resolve()
 }
 async readSlot(i){
  try{const raw=await this.storage.getItem(this.key+'.'+i);if(!raw||raw.length>this.maxBytes*2+512)return null;
   const e=JSON.parse(raw);if(e.version!==2||!Number.isSafeInteger(e.generation)||e.generation<1||typeof e.payload!=='string'||encoder.encode(e.payload).length>this.maxBytes||await digest(e.generation+'\n'+e.payload)!==e.sha256)return null;
   const value=JSON.parse(e.payload);if(!this.validate(value))return null;return {i,generation:e.generation,value}
  }catch{return null}
 }
 async latest(){const rows=await Promise.all([this.readSlot(0),this.readSlot(1)]);return rows.filter(Boolean).sort((a,b)=>b.generation-a.generation)[0]??null}
 async load(){return (await this.latest())?.value??null}
 save(value){
  const payload=JSON.stringify(value);if(typeof payload!=='string'||encoder.encode(payload).length>this.maxBytes||!this.validate(JSON.parse(payload)))return Promise.reject(Error('Invalid or oversized save'));
  const work=async()=>{const old=await this.latest(),generation=(old?.generation??0)+1,i=old?1-old.i:0;if(!Number.isSafeInteger(generation))throw Error('Save generation exhausted');
   const e={version:2,generation,payload,sha256:await digest(generation+'\n'+payload)};
   await this.storage.setItem(this.key+'.'+i,JSON.stringify(e));const verified=await this.readSlot(i);if(verified?.generation!==generation)throw Error('Save verification failed');return generation
  };const run=this.queue.then(()=>this.storage.lock?this.storage.lock(this.key,work):work());this.queue=run.catch(()=>{});return run
 }
}
// IndexedDB prevents multi-megabyte storage writes from blocking a render frame.
export function indexedSaveStorage(name='mazat-destruction-v33'){
 let opening;
 const db=()=>opening??=new Promise((resolve,reject)=>{const r=indexedDB.open(name,1);r.onupgradeneeded=()=>r.result.createObjectStore('slots');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('Save database blocked'))});
 const transaction=async(mode,op)=>{const d=await db();return new Promise((resolve,reject)=>{const tx=d.transaction('slots',mode),r=op(tx.objectStore('slots'));tx.oncomplete=()=>resolve(r.result??null);tx.onabort=()=>reject(tx.error??Error('Save transaction aborted'));tx.onerror=()=>reject(tx.error)})};
 const putBatch=async rows=>{const d=await db();return new Promise((resolve,reject)=>{const tx=d.transaction('slots','readwrite'),store=tx.objectStore('slots');for(const [k,v] of rows)store.put(v,k);tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error??Error('Save transaction aborted'));tx.onerror=()=>reject(tx.error)})};
 return {putBatch,lock:(key,fn)=>globalThis.navigator?.locks?navigator.locks.request(name+':'+key,fn):fn(),getItem:k=>transaction('readonly',s=>s.get(k)),setItem:(k,v)=>transaction('readwrite',s=>s.put(v,k)),async close(){if(opening)(await opening).close();opening=null}}
}
export const previewArchive=value=>[1,2].includes(value?.version)&&Array.isArray(value.rooms)&&value.rooms.length<=24&&Number.isSafeInteger(value.serial)&&value.serial>=0;
