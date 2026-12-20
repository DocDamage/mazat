import {validateManifest} from '../manifest.js';
export function validateCatalog(json){
 if(json?.version!==1||!Array.isArray(json.creatures)||json.creatures.length>100)throw Error('Invalid creature catalog');
 const seen=new Set();
 for(const r of json.creatures){
  if(typeof r.id!=='string'||!/^[-a-zA-Z0-9_]{1,80}$/.test(r.id)||seen.has(r.id)||typeof r.name!=='string')throw Error('Invalid creature record');
  if(r.glb!==r.id+'/'+r.id+'.glb'||r.manifest!==r.id+'/'+r.id+'.creature.json')throw Error('Unsafe creature catalog path');
  if(!Number.isInteger(r.bytes)||r.bytes<=20||r.bytes>150*1024*1024||!/^[0-9a-f]{64}$/.test(r.sha256))throw Error('Invalid asset size or hash');
  seen.add(r.id);
 }return json.creatures;
}
export async function fetchCreatureCatalog(base=new URL('./library/creatures/',document.baseURI),fetcher=fetch){
 const url=new URL('index.json',base),response=await fetcher(url);
 if(!response.ok)throw Error('Creature catalog not installed');
 return validateCatalog(await response.json());
}
export async function fetchCatalogAsset(record,base=new URL('./library/creatures/',document.baseURI),fetcher=fetch){
 validateCatalog({version:1,creatures:[record]});
 const [g,m]=await Promise.all([fetcher(new URL(record.glb,base)),fetcher(new URL(record.manifest,base))]);
 if(!g.ok||!m.ok)throw Error('Creature asset missing from library');
 const bytes=await g.arrayBuffer();
 if(bytes.byteLength!==record.bytes)throw Error('Wrong asset byte length');
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(n=>n.toString(16).padStart(2,'0')).join('');
 if(hash!==record.sha256)throw Error('Creature hash mismatch');
 const manifest=validateManifest(await m.json());if(manifest.id!==record.id)throw Error('Wrong creature manifest');
 return {bytes,manifest};
}
