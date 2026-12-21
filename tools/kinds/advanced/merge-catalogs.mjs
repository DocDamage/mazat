import {readFile,mkdir,writeFile,readdir,lstat,copyFile,rm} from 'node:fs/promises';
import {constants} from 'node:fs';
import {resolve,join,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {randomUUID} from 'node:crypto';
import {validateIndex} from '../../../src/kinds/structure/schema.js';
import {readStatic} from '../../../src/kinds/structure/glb.js';
import {sha256} from '../../../src/kinds/structure/hash.js';
async function readLibrary(dir){
 if(!(await lstat(dir)).isDirectory()||(await lstat(join(dir,'index.json'))).isSymbolicLink())throw Error('Invalid or linked catalog');
 const index=validateIndex(JSON.parse(await readFile(join(dir,'index.json'),'utf8'))),files=new Map();
 for(const [id,k] of Object.entries(index.kits)){
  const {revision,...rest}=k;if(await sha256(new TextEncoder().encode(JSON.stringify(rest)))!==revision)throw Error('Revision mismatch '+id);
  for(const p of Object.values(k.pieces))for(const s of Object.values(p.states)){
   if(files.has(s.file)){if(files.get(s.file).length!==s.bytes)throw Error('Conflicting state length');continue}
   const src=join(dir,s.file);if(!(await lstat(src)).isFile())throw Error('Linked/nonregular state');
   const bytes=await readFile(src);if(bytes.length!==s.bytes||await sha256(bytes)!==s.sha256)throw Error('State hash mismatch');readStatic(bytes);files.set(s.file,bytes)
  }
 }
 if((await readdir(dir)).some(name=>name!=='index.json'&&!files.has(name)))throw Error('Unreferenced source catalog file');
 return {index,files};
}
export async function mergeCatalogs(left,right,destination){
 const a=await readLibrary(resolve(left)),b=await readLibrary(resolve(right)),out=resolve(destination);
 const kits={...a.index.kits};for(const [id,k] of Object.entries(b.index.kits)){if(Object.hasOwn(kits,id)&&JSON.stringify(kits[id])!==JSON.stringify(k))throw Error('Conflicting kit revision '+id);kits[id]=k}
 const index=validateIndex({version:1,kits}),files=new Map([...a.files,...b.files]);
 // Reserve the destination name, stage all bytes in a sibling dir, rename
 // only into our own empty reservation. No in-place library mutation.
 await mkdir(out);const stage=join(dirname(out),'.mazat-merge-'+randomUUID());
 try{
  await mkdir(stage);
  for(const [name,bytes] of files)await writeFile(join(stage,name),bytes,{flag:'wx'});
  await writeFile(join(stage,'index.json'),JSON.stringify(index,null,2)+'\n',{flag:'wx'});
  await readLibrary(stage);
  if((await readdir(out)).length)throw Error('Destination changed during merge');
  // Rename to a reserved empty directory works on POSIX, but Windows may
  // refuse replacing even an empty directory. Publish index last instead.
  for(const name of files.keys())await copyFile(join(stage,name),join(out,name),constants.COPYFILE_EXCL);
  await copyFile(join(stage,'index.json'),join(out,'index.json'),constants.COPYFILE_EXCL);await rm(stage,{recursive:true});return {kits:Object.keys(kits),states:files.size,output:out};
 }catch(e){await rm(stage,{recursive:true,force:true});throw Error('Merge failed; inspect/remove NEW incomplete output only: '+out,{cause:e})}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const [a,b,out]=process.argv.slice(2);if(!a||!b||!out)throw Error('Usage: node merge-catalogs.mjs EXISTING_CATALOG NEW_CATALOG NEW_OUTPUT_DIR');
 console.log(JSON.stringify(await mergeCatalogs(a,b,out),null,2));
}
