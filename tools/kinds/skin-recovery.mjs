// Interrupt just the child this command starts, never an existing batch.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';
import {dirname,resolve,join} from 'node:path';
import {mkdir,readFile,writeFile,readdir} from 'node:fs/promises';
import {readSource,local} from './skin-input.mjs';
import {batch} from './skin-buildings.mjs';
const [planName,dirName]=process.argv.slice(2);
if(!planName||!dirName)throw Error('skin-recovery.mjs REVIEWED_PLAN NEW_OUTPUT');
const plan=resolve(planName),out=resolve(dirName),cache=join(out,'resumed'),clean=join(out,'independent');
const initial=await readFile(plan,'utf8'),data=JSON.parse(initial);
assert.equal(data.version,1);
assert(!(data.failures?.length),'Resolve every intake failure on a separate copy of the review plan');
assert(Array.isArray(data.jobs)&&data.jobs.length>=2,'At least two approved jobs required');
const pairs=new Set(),sources=new Set();
async function verifyInputs(){
 assert.equal(await readFile(plan,'utf8'),initial,'Plan changed');
 for(const j of data.jobs){
  assert.equal(j.review.approved,true);
  assert.equal(j.review.openings===undefined?j.review.replaceOpenings:j.review.preserveOpenings,true);
  const path=await local(dirname(plan),j.source);
  assert.deepEqual((await readSource(path)).dependencies,j.dependencies,'Changed input '+j.source);
  sources.add(path);
 }
}
for(const j of data.jobs){
 const id=j.review.uid+'/'+j.review.region;
 assert(!pairs.has(id),'Duplicate job '+id);
 pairs.add(id);
}
await verifyInputs();
await mkdir(out);
const runner=fileURLToPath(new URL('skin-buildings.mjs',import.meta.url));
const child=spawn(process.execPath,[runner,'build',plan,cache],{stdio:['ignore','pipe','inherit']});
const result=new Promise((ok,fail)=>{
 child.once('error',fail);
 child.once('close',(code,signal)=>ok({code,signal}));
});
let interrupted=false,first;
const lines=createInterface({input:child.stdout});
for await(const line of lines){
 if(interrupted)continue;
 try{first=JSON.parse(line)}catch{continue}
 if(first.status==='built')interrupted=child.kill('SIGKILL');
}
const exit=await result;
assert(interrupted&&exit.code!==0,'No controlled interruption observed');
await verifyInputs();
const resumed=await batch(plan,cache);
assert.equal(resumed[0].key,first.key);
assert.equal(resumed[0].status,'reused');
assert(resumed.some(r=>r.status==='built'),'Need a longer plan to prove unfinished work');
assert(resumed.every(r=>['reused','built'].includes(r.status)));
const replay=await batch(plan,cache);
assert(replay.every(r=>r.status==='reused'));
const rebuilt=await batch(plan,clean);
assert(rebuilt.every(r=>r.status==='built'));
const keys=rows=>rows.map(r=>r.key);
assert.deepEqual(keys(replay),keys(resumed));
assert.deepEqual(keys(rebuilt),keys(resumed));
assert.equal(new Set(keys(resumed)).size,resumed.length);
for(const key of keys(resumed)){
 const receipt=async root=>JSON.parse(await readFile(join(root,key,'receipt.json'),'utf8'));
 const a=await receipt(cache),b=await receipt(clean);
 assert.deepEqual(a,b,'Nondeterministic output '+key);
 assert.equal(a.warnings,0,'Review GLB warnings for '+key);
}
await verifyInputs();
const folders=(await readdir(cache,{withFileTypes:true})).filter(d=>d.isDirectory());
assert.equal(folders.filter(d=>/^[a-f0-9]{64}$/.test(d.name)).length,resumed.length);
const report={jobs:resumed.length,sources:sources.size,exit,verifiedFirst:first.key,
 resumed:resumed.filter(r=>r.status==='reused').length,replayed:replay.length,
 independent:rebuilt.length,staging:folders.filter(d=>d.name.startsWith('.staging-')).map(d=>d.name),
 peakSampledRSS:Math.max(...resumed.concat(replay,rebuilt).map(r=>r.rss))};
await writeFile(join(out,'recovery.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log('MAZAT RECOVERY VERIFIED',report);
