import {readFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
const root=resolve(process.argv[2]??'.'),lock=JSON.parse(await readFile(join(root,'package-lock.json'),'utf8'));
const rows=[];for(const [path,p] of Object.entries(lock.packages??{})){
 if(!path.startsWith('node_modules/'))continue;
 let installed=null;try{installed=JSON.parse(await readFile(join(root,path,'package.json'),'utf8'))}catch{}
 const license=installed?.license??p.license??null;
 rows.push({path,version:p.version,installed:installed?.version??null,license,optional:!!p.optional,integrity:!!p.integrity,versionMatch:installed?installed.version===p.version:null})
}
console.log(JSON.stringify({scope:'Local lockfile and installed package license metadata; not a vulnerability scan or legal clearance',packages:rows.length,missingLicense:rows.filter(r=>!r.license).map(r=>r.path),versionMismatches:rows.filter(r=>r.versionMatch===false).map(r=>r.path),rows},null,2));
if(rows.some(r=>r.versionMatch===false))process.exitCode=1;
