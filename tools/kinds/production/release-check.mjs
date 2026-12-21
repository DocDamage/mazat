import {spawnSync} from 'node:child_process';
import {writeFileSync,renameSync} from 'node:fs';
const npm=process.platform==='win32'?'npm.cmd':'npm';
const commands=[[npm,['ci']],[npm,['test']],[npm,['run','build']],[process.execPath,['tools/kinds/production/audit-dependencies.mjs']],[process.execPath,['tools/kinds/production/benchmark-physics.mjs']]];
if(process.argv.includes('--stress'))for(const profile of ['desktop','integrated'])commands.push([process.execPath,['tools/kinds/production/benchmark-endurance.mjs',profile,'3600']]);
const results=[];for(const [cmd,args] of commands){const start=Date.now(),r=spawnSync(cmd,args,{stdio:'inherit',shell:process.platform==='win32'&&cmd===npm,timeout:30*60*1000});results.push({command:[cmd,...args],status:r.status,signal:r.signal,error:r.error?.message??null,elapsedMs:Date.now()-start});if(r.status!==0)break}
const report={version:2,results,hardwareCertification:false,hostGates:['physical GPU and rendered FPS','native/browser scenario-level parity','Unity/Unreal compilation','host world and network integration']};
writeFileSync('mazat-release-check.json.tmp',JSON.stringify(report,null,2)+'\n');renameSync('mazat-release-check.json.tmp','mazat-release-check.json');if(results.length!==commands.length||results.some(r=>r.status!==0))process.exitCode=1
