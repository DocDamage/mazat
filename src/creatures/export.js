import {validateManifest} from './manifest.js';
export async function exportCreatureManifest({manifest,glb,rider=null,interaction=null}){
 const valid=validateManifest(manifest);
 const hash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
 const bytes=glb instanceof Uint8Array?glb:new Uint8Array(glb);
 if(bytes.length<20||new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint32(0,true)!==0x46546c67)throw Error('Expected GLB');
 const files={'creature.glb':bytes};
 if(rider)files['rider.vrm']=rider instanceof Uint8Array?rider:new Uint8Array(rider);
 if(interaction)files['interaction.json']=new TextEncoder().encode(JSON.stringify(interaction,null,2));
 const index={version:1,axes:{up:'+Y',forward:'+Z',units:'meters'},creature:valid,files:{}};
 for(const [name,data]of Object.entries(files))index.files[name]={sha256:await hash(data),bytes:data.length};
 files['manifest.json']=new TextEncoder().encode(JSON.stringify(index,null,2));return files;
}
