// Separate modal viewport; never resets the active avatar, VRM or V7 physics state.
import * as T from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {OrbitControls} from "three/addons/controls/OrbitControls.js";
import {zipSync,strToU8} from "fflate";
import worldCode from "../../integration/godot-structures/structure_world.gd?raw";
import pieceCode from "../../integration/godot-structures/destructible_piece.gd?raw";
import toonCode from "../../integration/godot-structures/mazat_toon.gdshader?raw";
import verifyCode from "../../integration/godot-structures/verify_structures.gd?raw";
import surfacesCode from '../../integration/godot-structures/structure_surfaces.gd?raw';
import surfaceShaderCode from '../../integration/godot-structures/mazat_surface.gdshader?raw';
import applyToonCode from '../../integration/godot-structures/apply_structure_toon.gd?raw';
import supportCode from '../../integration/godot-structures/support_graph.gd?raw';
import advancedCode from '../../integration/godot-structures/advanced_world.gd?raw';
import verifyAdvancedCode from '../../integration/godot-structures/verify_advanced.gd?raw';
import {StructuralRuntime} from './advanced/runtime.js';
import {mergedGLB} from './production/architecture/regions.js';
import {mountArchitectureStudio} from './production/architecture/studio.js';
import {mountWallStudio} from './production/wall-studio.js';
import {download} from "../../projects.js";
import {blank,validateIndex,validateProject,STATES,SLOTS} from "./schema.js";
import {buildStructure,buildStructureKit} from "./build.js";
import "./studio.css";

const make=(tag,parent,txt)=>{const e=document.createElement(tag);if(txt)e.textContent=txt;parent?.append(e);return e};
const input=(parent,label,type,value)=>{const row=make("label",parent,label+" ");const e=make("input",row);e.type=type;e.value=value;return e};
const select=(parent,label,values)=>{const row=make("label",parent,label+" ");const e=make("select",row);for(const value of values){const o=make("option",e,value);o.value=value}return e};
function dispose(root){
 if(!root)return;const g=new Set(),m=new Set(),tex=new Set();root.traverse(o=>{if(o.geometry)g.add(o.geometry);for(const mat of o.material?[o.material].flat():[]){m.add(mat);for(const x of Object.values(mat))if(x?.isTexture)tex.add(x)}});for(const x of g)x.dispose();for(const x of m)x.dispose();for(const x of tex)x.dispose();root.removeFromParent();
}
export function mountStructureStudio(anchor,{preview=null}={}){
 const button=make("button",null,"Structures");button.type="button";anchor.after(button);
 const dialog=make("dialog",document.body);dialog.className="mazat-structure-studio";
 const head=make("header",dialog),title=make("h2",head,"Structure Studio"),close=make("button",head,"Close");close.onclick=()=>dialog.close();
 const layout=make("section",dialog);layout.className="mazat-structure-layout";
 const side=make("aside",layout),viewport=make("section",layout);viewport.className="mazat-structure-viewport";
 const status=make("output",side);status.setAttribute("aria-live","polite");
 const name=input(side,"Project","text","Corner Shop"),position=make("div",side);position.className="mazat-structure-position";
 const xyz=["X","Level","Z"].map(k=>input(position,k,"number","0"));for(const x of xyz){x.step="1";x.min="-512";x.max="512"}
 const kitSelect=select(side,"Kit",[]);let pieceSelect=select(side,"Piece",[]);const facing=select(side,"Facing",["0","90","180","270"]),state=select(side,"State",STATES);
 const swatches=new Map(SLOTS.map(k=>[k,input(side,k,"color","#ffffff")]));
 const instances=select(side,"Instance",[]);instances.size=7;
 const actions=make("div",side);actions.className="mazat-structure-actions";
 const btn=(label,fn)=>{const b=make("button",actions,label);b.onclick=()=>Promise.resolve().then(fn).catch(e=>status.textContent=e.message);return b};
 let project,index,renderer,scene,camera,controls,model,revision=0,busy=false,resize,history=[],future=[],simulation=null,lab=null;
 const cache=new Map(),base=new URL("./library/structures/",document.baseURI);
 async function bytes(path){if(!cache.has(path)){const r=await fetch(new URL(path,base));if(!r.ok)throw Error("Missing structure asset: "+path);cache.set(path,new Uint8Array(await r.arrayBuffer()))}return cache.get(path)}
 function refresh(){
  kitSelect.value=project.kit;const oldPiece=pieceSelect.value;pieceSelect.replaceChildren();for(const key of Object.keys(index.kits[project.kit].pieces)){const o=make("option",pieceSelect,key);o.value=key}if(Object.hasOwn(index.kits[project.kit].pieces,oldPiece))pieceSelect.value=oldPiece;
  name.value=project.name;instances.replaceChildren();
  for(const r of project.pieces){const opt=make("option",instances,r.id+" · "+r.piece+" · "+r.state);opt.value=r.id}
  for(const [key,el] of swatches)el.value=project.palette[key];
 }
 function stopLab(){lab?.dispose();lab=null;if(model)model.visible=true}
 function edit(next){stopLab();simulation=null;project=validateProject(next,index);refresh();return render()}
 async function commit(fn){
  if(busy)return;const prev=structuredClone(project),next=structuredClone(project);fn(next);
  validateProject(next,index);history.push(prev);future=[];await edit(next);
 }
 function readPlacement(id){return {id,piece:pieceSelect.value,cell:xyz.map(x=>Number(x.value)),facing:Number(facing.value),state:state.value}}
 kitSelect.onchange=async()=>{if(busy||kitSelect.value===project.kit){kitSelect.value=project.kit;return}if(!confirm("Start a new structure using this kit? Save the current project first. Undo is available.")){kitSelect.value=project.kit;return}history.push(structuredClone(project));future=[];await edit(blank(index,kitSelect.value))};
 name.onchange=()=>commit(p=>p.name=name.value).catch(e=>{status.textContent=e.message;refresh()});
 for(const [key,el] of swatches)el.onchange=()=>commit(p=>p.palette[key]=el.value).catch(e=>status.textContent=e.message);
 instances.onchange=()=>{const p=project.pieces.find(x=>x.id===instances.value);if(!p)return;pieceSelect.value=p.piece;xyz.forEach((x,i)=>x.value=p.cell[i]);facing.value=p.facing;state.value=p.state};
 btn("Add piece",()=>commit(p=>p.pieces.push(readPlacement("p-"+crypto.randomUUID()))));
 btn("Update selected",()=>commit(p=>{const i=p.pieces.findIndex(x=>x.id===instances.value);if(i<0)throw Error("Select an instance");p.pieces[i]=readPlacement(p.pieces[i].id)}));
 btn("Remove selected",()=>commit(p=>{if(!instances.value)throw Error("Select an instance");p.pieces=p.pieces.filter(x=>x.id!==instances.value)}));
 btn("Undo",async()=>{if(!history.length||busy)return;future.push(structuredClone(project));await edit(history.pop())});
 btn("Redo",async()=>{if(!future.length||busy)return;history.push(structuredClone(project));await edit(future.pop())});
 const slug=()=>project.name.replace(/[^a-zA-Z0-9_-]+/g,"_").slice(0,80)||"structure";
 const openInput=make("input",side);openInput.type="file";openInput.accept=".structure.json,application/json";openInput.hidden=true;
 btn("Open project",()=>openInput.click());
 openInput.onchange=async()=>{try{if(!openInput.files[0]||busy)return;const parsed=JSON.parse((await openInput.files[0].text()).replace(/^\uFEFF/,""));const p=validateProject(parsed,index);pieceSelect.replaceChildren();for(const key of Object.keys(index.kits[p.kit].pieces)){const o=make("option",pieceSelect,key);o.value=key}history=[];future=[];await edit(p)}catch(e){status.textContent=e.message}finally{openInput.value=""}};
 const supportInput=make("input",side);supportInput.type="file";supportInput.accept=".json,application/json";supportInput.hidden=true;
 btn("Load support profile",()=>supportInput.click());
 supportInput.onchange=async()=>{try{
  if(!supportInput.files[0]||busy)return;const {manifest}=await buildStructureKit(project,index,bytes);
  simulation=new StructuralRuntime(manifest,JSON.parse(await supportInput.files[0].text()));status.textContent="Support profile validated; select an instance to simulate";
 }catch(e){simulation=null;status.textContent=e.message}finally{supportInput.value=""}};
 const amount=input(side,"Test damage / repair","number","50");amount.min="1";amount.max="1000000";
 async function simulate(repair){
  if(!simulation||busy||!instances.value)throw Error("Load a support profile and select a piece");
  const event={eventId:crypto.randomUUID(),operations:[{id:instances.value,amount:Number(amount.value)}]};
  const result=repair?simulation.repair(event):simulation.damage(event),p=structuredClone(project);
  for(const r of p.pieces)r.state=simulation.state(r.id);
  await render(p);status.textContent=result.collapsed.length+" collapsed; runtime preview only";
 }
 btn("Test damage",()=>simulate(false));btn("Test repair",()=>simulate(true));btn("Reset simulation",()=>{simulation=null;return render()});
 btn("Save simulation",()=>{if(!simulation)throw Error("No support simulation");download(JSON.stringify(simulation.save(),null,2),slug()+"-runtime.json")});
 if(preview)btn("Preview with avatar / creature",async()=>{
  if(!project||busy)return;
  const accepted=await preview(structuredClone(project),index,bytes);
  if(accepted){status.textContent="Loaded in the shared arena";dialog.close()}
 });
 async function openLab(authored=false,sourceOverride=null){
  if(busy||lab||!renderer)return;busy=true;const ticket=revision,originalRenderer=renderer;
  try{const {mountDestructionLab}=await import('./production/lab.js');if(ticket!==revision||!dialog.open)return;let sourceLoader=sourceOverride;
   if(authored){if(!simulation)throw Error('Load a matching support profile first');const k=await buildStructureKit(project,index,bytes),profile=simulation.graph.profile;
    const {loadAuthoredRoom}=await import('./production/authored-room.js');sourceLoader=()=>loadAuthoredRoom(k.manifest,profile,k.files.get('current.glb'))}
   const next=await mountDestructionLab({scene,camera,orbit:controls,renderer:originalRenderer,side,onStatus:t=>status.textContent=t,sourceLoader});
   if(ticket!==revision||!dialog.open){next.dispose();return}lab=next;if(model)model.visible=false;controls.target.set(0,1.2,0);camera.position.set(13,10,16);controls.update()
  }finally{if(ticket===revision)busy=false}
 }
 btn('Live destruction lab',()=>openLab());btn('Live authored structure',()=>openLab(true));
 const walls=make('fieldset',side);make('legend',walls,'Architectural wall library');
 mountWallStudio(walls,{report:t=>status.textContent=t,preview:async selection=>{
  if(busy||lab)throw Error('Exit the current lab first');
  const {buildWallKit}=await import('./production/wall-kit.js'),{loadWallPreview}=await import('./production/wall-preview.js');
  const kit=await buildWallKit(selection,{legacy:false});
  await openLab(false,()=>loadWallPreview(kit));
  if(lab){controls.target.set(0,selection.height*.5,0);camera.position.set(5,3.4,7);controls.update()}
 },exportKit:async selection=>{
  const {buildWallKit}=await import('./production/wall-kit.js'),kit=await buildWallKit(selection);
  download(zipSync(Object.fromEntries(kit.files)),selection.id+'-wall.zip');
  status.textContent='Wall kit exported · '+kit.triangles[0]+' LOD0 triangles';
 }});
 const architecture=make('fieldset',side);make('legend',architecture,'Architectural construction library');
 mountArchitectureStudio(architecture,{report:t=>status.textContent=t,preview:async kit=>{
  if(busy||lab)throw Error('Exit the current lab first');
  const {regionalLoader}=await import('./production/architecture/region-runtime.js');
  await openLab(false,regionalLoader(kit));
  if(lab){const bounds=new T.Box3();for(const row of kit.allRows??kit.rows){const c=new T.Vector3(...row.center),r=new T.Vector3(...row.size).length()*.5;bounds.expandByPoint(c.clone().addScalar(r));bounds.expandByPoint(c.clone().addScalar(-r))}const center=bounds.getCenter(new T.Vector3()),distance=Math.max(3,bounds.getSize(new T.Vector3()).length());controls.target.copy(center);camera.position.copy(center).add(new T.Vector3(distance*.65,distance*.55,distance*.75));controls.update()}
 },downloadKit:async(kit,format)=>{
  if(format==='glb'&&(kit.sections??[{kit}]).some(({kit:k})=>k.finish)){
   throw Error('Use the architecture ZIP so the finish and owner bindings travel together');
  }
  if(format==='glb'&&(kit.district||kit.sections?.[0]?.kit.district)){
   const {reviewGLB}=await import('./production/architecture/skin/finish/review.js');
   download(await reviewGLB(kit),kit.asset.id+'-review.glb');
   status.textContent='Visual review GLB exported. Use the ZIP for gameplay.';
   return;
  }
  const slug=kit.asset.id+(kit.manifest.architecture.composition?'-assembly':'');download(format==='glb'?mergedGLB(kit):zipSync(Object.fromEntries(kit.files)),slug+'.'+format);status.textContent='Architecture exported · '+kit.triangles.join('/')+' LOD triangles'},saveProject:p=>download(JSON.stringify(p,null,2),'architecture-prefab.json')});
 const rawInput=make("input",side);rawInput.type="file";rawInput.accept=".glb,model/gltf-binary";rawInput.hidden=true;
 btn("Import closed GLB",()=>rawInput.click());
 rawInput.onchange=async()=>{try{const f=rawInput.files?.[0];if(!f||busy||lab)return;if(f.size>8e6)throw Error("Standalone GLB exceeds 8 MB");const data=new Uint8Array(await f.arrayBuffer()),{loadStandaloneMesh}=await import('./production/authored-room.js');await openLab(false,()=>loadStandaloneMesh(data))}catch(e){status.textContent=e.message}finally{rawInput.value=""}};

 btn("Exit live lab",()=>stopLab());
 btn("Save project",()=>download(JSON.stringify(project,null,2),slug()+".structure.json"));
 btn("Export GLB",async()=>download(await buildStructure(project,index,bytes),slug()+".glb"));
 btn("Export Godot kit",async()=>{
  const k=await buildStructureKit(project,index,bytes),files=Object.fromEntries(k.files);
  if(simulation&&simulation.manifest.current.sha256===k.manifest.current.sha256)files["support.json"]=strToU8(JSON.stringify(simulation.graph.profile,null,2));
  Object.assign(files,{"addons/mazat_structures/structure_world.gd":strToU8(worldCode),"addons/mazat_structures/structure_surfaces.gd":strToU8(surfacesCode),"addons/mazat_structures/mazat_surface.gdshader":strToU8(surfaceShaderCode),"addons/mazat_structures/destructible_piece.gd":strToU8(pieceCode),"addons/mazat_structures/verify_structures.gd":strToU8(verifyCode),"addons/mazat_structures/mazat_toon.gdshader":strToU8(toonCode),"addons/mazat_structures/support_graph.gd":strToU8(supportCode),"addons/mazat_structures/advanced_world.gd":strToU8(advancedCode),"addons/mazat_structures/verify_advanced.gd":strToU8(verifyAdvancedCode),"addons/mazat_structures/apply_structure_toon.gd":strToU8(applyToonCode),"README.txt":strToU8("Extract into separate folder. Copy addons and kit under res://MazatStructures. Import GLBs. Add structure_world.gd to Node3D, then configure(manifest path). Keep JSON in export filter. The verify script expects the bundled 11-piece demo, not every custom building. Avatar VRM add-ons remain separate.")});
  const runtimeSources=import.meta.glob('../../integration/godot-structures/*.{gd,gdshader}',{query:'?raw',import:'default',eager:true});
  for(const [path,source] of Object.entries(runtimeSources))files['addons/mazat_structures/'+path.split('/').at(-1)]=strToU8(source);
  const audioFiles=import.meta.glob('../../integration/godot-structures/fx_audio/*.wav',{query:'?url',import:'default',eager:true});
  for(const [path,url] of Object.entries(audioFiles)){const r=await fetch(url);if(!r.ok)throw Error('Missing audio '+path);files['addons/mazat_structures/fx_audio/'+path.split('/').at(-1)]=new Uint8Array(await r.arrayBuffer())}
  download(zipSync(files),slug()+"-godot.zip");
 });
 async function render(displayProject=project){
  const ticket=++revision;busy=true;status.textContent="Building…";
  try{
   const bytesOut=await buildStructure(displayProject,index,bytes),gltf=await new GLTFLoader().parseAsync(bytesOut.buffer,"");
   if(ticket!==revision||!dialog.open){dispose(gltf.scene);return}
   dispose(model);model=gltf.scene;scene.add(model);status.textContent=project.pieces.length+" pieces";
  }finally{if(ticket===revision)busy=false}
 }
 function startView(){
  renderer=new T.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(2,devicePixelRatio));viewport.append(renderer.domElement);
  scene=new T.Scene();scene.background=new T.Color("#24272c");camera=new T.PerspectiveCamera(48,1,.05,1000);camera.position.set(7,6,9);
  controls=new OrbitControls(camera,renderer.domElement);controls.target.set(1.5,1.5,0);controls.update();
  scene.add(new T.HemisphereLight(0xffffff,0x666666,2));const light=new T.DirectionalLight(0xffffff,2);light.position.set(4,7,4);scene.add(light,new T.GridHelper(40,20));
  resize=new ResizeObserver(()=>{const w=viewport.clientWidth,h=viewport.clientHeight;if(w&&h){renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix()}});resize.observe(viewport);
  let last=performance.now();renderer.setAnimationLoop(()=>{const now=performance.now();lab?.tick(Math.max(0,(now-last)/1000));last=now;renderer.render(scene,camera)});
 }
 dialog.addEventListener("close",()=>{stopLab();revision++;busy=false;resize?.disconnect();renderer?.setAnimationLoop(null);controls?.dispose();dispose(model);model=null;dispose(scene);renderer?.dispose();renderer?.domElement.remove();renderer=null;simulation=null});
 async function open(p){
  if(dialog.open)return;dialog.showModal();const ticket=++revision;status.textContent="Loading catalog…";
  try{const r=await fetch(new URL("index.json",base));if(!r.ok)throw Error("Starter structure library not installed");index=validateIndex(await r.json());if(ticket!==revision||!dialog.open)return;project=validateProject(p??blank(index),index);simulation=null;kitSelect.replaceChildren();for(const key of Object.keys(index.kits)){const o=make("option",kitSelect,key);o.value=key}
   pieceSelect.replaceChildren();for(const key of Object.keys(index.kits[project.kit].pieces)){const o=make("option",pieceSelect,key);o.value=key}history=[];future=[];refresh();startView();await render();
  }catch(e){status.textContent=e.message}
 }
 button.onclick=()=>open();
 return {open};
}
