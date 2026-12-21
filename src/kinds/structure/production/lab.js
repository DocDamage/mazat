import * as T from 'three';
import {ProductionSession} from './session.js';
import {DestructionAudio} from '../advanced/destruction-audio.js';
import {SaveVault,indexedSaveStorage,previewArchive} from './save-vault.js';
import {RegionStreamer} from './region-streamer.js';
import {AvatarAssetStore,portableState,readPortableState} from './avatar-storage.js';
import {loadHumanoidAvatar} from './avatar.js';
import {PERFORMANCE_PROFILES,performanceProfile} from './performance-profile.js';
import {browserHardware,FrameCapture,probeCompute} from './diagnostics.js';
import {warmShaders} from './render-budget.js';
import {mountUtilityControls} from './utility-controls.js';
import {mountProductionEditor} from './editor.js';
export async function mountDestructionLab({scene,camera,orbit=null,renderer,side,onStatus=()=>{},sourceLoader=null}){
 const hardware=browserHardware(renderer),capture=new FrameCapture();let gpuReport=null;
 let chosen=hardware.recommended;try{chosen=performanceProfile(localStorage.getItem('mazat-performance-profile')??hardware.recommended).id}catch{}
 let s=new ProductionSession(scene,{profile:chosen});let streamer=null,autoStream=false,restoring=false;let disposed=false,selected=null,mode='impact',rain=false,editor=null,audioCtx=null;
 const storage=indexedSaveStorage(),vault=new SaveVault(storage,'preview',{validate:previewArchive}),region=new SaveVault(storage,'room_b',{validate:v=>Array.isArray(v)&&v[0]==='room_b'});
 const avatars=new AvatarAssetStore(storage),avatarLoader=async id=>({...await loadHumanoidAvatar(await avatars.get(id)),assetId:id});
 const basePixelRatio=renderer.getPixelRatio();let renderQuality=-1,firstTick=true,contextLost=false;const started=performance.now();
 const root=document.createElement('section');root.className='mazat-production-lab';
 const heading=document.createElement('h3');heading.textContent='Live destruction lab';root.append(heading);
 const perfLabel=document.createElement('label');perfLabel.textContent='Performance profile (next lab launch) ';const perfSelect=document.createElement('select');
 for(const id of Object.keys(PERFORMANCE_PROFILES)){const option=document.createElement('option');option.value=id;option.textContent=id;perfSelect.append(option)}perfSelect.value=chosen;perfSelect.onchange=()=>{try{localStorage.setItem('mazat-performance-profile',perfSelect.value);status.textContent='Profile saved; reopen the lab to apply.'}catch(e){status.textContent=e.message}};perfLabel.append(perfSelect);root.append(perfLabel);
 const status=document.createElement('output');status.textContent='Shift-click a piece to apply the selected action.';root.append(status);
 const button=(text,fn)=>{const el=document.createElement('button');el.type='button';el.textContent=text;el.onclick=()=>{try{if(restoring)throw Error('Wait for state restore');Promise.resolve(fn()).catch(e=>status.textContent=e.message)}catch(e){status.textContent=e.message}};root.append(el);return el};
 button('Start frame benchmark',()=>{capture.start();status.textContent='Recording rendered frame intervals; exercise destruction, then export benchmark.'});
 button('Export frame benchmark',()=>{if(!capture.count)throw Error('Start frame benchmark first');const report=capture.stop({hardware,gpu:gpuReport,session:s.stats(),render:{calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures},jsHeap:globalThis.performance?.memory?.usedJSHeapSize??null});const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='mazat-frame-benchmark.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status.textContent='Benchmark exported'});
 button('Test GPU compute',async()=>{status.textContent='Checking GPU compute…';gpuReport=await probeCompute();if(!disposed)status.textContent=gpuReport.available?'GPU dispatch/readback verified':gpuReport.reason});
 for(const [label,value] of [['Impact','impact'],['Heat','heat'],['Cool','cool'],['Repair','repair'],['Wave','wave'],['Door','door'],['Lock','lock'],['Mechanism','mechanism'],['Lock mechanism','lock-mechanism'],['Water','water']])button(label,()=>{mode=value;status.textContent=label+': Shift-click a piece'});
 const firstTransport=()=>{for(const e of s.rooms.values())if(e.transport.groups.length)return e;return null};
 const controls=document.createElement('div');controls.className='mazat-transport-controls';
 function motionButton(label,fn){const b=button(label,fn);controls.append(b);return b}
 const choose=()=>{
  const entry=s.rooms.get(selected?.world);
  if(entry?.mechanisms.byPiece.has(selected?.id))return [entry,selected.id];
  const e=firstTransport()??[...s.rooms.values()].find(r=>r.mechanisms.order.length);
  if(!e)throw Error('Select a moving part');
  return [e,(e.transport.groups[0]??e.mechanisms.order[0]).members[0].id];
 };
 motionButton('Select mechanism',()=>{mode='select-mechanism';status.textContent='Shift-click a moving part to select it.'});
 motionButton('Toggle drive',()=>{
  const [e,id]=choose();if(!e.mechanisms.toggle(id))throw Error('Drive is locked or stopped');
  status.textContent='Drive command sent';
 });
 const stopButtons=[];
 for(let stop=0;stop<20;stop++)stopButtons.push(motionButton('Call floor '+stop,()=>{
  const [e,id]=choose();if(!e.mechanisms.call(id,stop))throw Error('Invalid stop or interlocked lift');
  status.textContent='Requested floor '+stop;
 }));
 // Larger lifts use one selector with human-facing floor numbers.
 const pickLabel=document.createElement('label'),floorPick=document.createElement('select');
 pickLabel.append('Lift destination ',floorPick);controls.append(pickLabel);
 const sendLift=motionButton('Call lift',()=>{
  const [e,id]=choose(),stop=Number(floorPick.value);
  if(!e.mechanisms.call(id,stop))throw Error('Lift is unavailable');
  status.textContent='Requested floor '+(stop+1);
 });
 let optionsFor=null;
 const boardButton=motionButton('Board passenger',()=>{
  const [e,id]=choose();
  let actor=[...s.gameplay.actors].find(([,a])=>!a.ride)?.[0],added=false;
  if(!actor){actor='npc_'+s.serial++;if(!s.gameplay.addActor(actor,[-4,.8,5]))throw Error('Actor limit');added=true}
  if(!e.transport.board(actor,id,true)){if(added)s.gameplay.removeActor(actor);throw Error('Wait for a clear working lift or escalator')}
  status.textContent='Passenger boarded';
 });
 const exitButton=motionButton('Exit passenger',()=>{
  const [e,id]=choose(),g=e.mechanisms.byPiece.get(id);
  for(const [key,a] of s.gameplay.actors)if(a.ride?.group===g.id&&e.transport.exit(key)){status.textContent='Passenger exited';return}
  throw Error('Wait for a clear landing');
 });
 for(const on of [true,false])motionButton(on?'Emergency stop':'Reset stop',()=>{
  const [e,id]=choose();e.mechanisms.emergency(id,on);status.textContent=on?'Drive stopped':'Stop reset';
 });
 const driveStatus=document.createElement('output');controls.append(driveStatus);
 let driveClock=0;
 function updateDrive(dt){
  driveClock+=dt;if(!controls.isConnected||driveClock<.2)return;driveClock=0;
  if(![...s.rooms.values()].some(e=>e.mechanisms.order.length)){controls.remove();return}
  const [e,id]=choose(),g=e.mechanisms.byPiece.get(id);
  for(const [i,b] of stopButtons.entries())b.hidden=!g.deck||i>g.top||g.top>=4;
  pickLabel.hidden=sendLift.hidden=!g.deck||g.top<4;
  if(optionsFor!==g){
   optionsFor=g;floorPick.replaceChildren();
   if(g.deck&&g.top>=4)for(let n=0;n<=g.top;n++)floorPick.add(new Option('Floor '+(n+1),String(n)));
  }
  boardButton.hidden=exitButton.hidden=!g.deck&&g.kind!=='loop';
  driveStatus.textContent=g.id+' · '+(g.reason||(g.dwell>0?'At landing':g.kind==='loop'?(g.target?'Running':'Idle'):g.value===g.target?'Idle':'Moving'))+
    (g.deck?' · '+g.value.toFixed(1)+' → '+[g.target,...g.queue].join(' → '):'');
 }
 button('Enable sound',async()=>{if(!audioCtx){audioCtx=new AudioContext();const audio=new DestructionAudio(audioCtx);audio.prepare();s.effects.audio=audio}await audioCtx.resume();status.textContent='Impact audio enabled'});
 button('Spawn passerby',()=>{s.updateNavigation();if(!s.gameplay.addActor('npc_'+s.serial++,[-4,.8,5]))throw Error('Actor limit');status.textContent='Passerby active'});
 const avatarFile=document.createElement('input');avatarFile.type='file';avatarFile.accept='.glb,.vrm';avatarFile.hidden=true;root.append(avatarFile);button('Import rigged passerby',()=>avatarFile.click());avatarFile.onchange=async()=>{try{const file=avatarFile.files?.[0];if(!file)return;const current=s,bytes=await file.arrayBuffer(),avatar=await loadHumanoidAvatar(bytes);try{avatar.assetId=await avatars.put(bytes)}catch(e){avatar.dispose();throw e}if(disposed||s!==current||restoring||!s.gameplay.addActor('avatar_'+s.serial++,[-4,.8,5],avatar)){avatar.dispose();throw Error('Actor limit')}status.textContent='Rigged passerby imported'}catch(e){status.textContent=e.message}finally{avatarFile.value=''}};
 button('Remove rigged passerby',()=>{for(const [id,a] of s.gameplay.actors)if(a.avatar)s.gameplay.removeActor(id);status.textContent='Rigged passerby removed'});
 button('Toggle rain',()=>{rain=!rain;s.weather(+rain,[.3,0]);status.textContent=rain?'Raining':'Dry weather'});
 button('Terrain edit',()=>s.sculpt('room_a',16,21));
 button('Save state',()=>{const blob=new Blob([JSON.stringify(s.save())],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='mazat-destruction-state.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)});
 side.append(root);
 try{if(sourceLoader)await s.addAuthored(sourceLoader);else{await s.addRoom('room_a',[-4,0,0]);await s.addRoom('room_b',[4,0,0])}}catch(e){s.dispose();root.remove();throw e}
 if([...s.rooms.values()].some(e=>e.mechanisms.order.length)){root.append(controls);updateDrive(.2)}
 let floorView=null;
 const utility=mountUtilityControls(root,{
  session:()=>s,blocked:()=>disposed||restoring,
  focus:orbit?(z,ref)=>{
   if(floorView){
    const host=[...floorView.options].find(o=>Object.values(z.roles).some(rows=>rows.some(r=>r.key===o.value)));
    floorView.value=host?.value??'all';floorView.onchange();
   }
   const hardware=ref&&s.rooms.get(ref.key)?.meshes.get(ref.id);
   if(hardware){
    hardware.getWorldPosition(orbit.target);
    const inward=new T.Vector3().fromArray(z.center).sub(orbit.target);inward.y=0;
    if(inward.lengthSq()<.01)inward.set(.1,0,1);
    const distance=Math.min(2.1,Math.max(1.3,Math.min(...z.size)*.33));
    camera.position.copy(orbit.target).addScaledVector(inward.normalize(),distance);
    camera.position.y+=.18;
   }else{
    orbit.target.fromArray(z.center);orbit.target.y+=.8;
    const distance=Math.max(2.5,Math.max(...z.size));
    camera.position.copy(orbit.target).add(new T.Vector3(.34,.78,.62).multiplyScalar(distance));
   }
   orbit.update();
  }:null
 });
 status.after(root.querySelector('.mazat-utilities'));
 if(sourceLoader?.regions?.length>1){
  const regionInfo=document.createElement('output');
  regionInfo.className='mazat-regions-count';
  regionInfo.textContent=sourceLoader.regions.length+' linked regions · '+[...s.rooms.values()].reduce((sum,r)=>sum+r.meshes.size,0)+' modules';
  root.append(regionInfo);
  const levels=sourceLoader.regions.filter(r=>r.id==='main'||/^level_\d+$/.test(r.id));
  if(orbit&&levels.length>=5){
   const label=document.createElement('label'),picker=document.createElement('select');
   label.append('Inspect floor ',picker);root.append(label);picker.add(new Option('Whole building','all'));
   for(const [i,r] of levels.entries())picker.add(new Option('Floor '+(i+1),r.key));
   floorView=picker;let home=null;
   picker.onchange=()=>{
    home??={camera:camera.position.clone(),target:orbit.target.clone()};
    const key=picker.value;
    for(const r of sourceLoader.regions)s.rooms.get(r.key).room.group.visible=key==='all'||key===r.key;
    if(key==='all'){orbit.target.copy(home.target);camera.position.copy(home.camera)}
    else{
     utility.selectFloor(key);
     const box=new T.Box3();
     for(const mesh of s.rooms.get(key).meshes.values())box.expandByObject(mesh);
     box.getCenter(orbit.target);
     const delta=box.getSize(new T.Vector3()).length();
     camera.position.copy(orbit.target).add(new T.Vector3(.4,.7,.54).multiplyScalar(delta));
    }
    orbit.update();status.textContent='View changed. Structural simulation continues on every floor.';
   };
   button('View lift',()=>{
    const e=firstTransport();if(!e)return;
    picker.value='all';picker.onchange();
    const deck=e.mechanisms.order.find(g=>g.deck)?.deck;
    if(!deck)return;
    selected={world:e.transport.world,id:deck.id};
    e.meshes.get(deck.id).getWorldPosition(orbit.target);orbit.target.y+=1;
    camera.position.copy(orbit.target).add(new T.Vector3(5,3,-7));orbit.update();
   });
  }
 }
 const mouse=new T.Vector2(),ray=new T.Raycaster();ray.layers.enable(1);
 async function hit(ev){if(disposed||s.streaming||!ev.shiftKey||ev.button!==0)return;const r=renderer.domElement.getBoundingClientRect();mouse.set((ev.clientX-r.left)/r.width*2-1,-(ev.clientY-r.top)/r.height*2+1);ray.setFromCamera(mouse,camera);const h=s.hit(ray);if(!h)return;
  const {world,id}=h.object.userData;selected={world,id};const e=s.rooms.get(world),zone=utility.selectPiece(world,id);if(mode==='select-mechanism'){if(!e.mechanisms.byPiece.has(id))throw Error('Select a moving part')}else if(mode==='heat')s.heat(world,id);else if(mode==='cool'){e.rt.environment.splash(id,1);e.rt.coolHeat(id,1)}else if(mode==='repair')await s.repair(world,id);else if(mode==='mechanism'||mode==='lock-mechanism'){if(!e.mechanisms.toggle(id,mode==='lock-mechanism'))throw Error('Mechanism unavailable or locked')}else if(mode==='door'){if(!s.gameplay.toggleDoor(world))throw Error('Door is locked, missing or busy')}else if(mode==='lock'){if(!s.gameplay.toggleLock(world))throw Error('Close door before locking')}else if(mode==='water'){if(zone){if(!s.network.command(zone.key,'tap'))throw Error('No available tap for this zone')}else if(!s.gameplay.water(world,!e.waterOn))throw Error('Choose a connected tap or use Power & water')}else if(mode==='wave')s.waveAt(h.point.toArray());else{const n=h.face.normal.clone().applyNormalMatrix(new T.Matrix3().getNormalMatrix(h.object.matrixWorld));await s.impact(world,id,h.point.toArray(),n.toArray(),150)}
  status.textContent=world+' / '+id+' · '+Math.round(e.rt.health.get(id))+' health';onStatus(status.textContent)
 }
 const listener=e=>{void hit(e).catch(error=>status.textContent=error.message)};renderer.domElement.addEventListener('pointerdown',listener);
 const attachStreamer=()=>{if(sourceLoader)return;streamer=new RegionStreamer(s,{report:(id,state)=>status.textContent=id+' '+state});streamer.register('room_b',[4,0,0],region);streamer.enabled=autoStream};attachStreamer();
 const mountInspector=()=>mountProductionEditor(root,{grid:s.nav,governor:s.governor,metrics:()=>s.stats(),onCell:(x,z)=>{const id=s.gameplay.actors.keys().next().value;status.textContent=id&&s.gameplay.actorGoal(id,x,z)?'Passerby destination set':'Spawn a passerby or choose a clear destination'},onProfile:(id,p)=>{if(!selected)return;const m=s.rooms.get(selected.world)?.meshes.get(selected.id);if(m)status.textContent='Profile preview: '+id+' ('+p.solver+'); changing active solver requires rebuilding the room.'}});editor=mountInspector();
 const load=document.createElement('input');load.type='file';load.accept='.json';load.hidden=true;root.append(load);button('Load state',()=>load.click());
 async function restoreText(text){
  if(text.length>12e6)throw Error('Preview archive too large');if(disposed||restoring||s.streaming)throw Error('Wait for active region or restore operation');
  restoring=true;const prior=s;prior.streaming=true;let next;const start=performance.now();
  try{const data=JSON.parse(text);next=new ProductionSession(scene,{profile:chosen});next.group.visible=false;await next.restore(data,sourceLoader,avatarLoader);if(disposed){next.dispose();return}
   editor.dispose();prior.dispose();s=next;next.group.visible=true;utility.reset();if(floorView){floorView.value='all';floorView.onchange()}firstTick=true;renderQuality=-1;attachStreamer();if(audioCtx){const audio=new DestructionAudio(audioCtx);audio.prepare();s.effects.audio=audio}editor=mountInspector();selected=null;s.governor.noteStartup(performance.now()-start);status.textContent='Restored saved structure and fragment state.'
  }catch(e){next?.dispose();status.textContent=e.message}finally{if(!prior.closed)prior.streaming=false;restoring=false}
 }
 load.onchange=async()=>{try{if(load.files?.[0])await restoreText(await load.files[0].text())}catch(e){status.textContent=e.message}finally{load.value=''}};
 const portable=document.createElement('input');portable.type='file';portable.accept='.mazatstate';portable.hidden=true;root.append(portable);
 button('Export portable state',async()=>{const blob=await portableState(s.save(),avatars),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='mazat-destruction.mazatstate';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)});
 button('Import portable state',()=>portable.click());portable.onchange=async()=>{try{if(portable.files?.[0])await restoreText(JSON.stringify(await readPortableState(portable.files[0],avatars)))}catch(e){status.textContent=e.message}finally{portable.value=''}};
 button('Save local slot',async()=>{await vault.save(s.save());status.textContent='Saved verified local slot'});
 button('Load local slot',async()=>{let value=await vault.load();if(!value){const old=localStorage.getItem('mazat-destruction-v32');if(!old)throw Error('No valid local save');value=JSON.parse(old);if(!previewArchive(value))throw Error('Invalid legacy save');await vault.save(value)}return restoreText(JSON.stringify(value))});
 if(!sourceLoader){button('Toggle auto streaming',()=>{autoStream=!autoStream;streamer.enabled=autoStream;status.textContent=autoStream?'Auto region streaming enabled':'Auto region streaming disabled'});button('Unload region B',async()=>{await s.unloadRoom('room_b',region);status.textContent='Region B persisted and unloaded'});button('Reload region B',async()=>{await s.reloadRoom('room_b',region);status.textContent='Region B restored'})}
 // Precompile before the first impact; WebGL fallback remains available.
 try{await warmShaders(renderer,scene,camera)}catch(e){status.textContent='Shader warmup unavailable: '+e.message}

 const onLost=e=>{e.preventDefault();contextLost=true;status.textContent='Graphics context lost; simulation paused.'};
 const onRestored=async()=>{try{await warmShaders(renderer,scene,camera);if(disposed)return;contextLost=false;firstTick=true;renderQuality=-1;status.textContent='Graphics context restored.'}catch(e){if(!disposed)status.textContent='Graphics restore failed: '+e.message}};
 renderer.domElement.addEventListener('webglcontextlost',onLost);renderer.domElement.addEventListener('webglcontextrestored',onRestored);
 s.governor.noteStartup(performance.now()-started);
 return {get session(){return s},tick(dt){if(contextLost||disposed)return;if(firstTick){firstTick=false;s.governor.noteStartup(dt*1000);return}capture.sample(dt);s.tick(dt,camera.position);updateDrive(dt);utility.tick(dt);const stamp=performance.now();streamer?.tick(dt,camera.position);s.timings.record('streaming',stamp);if(renderQuality!==s.governor.level){renderQuality=s.governor.level;renderer.setPixelRatio(basePixelRatio*Math.min(s.profile.ratio,[1,.85,.7,.6][renderQuality]))}},dispose(){if(disposed)return;disposed=true;renderer.domElement.removeEventListener('pointerdown',listener);renderer.domElement.removeEventListener('webglcontextlost',onLost);renderer.domElement.removeEventListener('webglcontextrestored',onRestored);utility.dispose();editor.dispose();root.remove();s.dispose();renderer.setPixelRatio(basePixelRatio);void audioCtx?.close();void storage.close().catch(()=>{})}};
}
