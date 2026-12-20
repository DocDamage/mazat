import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {runCreatureGpuChecks} from './gpu-creature-checks.mjs';
const {SoftwareCompute}=await import('../tests/gpu-emulator.js').catch(()=>import('../test-creature-kit/gpu-emulator.js'));
const root=resolve(process.argv[2]??'proxy-creatures'),frames=Number(process.argv[3]??60);
const result=await runCreatureGpuChecks({compute:new SoftwareCompute(),frames,load:async id=>({bytes:await readFile(resolve(root,id,id+'.glb')),manifest:JSON.parse(await readFile(resolve(root,id,id+'.creature.json'),'utf8'))}),onProgress:(step,total)=>console.error('software GPU protocol',step,'/',total)});
console.log(JSON.stringify({implementation:'software GPU protocol emulator, NOT GPU timings',...result},null,2));
