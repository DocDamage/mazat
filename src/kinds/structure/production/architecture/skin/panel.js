import {profileIds} from './profiles.js';
import {analyze} from './analyze.js';
import {proposal,preserving,furnishing,generate} from './generator.js';
import {openingOverlay} from './openings.js';
import {overlaySVG} from './elevation.js';
import {LIMIT} from './scene.js';

// A draft lives outside the active composition until Add succeeds.
export function mountSkinPanel(root,{button,field,report,preview,downloadKit,add}){
 const file=document.createElement('input'),editor=document.createElement('textarea'),evidence=document.createElement('pre');
 file.type='file';file.accept='.glb';file.setAttribute('aria-label','Building GLB');
 editor.rows=14;editor.style.width='100%';editor.setAttribute('aria-label','Editable reconstruction review JSON');
 evidence.style.cssText='white-space:pre-wrap;max-height:11rem;overflow:auto';
 root.append(file);
 const region=field('Reconstruction profile',profileIds.map(id=>[id,id.replaceAll('_',' ')]));
 const drawing=document.createElement('div');drawing.style.cssText='background:#fff;max-height:24rem;overflow:auto';
 root.append(evidence,editor,drawing);
 let scan=null,serial=0;
 file.onchange=async()=>{
  const n=++serial;
  scan=null;editor.value='';evidence.textContent='';drawing.replaceChildren();
  try{
   const f=file.files[0];if(!f)return;
   if(f.size>LIMIT)throw Error('GLB exceeds 64 MiB');
   const data=await analyze(new Uint8Array(await f.arrayBuffer()));
   if(serial!==n)return;
   scan=data;
   const uid='b_'+crypto.randomUUID().replaceAll('-','');
   editor.value=JSON.stringify(proposal(scan,uid,region.value),null,2);
   evidence.textContent=JSON.stringify({notes:scan.notes,fit:scan.measured,planes:scan.planes},null,2);
   report('Review the outline, entrance edge, storeys and rights. Enable approved and replaceOpenings to reconstruct.');
  }catch(e){if(serial===n)report(e.message)}
 };
 region.onchange=()=>{
  if(!scan)return;
  try{
   const draft=JSON.parse(editor.value);
   editor.value=JSON.stringify({...draft,region:region.value,approved:false},null,2);
  }catch(e){report(e.message)}
 };
 button('Toggle painted finish and reset approval',()=>{
  try{
   if(!scan)throw Error('Select a building GLB first');
   const draft=JSON.parse(editor.value);
   if(draft.artPass)delete draft.artPass;
   else draft.artPass='painted-v1';
   draft.approved=false;
   editor.value=JSON.stringify(draft,null,2);
   report(draft.artPass?'Review the revised openings and porch before approval. Painted kits require ZIP export.':'Standard finish selected. Review before approval.');
  }catch(e){report(e.message)}
 });
 const read=async()=>{
  if(!scan)throw Error('Select a building GLB first');
  const n=serial,text=editor.value,draft=JSON.parse(text);
  if(draft.region!==region.value)throw Error('Match the profile selector and the review');
  const r=await generate(scan,draft);
  if(n!==serial||text!==editor.value)throw Error('Review changed during compilation');
  return r;
 };
 const draft=()=>{if(!scan)throw Error('Select a building GLB first');return JSON.parse(editor.value)};
 button('Keep source openings',async()=>{
  const next=preserving(scan,draft());
  editor.value=JSON.stringify(next,null,2);drawing.replaceChildren();
  report(next.openings.length+' openings traced. Correct them, then compare them with the source.');
 });
 button('Compare openings with source',async()=>{
  const n=serial,text=editor.value,review=draft();
  if(review.openings===undefined)throw Error('Choose Keep source openings first');
  const overlay=await openingOverlay(scan,review);
  if(n!==serial||text!==editor.value)throw Error('Review changed during comparison');
  drawing.innerHTML=overlaySVG(review,overlay);
  report('Dashed is traced and solid is approved. To accept, set preserveOpenings and approved to true and openingOverlay to '+overlay.revision);
 });
 button('Draft room uses',async()=>{
  const next=furnishing(scan,draft());
  editor.value=JSON.stringify(next,null,2);
  report(next.rooms.length+' rooms found. Correct each use, then set approved to true.');
 });
 button('Preview reconstructed building',async()=>{
  const {kit}=await read();kit.skinPreview=true;await preview(kit);
 });
 button('Add reviewed building at cursor',async()=>add((await read()).entry));
 button('Export reviewed building kit',async()=>downloadKit((await read()).kit,'zip'));
}
