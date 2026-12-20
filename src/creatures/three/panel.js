import {ATTACKS} from '../mounted-combat/catalog.js';
import {fetchCreatureCatalog,fetchCatalogAsset} from './catalog.js';
import {fetchStructureLibrary} from '../../kinds/structure/mixed-scene.js';
import {blank,STATES} from '../../kinds/structure/schema.js';
// Standalone controls integrated into MAZAT's existing animation panel.
export function creaturePanel(el,runtime,frameCreature){
 const box=document.createElement('fieldset');box.className='creature-controls';
 const legend=document.createElement('legend');legend.textContent='Creature preview';box.append(legend);
 const arenaLink=document.createElement('a');arenaLink.href='./arena.html';arenaLink.textContent='Open crowd arena';box.append(arenaLink);
 const output=document.createElement('output');output.setAttribute('aria-live','polite');
 function label(text,node){const l=document.createElement('label');l.textContent=text+' ';l.append(node);box.append(l);return node}
 function file(text,accept){const n=document.createElement('input');n.type='file';n.accept=accept;return label(text,n)}
 function button(text,handler){const n=document.createElement('button');n.type='button';n.textContent=text;n.addEventListener('click',()=>{try{const result=handler();if(result===false)output.textContent=text+' unavailable in this state';else output.textContent=JSON.stringify(runtime.status(),null,1)}catch(e){output.textContent=e.message}});box.append(n);return n}
 const builtin=document.createElement('select');label('Creature library',builtin);
 const option=(select,value,text)=>{const o=document.createElement('option');o.value=value;o.textContent=text;select.append(o)};
 option(builtin,'','Select a creature');
 const catalogLoad=document.createElement('button');catalogLoad.type='button';catalogLoad.textContent='Load library creature';catalogLoad.disabled=true;box.append(catalogLoad);
 const clips=document.createElement('select');label('Animation audition',clips);
 const updateClips=()=>{clips.replaceChildren();option(clips,'','Live movement');for(const name of Object.keys(runtime.asset?.clips??{}))option(clips,name,name)};
 updateClips();clips.onchange=()=>{if(!runtime.previewClip(clips.value||null)){clips.value='';output.textContent='Reset rider before auditioning animations.'}};
 let catalog=[];
 fetchCreatureCatalog().then(records=>{if(!box.isConnected)return;catalog=records;for(const r of records)option(builtin,r.id,r.name);catalogLoad.disabled=false}).catch(()=>{if(box.isConnected)output.textContent='Built-in creature library not installed. Use local GLB and manifest.'});
 catalogLoad.onclick=async()=>{const record=catalog.find(r=>r.id===builtin.value);if(!record)return;catalogLoad.disabled=true;try{const {bytes,manifest}=await fetchCatalogAsset(record);if(await runtime.load(bytes,manifest)){updateClips();frameCreature();output.textContent='Creature loaded.'}}catch(e){output.textContent=e.message}finally{catalogLoad.disabled=false}};
 const glb=file('Creature GLB','.glb'),manifest=file('Creature manifest','.json');
 const load=document.createElement('button');load.type='button';load.textContent='Load creature';box.append(load);
 load.onclick=async()=>{
   if(!glb.files[0]||!manifest.files[0]){output.textContent='Choose both files';return}
   load.disabled=true;
   try{
     if(manifest.files[0].size>1024*1024||glb.files[0].size>150*1024*1024)throw Error('File too large');
     if(await runtime.load(await glb.files[0].arrayBuffer(),JSON.parse(await manifest.files[0].text()))){updateClips();frameCreature();output.textContent='Creature loaded. Resume animation to run preview.'}
   }catch(e){output.textContent=e.message}finally{load.disabled=false}
 };
 function slider(text,key,min,max,step){
   const n=document.createElement('input');n.type='range';n.min=min;n.max=max;n.step=step;n.value=runtime.input[key]??0;
   n.oninput=()=>runtime.setInput({[key]:Number(n.value)});label(text,n);
 }
 slider('Throttle','throttle',0,1,.05);slider('Turn','turn',-1,1,.05);slider('Pitch','pitch',-1,1,.05);
 const run=document.createElement('input');run.type='checkbox';run.checked=runtime.input.run;run.onchange=()=>runtime.setInput({run:run.checked});label('Run',run);
 const water=document.createElement('input');water.type='checkbox';water.checked=runtime.world.waterHeight([0,0,0])!==null;water.onchange=()=>runtime.setWater(water.checked);label('Water arena',water);button('Deep water arena',()=>{runtime.setWater(true,12);water.checked=true});
 for(const [title,cmd] of [['Jump','jump'],['Take off','takeoff'],['Land','land']])button(title,()=>runtime.command(cmd));
 for(const [title,cmd] of [['Roll left','rollLeft'],['Roll right','rollRight'],['Loop','loop']])button(title,()=>runtime.command('maneuver',cmd));
 const follow=document.createElement('input');follow.type='checkbox';follow.checked=runtime.follow;follow.onchange=()=>runtime.setFollow(follow.checked);label('Pet follow',follow);
 button('Add creature target',()=>runtime.addTarget());button('Add rider target',()=>runtime.addTarget('rider'));button('Add moving target',()=>runtime.addTarget('moving'));button('Clear targets',()=>runtime.clearTargets());
 const attackSelect=document.createElement('select');label('Mounted combat',attackSelect);
 for(const [id,spec] of Object.entries(ATTACKS))option(attackSelect,id,(spec.combo?'Combo: ':'')+id.replace(/([A-Z])/g,' $1'));
 button('Execute / queue attack',()=>runtime.attack(attackSelect.value));
 button('Guard',()=>runtime.attack(runtime.controller?.state.mode==='swim'?'waterGuard':'guard'));
 button('Parry',()=>runtime.attack('parry'));
 button('Fit mount to avatar',()=>runtime.fitMount());button('Jump rider',()=>runtime.jumpRider());button('Mount / catch',()=>runtime.mount());button('Mount / catch left',()=>runtime.mount('L'));button('Mount / catch right',()=>runtime.mount('R'));button('Dismount',()=>runtime.dismount());button('Reset rider',()=>runtime.resetRider());
 // Shared scene controls use the same preview/physics clock as the avatar.
 const structureFile=file('Structure project','.structure.json,application/json'),offset=document.createElement('input');
 offset.type='number';offset.value=6;offset.min=-100;offset.max=100;offset.step=.5;label('Structure X offset (m)',offset);
 const pieceSelect=document.createElement('select'),stateSelect=document.createElement('select');label('Structure instance',pieceSelect);label('Structure state',stateSelect);
 for(const state of STATES)option(stateSelect,state,state);
 const refreshPieces=()=>{pieceSelect.replaceChildren();for(const p of runtime.structures.status()?.pieces??[])option(pieceSelect,p.id,p.id+' · '+p.state)};
 refreshPieces();
 const loadScene=document.createElement('button');loadScene.type='button';loadScene.textContent='Load structure into arena';box.append(loadScene);
 loadScene.onclick=async()=>{loadScene.disabled=true;
  try{const {index,load}=await fetchStructureLibrary();const f=structureFile.files[0];if(f&&f.size>1000000)throw Error('Structure project too large');
   const project=f?JSON.parse((await f.text()).replace(/^\uFEFF/,'')):blank(index);
   if(await runtime.loadStructure(project,index,load,{offset:[Number(offset.value),0,0]})){refreshPieces();frameCreature();output.textContent='Structure loaded into shared arena. Select an instance to change its state.'}
  }catch(e){output.textContent=e.message}finally{loadScene.disabled=false}
 };
 button('Apply structure state',()=>{const result=runtime.setStructureState(pieceSelect.value,stateSelect.value);refreshPieces();return result});
 button('Remove structure',()=>{runtime.clearStructure();refreshPieces()});
 const collision=document.createElement('input');collision.type='checkbox';collision.checked=runtime.collision.enabled;collision.onchange=()=>runtime.collision.setEnabled(collision.checked);label('Equipment collision / deformation',collision);
 label('Physics test',document.createElement('span'));
 button('Rider fall / unseat',()=>runtime.triggerFall('rider'));
 button('Creature crash',()=>runtime.triggerFall('creature'));
 button('Recover rider',()=>runtime.recoverFall('rider'));button('Recover creature',()=>runtime.recoverFall('creature'));
 button('Heal rider (test)',()=>runtime.healPhysics('rider'));button('Heal creature (test)',()=>runtime.healPhysics('creature'));
 button('Frame creature',frameCreature);button('Refresh diagnostics',()=>runtime.status());button('Remove creature',()=>{runtime.clear();updateClips()});
 box.append(output);el.append(box);
}
