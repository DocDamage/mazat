import {mkdir,readFile,writeFile,rename,stat,mkdtemp,readdir,appendFile} from 'node:fs/promises';
import {resolve,dirname,join,basename,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {validateBytes} from 'gltf-validator';
import {sha256} from '../../src/kinds/structure/hash.js';
import {analyze} from '../../src/kinds/structure/production/architecture/skin/analyze.js';
import {proposal,preserving,furnishing,detailing,generate} from '../../src/kinds/structure/production/architecture/skin/generator.js';
import {openingOverlay} from '../../src/kinds/structure/production/architecture/skin/openings.js';
import {overlaySVG} from '../../src/kinds/structure/production/architecture/skin/elevation.js';
import {digest,isId} from '../../src/kinds/structure/production/architecture/skin/contract.js';
import {local,readSource} from './skin-input.mjs';
const repo=fileURLToPath(new URL('../../',import.meta.url));
const json=x=>JSON.stringify(x,null,2)+'\n';
const load=async p=>JSON.parse(await readFile(p,'utf8'));
const exists=async p=>stat(p).then(()=>true,e=>{if(e.code!=='ENOENT')throw e;return false});
async function version(){
 const parts=[process.versions.node];
 async function walk(path){
  if((await stat(path)).isDirectory()){
   for(const f of (await readdir(path)).sort())await walk(join(path,f));
  }else parts.push([relative(repo,path).replaceAll('\\','/'),await sha256(await readFile(path))]);
 }
 for(const f of ['src/kinds/structure','tools/kinds/skin-buildings.mjs','tools/kinds/skin-input.mjs','package-lock.json'])await walk(resolve(repo,f));
 return digest(parts);
}
async function valid(folder,key){
 const r=await load(join(folder,'receipt.json'));
 if(r.key!==key||!Array.isArray(r.files)||!r.files.length||r.check!==await digest(r.files))return false;
 for(const name of ['skin.json','preview.glb','regions.json','manifest.json','skin-binding.json','support.json'])
  if(!r.files.some(row=>row[0]===name))return false;
 for(const [f,hash] of r.files){
  if(await sha256(await readFile(await local(folder,f)))!==hash)return false;
 }
 return true;
}
async function build(base,job,out,compiler){
 const {source,review,dependencies}=job;
 const input=await readSource(await local(base,source));
 if(await digest(input.dependencies)!==await digest(dependencies))throw Error('Source changed. Inspect again.');
 const scan=await analyze(input.bytes);
 if(!isId(review.uid)||!isId(review.region))throw Error('Invalid UID or region');
 const key=await digest({compiler,dependencies,review});
 const dest=join(out,key);
 if(await exists(dest)){
  if(!await valid(dest,key))throw Error('Cache damaged. Quarantine '+dest+' before retrying');
  return {key,status:'reused'};
 }
 const {kit,audit}=await generate(scan,review);
 const temp=await mkdtemp(join(out,'.staging-'));
 const files=[];let warnings=0,bytes=0;
 for(const [name,b] of kit.files){
  if(name.endsWith('.glb')){
   const {issues}=await validateBytes(b,{uri:name,maxIssues:50});
   if(issues.numErrors)throw Error(name+' '+JSON.stringify(issues.messages.slice(0,3)));
   warnings+=issues.numWarnings;
  }
  const path=join(temp,name);
  await mkdir(dirname(path),{recursive:true});
  await writeFile(path,b,{flag:'wx'});bytes+=b.length;
  files.push([name,await sha256(b)]);
 }
 await writeFile(join(temp,'receipt.json'),json({key,compiler,dependencies,bytes,warnings,files,check:await digest(files)}),{flag:'wx'});
 await rename(temp,dest);
 return {key,status:'built',bytes,warnings,triangles:audit.triangles,modules:audit.modules};
}
export async function batch(path,out){
 const {version:v,jobs}=await load(path);
 if(v!==1||!Array.isArray(jobs)||!jobs.length)throw Error('Expected v1 jobs array');
 const seen=new Set(),compiler=await version(),rows=[];
 await mkdir(out,{recursive:true});
 const log=join(out,'run-'+randomUUID()+'.jsonl');
 for(const [i,job] of jobs.entries()){
  const started=performance.now(),uid=job?.review?.uid,region=job?.review?.region;
  let result;
  try{
   const id=uid+'/'+region;
   if(seen.has(id))throw Error('Duplicate building and profile');
   seen.add(id);
   result=await build(dirname(path),job,out,compiler);
  }catch(e){result={status:'failed',message:e.message}}
  const row={i,uid,region,...result,ms:Math.round(performance.now()-started),rss:process.memoryUsage().rss};
  rows.push(row);await appendFile(log,JSON.stringify(row)+'\n');
  console.log(JSON.stringify(row));
 }
 return rows;
}
// Draw traced against approved openings and print the revision to sign.
export async function overlays(path,out){
 const {version:v,jobs}=await load(path);
 if(v!==1||!Array.isArray(jobs))throw Error('Expected v1 jobs array');
 const kept=jobs.filter(j=>j.review?.openings!==undefined),rows=[];
 if(!kept.length)throw Error('No job keeps its source openings. Inspect with --keep-openings');
 await mkdir(out);
 for(const {source,dependencies,review} of kept){
  if(!isId(review.uid)||!isId(review.region))throw Error('Invalid UID or region');
  const input=await readSource(await local(dirname(path),source));
  if(await digest(input.dependencies)!==await digest(dependencies))throw Error('Source changed. Inspect again.');
  const overlay=await openingOverlay(await analyze(input.bytes),review),name=review.uid+'-'+review.region;
  await writeFile(join(out,name+'.svg'),overlaySVG(review,overlay),{flag:'wx'});
  await writeFile(join(out,name+'.json'),json(overlay),{flag:'wx'});
  rows.push({uid:review.uid,region:review.region,revision:overlay.revision,signed:review.openingOverlay===overlay.revision});
  console.log(JSON.stringify(rows.at(-1)));
 }
 return rows;
}
// Copy a plan with a suggested use for every room. The copy needs approval.
export async function rooms(path,out){
 const plan=await load(path),jobs=[];
 if(plan.version!==1||!Array.isArray(plan.jobs))throw Error('Expected v1 jobs array');
 if(dirname(path)!==dirname(out))throw Error('Keep both plans in one folder so that source paths stay valid');
 for(const job of plan.jobs){
  const input=await readSource(await local(dirname(path),job.source));
  if(await digest(input.dependencies)!==await digest(job.dependencies))throw Error('Source changed. Inspect again.');
  const review=furnishing(await analyze(input.bytes),job.review);
  jobs.push({...job,review});console.log(review.uid,review.region,review.rooms.map(r=>r.id).join(', '));
 }
 await writeFile(out,json({...plan,jobs}),{flag:'wx'});
 return jobs;
}
// Copy a plan with regional ornament. The copy needs approval.
export async function details(path,out){
 const plan=await load(path),jobs=[];
 if(plan.version!==1||!Array.isArray(plan.jobs))throw Error('Expected v1 jobs array');
 if(dirname(path)!==dirname(out))throw Error('Keep both plans in one folder so that source paths stay valid');
 for(const job of plan.jobs){
  const input=await readSource(await local(dirname(path),job.source));
  if(await digest(input.dependencies)!==await digest(job.dependencies))throw Error('Source changed. Inspect again.');
  const {review,groups,suppressed,unavailable}=detailing(await analyze(input.bytes),job.review);
  jobs.push({...job,review});console.log(JSON.stringify({uid:review.uid,region:review.region,groups,suppressed,unavailable}));
 }
 await writeFile(out,json({...plan,jobs}),{flag:'wx'});
 return jobs;
}
async function main(args){
 const keep=args.includes('--keep-openings'),[mode,path,out,uid,...regions]=args.filter(a=>a!=='--keep-openings');
 if(!path||!out)throw Error('inspect SOURCE PLAN UID REGION... [--keep-openings] | scan FOLDER PLAN REGION... [--keep-openings] | overlay PLAN FOLDER | rooms PLAN NEWPLAN | details PLAN NEWPLAN | build PLAN OUTPUT');
 if(mode==='rooms'){await rooms(resolve(path),resolve(out));return}
 if(mode==='details'){await details(resolve(path),resolve(out));return}
 if(mode==='overlay'){await overlays(resolve(path),resolve(out));return}
 if(mode==='build'){
  if((await batch(resolve(path),resolve(out))).some(r=>r.status==='failed'))process.exitCode=1;
  return;
 }
 const multi=mode==='scan';
 if(!multi&&mode!=='inspect')throw Error('Choose inspect, scan, overlay, rooms, details or build');
 if(multi)regions.unshift(uid);
 if(!regions.length)throw Error('At least one profile required');
 const sources=multi?(await readdir(path)).filter(n=>/\.gl(b|tf)$/i.test(n)).sort().map(f=>join(path,f)):[path];
 if(!sources.length)throw Error('No models');
 const jobs=[],failures=[],base=dirname(resolve(out));
 for(const p of sources){
  const source=relative(base,resolve(p)).replaceAll('\\','/');
  try{
   const {bytes,dependencies}=await readSource(await local(base,source));
   const scan=await analyze(bytes);
   const id=multi?'b_'+(await digest(source)).slice(0,24):uid;
   for(const name of regions){
    let review=proposal(scan,id,name);
    if(keep&&review.outline)review=preserving(scan,review);
    jobs.push({source,dependencies,review,findings:{bounds:scan.bounds,notes:scan.notes,fit:scan.measured,
     confidence:scan.confidence,planes:scan.planes,triangles:scan.triangles}});
   }
  }catch(e){failures.push({source,message:e.message})}
 }
 await writeFile(out,json({version:1,jobs,failures}),{flag:'wx'});
 console.log(basename(out),jobs.length,'jobs',failures);
 if(failures.length)process.exitCode=1;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await main(process.argv.slice(2));
