import {ComputeDevice} from '../../src/creatures/gpu/device.js';
import {runComputeChecks} from './gpu-qa-fixtures.mjs';
import {runCreatureGpuChecks} from './gpu-creature-checks.mjs';
const ui=document.querySelector('#result'),button=document.querySelector('#run'),params=new URLSearchParams(location.search);
async function run(){
 button.disabled=true;let compute=null;const out={pass:false,secureContext:isSecureContext};
 try{
  ui.textContent='Initializing GPU and compiling WGSL…';
  compute=await ComputeDevice.create({timeoutMs:10000,dispatchTimeoutMs:2000});
  if(!compute)throw Error('WebGPU unavailable, device request failed or shader compilation failed. Inspect browser GPU diagnostics; CPU fallback remains available.');
  out.adapter=compute.adapterInfo;out.fixtures=await runComputeChecks(compute);
  if(params.get('creatures')==='1'){
   const root=new URL(params.get('root')??'../../proxy-creatures/',location.href);
   const fetchFile=async name=>{const r=await fetch(new URL(name,root));if(!r.ok)throw Error('Asset HTTP '+r.status+': '+name);return r};
   out.creatures=await runCreatureGpuChecks({compute,frames:Math.max(1,Math.min(600,Number(params.get('frames')??60))),load:async id=>({bytes:await (await fetchFile(id+'/'+id+'.glb')).arrayBuffer(),manifest:await (await fetchFile(id+'/'+id+'.creature.json')).json()}),onProgress:(i,n)=>ui.textContent='Creature QA: '+i+'/'+n});
  }
  out.compute=compute.stats;out.pass=true;
 }catch(e){out.error=String(e.stack??e)}finally{
  compute?.close();window.MAZAT_GPU_RESULT=out;ui.textContent=JSON.stringify(out,null,2);button.disabled=false;
 }
}
button.addEventListener('click',run);if(params.get('autorun')==='1')void run();
