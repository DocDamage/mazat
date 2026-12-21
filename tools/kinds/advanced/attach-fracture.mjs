import {readFile,writeFile,mkdir,cp} from 'node:fs/promises';
import {join,resolve,sep} from 'node:path';
import {sha256} from '../../../src/kinds/structure/hash.js';
import {StructuralRuntime} from '../../../src/kinds/structure/advanced/runtime.js';
const [input,out,building,piece]=process.argv.slice(2);
if(!out||!!building!==!!piece)throw Error('BAKE NEW_OUTPUT [EXPORTED_BUILDING PIECE_TYPE]');
const read=async(dir,name)=>JSON.parse(await readFile(join(dir,name)));
const bake=await read(input,'bake.json');
const files=new Map();
for(const spec of [bake.intact,bake.fractured]){
  if(!/^states\/[a-f0-9]{64}\.glb$/.test(spec.path))throw Error('Bad state path');
  const bytes=await readFile(join(input,spec.path));
  if(spec.bytes!==bytes.length||spec.path!=='states/'+spec.sha256+'.glb'||await sha256(bytes)!==spec.sha256)throw Error('Corrupt bake');
  files.set(spec.path,bytes);
}
let m,p;
if(building){
  if((resolve(out)+sep).startsWith(resolve(building)+sep))throw Error('Use a separate output directory');
  m=await read(building,'manifest.json');p=await read(building,'support.json');
  if(!Object.hasOwn(m.assets,piece))throw Error('Unknown piece');
  m.assets[piece].states.fractured=bake.fractured;
}else{
  const revision=bake.intact.sha256;
  m={version:1,kind:'structure',name:'Baked solid',kit:'baked',kitRevision:revision,
    damagedAt:.5,current:{path:'current.glb',sha256:revision,bytes:bake.intact.bytes},
    pieces:[{pieceId:'solid',piece:'solid',state:'intact',maxHealth:120,translation:[0,0,0],rotation:[0,0,0,1]}],
    assets:{solid:{states:{intact:bake.intact,damaged:bake.intact,fractured:bake.fractured}}}};
  p={version:1,kind:'structure-support',kitRevision:revision,manifestSha256:revision,damagedCapacity:.55,
    nodes:[{id:'solid',foundation:true,weight:1,capacity:10,supports:[]}]};
  files.set('current.glb',files.get(bake.intact.path));
}
// Pin every baked revision in the support profile for native save compatibility.
p.fractureHashes={...p.fractureHashes,[piece??'solid']:bake.fractured.sha256};
new StructuralRuntime(m,p);
if(building){
  const counts=await read(building,'triangles.json').catch(e=>{if(e.code!=='ENOENT')throw e});
  if(counts){
    counts.states[piece].fractured=bake.fractured.triangles;
    counts.worstCase=m.pieces.reduce((n,p)=>n+Math.max(...Object.values(counts.states[p.piece])),0);
    if(counts.worstCase>counts.limit)throw Error('Attached bake exceeds building budget');
    files.set('triangles.json',JSON.stringify(counts,null,2));
  }
}
await mkdir(out);
if(building)await cp(building,out,{recursive:true});
await mkdir(join(out,'states'),{recursive:true});
files.set('manifest.json',JSON.stringify(m,null,2));files.set('support.json',JSON.stringify(p,null,2));
for(const [path,data] of files)await writeFile(join(out,path),data);
await cp(new URL('../../../src/integration/godot-structures/',import.meta.url),join(out,'addons/mazat_structures'),{recursive:true});
