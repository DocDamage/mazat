import {spawn} from 'node:child_process';
import {resolve} from 'node:path';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const out=resolve(process.argv[2]||'town-smoke');
const full=process.argv.includes('--full');
const exe=process.env.GODOT||'godot';
function run(bin,args,env={},needle=null){
 return new Promise((done,fail)=>{
  const p=spawn(bin,args,{env:{...process.env,...env},timeout:bin===process.execPath?7200000:300000}),parts=[];
  for(const s of [p.stdout,p.stderr])s.on('data',d=>parts.push(d));
  p.on('error',e=>fail(e.code==='ENOENT'?Error('Cannot start '+bin+'. Set GODOT to the full path of the engine executable.'):e));
  p.on('close',(code,signal)=>{
   const log=Buffer.concat(parts).toString('utf8');
   if(code!==0||/(SCRIPT ERROR:|\bERROR:|FAIL )/.test(log)||needle&&!log.includes(needle)){
    console.error(log);return fail(Error('Verification failed ('+(signal??code)+', seed '+(env.MAZAT_TEST_SEED??'none')+'): '+args.join(' ')));
   }
   console.log(log.trim().slice(-600));done();
  });
 });
}
if(existsSync(out))throw Error('Use a fresh town output directory');
await run(process.execPath,[fileURLToPath(new URL('export-town.mjs',import.meta.url)),
 'niagara_on_the_lake',out,...(process.argv.includes('--district')?['--district']:[]),...(full?[]:['--area','16,1,16,25'])]);
await run(process.execPath,[fileURLToPath(new URL('check-town-assets.mjs',import.meta.url)),out],{},'MAZAT TOWN ASSETS VERIFIED');
const flags=['--headless','--path',out];
await run(exe,[...flags,'--import']);
// Seeds are independent read-only runs of one imported project.
const seeds=[1,12,19,26,57];
await Promise.all([0,1,2].map(async()=>{
 while(seeds.length)await run(exe,[...flags,'--script','addons/mazat_structures/verify_town.gd'],
  {MAZAT_TEST_SEED:String(seeds.shift())},'MAZAT TOWN VERIFIED 31 checks');
}));
