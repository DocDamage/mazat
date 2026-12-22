import {z} from 'zod';
import {readFile,writeFile,link,unlink} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {digest} from '../../src/kinds/structure/production/architecture/skin/contract.js';
const id=z.string().regex(/^[A-Za-z0-9_-]{1,80}$/),positive=z.number().positive().max(1000);
const coord=z.number().min(-10000).max(10000),point=z.tuple([coord,coord,coord]);
const box={center:point,size:z.tuple([positive,positive,positive])};
const quat=z.tuple([coord,coord,coord,coord]).refine(q=>Math.abs(Math.hypot(...q)-1)<1e-5);
const trigger=z.discriminatedUnion('type',[
 z.strictObject({type:z.literal('MANUAL')}),
 z.strictObject({type:z.literal('PROXIMITY'),radius:positive}),
 z.strictObject({type:z.literal('RAYCAST'),distance:positive}),
 z.strictObject({type:z.literal('BOX'),...box}),
 z.strictObject({type:z.literal('ORIENTED_BOX'),...box,rotation:quat})
]);
const record=z.strictObject({id,object:id,logical:z.string().min(1).max(180),prompt:z.string().max(160),
 trigger,states:z.array(id).min(1).max(32),initial:id,
 actions:z.array(z.strictObject({id,kind:z.enum(['toggle','event']),event:id.optional()})).min(1).max(64),
 transitions:z.array(z.strictObject({from:id,to:id,input:id,action:id})).min(1).max(256)});
function unique(items){
 const keys=new Set(items);
 if(keys.size!==items.length)throw Error('Duplicate ID or transition');
 return keys;
}
export function verifyInteractions(input,binding){
 const doc=z.strictObject({version:z.literal(2),revision:z.string().regex(/^[a-f0-9]{64}$/),
  records:z.array(record).max(2000)}).parse(input);
 if(binding.kind!=='mazat-skin-binding'||binding.version!==1||doc.revision!==binding.revision)throw Error('Stale interaction binding');
 const refs=unique(binding.pieces.map(r=>r.logical)),doors=unique(binding.actions.filter(r=>r.action==='toggle').map(r=>r.logical));
 unique(doc.records.map(r=>r.id));unique(doc.records.map(r=>r.object));
 for(const r of doc.records){
  if(!refs.has(r.logical))throw Error('Missing piece '+r.logical);
  const states=unique(r.states),actions=unique(r.actions.map(a=>a.id));
  unique(r.transitions.map(t=>t.from+'/'+t.input));
  if(!states.has(r.initial))throw Error('Missing initial state');
  for(const a of r.actions){
   if(a.kind==='toggle'&&(!doors.has(r.logical)||a.event)||a.kind==='event'&&!a.event)throw Error('Invalid action target');
  }
  for(const t of r.transitions)if(!states.has(t.from)||!states.has(t.to)||!actions.has(t.action))throw Error('Missing transition reference');
  const reachable=new Set([r.initial]);
  for(const state of reachable)for(const t of r.transitions)if(t.from===state)reachable.add(t.to);
  if(reachable.size!==states.size)throw Error('Unreachable state');
 }
 return doc;
}
export function nextAction(doc,id,state,input){
 const r=doc.records.find(r=>r.id===id);
 const t=r?.transitions.find(t=>t.from===state&&t.input===input);
 if(!t)return null;
 return {logical:r.logical,to:t.to,action:r.actions.find(a=>a.id===t.action)};
}
async function publish([folder,draft,out]){
 const read=async p=>JSON.parse(await readFile(p,'utf8'));
 const binding=await read(join(folder,'skin-binding.json'));
 if(binding.revision!==await digest(await read(join(folder,'regions.json'))))throw Error('Regions changed');
 const valid=verifyInteractions(await read(draft),binding);
 const tmp=out+'.'+randomUUID()+'.tmp';
 await writeFile(tmp,JSON.stringify(valid,null,2),{flag:'wx'});
 try{await link(tmp,out)}finally{await unlink(tmp)}
 console.log('Committed interactions',valid.records.length);
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await publish(process.argv.slice(2));
