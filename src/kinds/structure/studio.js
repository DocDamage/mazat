// Separate modal viewport; never resets the active avatar, VRM or V7 physics state.
import * as T from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {OrbitControls} from "three/addons/controls/OrbitControls.js";
import {zipSync,strToU8} from "fflate";
import worldCode from "../../integration/godot-structures/structure_world.gd?raw";
import pieceCode from "../../integration/godot-structures/destructible_piece.gd?raw";
import toonCode from "../../integration/godot-structures/mazat_toon.gdshader?raw";
import verifyCode from "../../integration/godot-structures/verify_structures.gd?raw";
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
 let pieceSelect=select(side,"Piece",[]);const facing=select(side,"Facing",["0","90","180","270"]),state=select(side,"State",STATES);
 const swatches=new Map(SLOTS.map(k=>[k,input(side,k,"color","#ffffff")]));
 const instances=select(side,"Instance",[]);instances.size=7;
 const actions=make("div",side);actions.className="mazat-structure-actions";
 const btn=(label,fn)=>{const b=make("button",actions,label);b.onclick=()=>Promise.resolve().then(fn).catch(e=>status.textContent=e.message);return b};
 let project,index,renderer,scene,camera,controls,model,revision=0,busy=false,resize,history=[],future=[];
 const cache=new Map(),base=new URL("./library/structures/",document.baseURI);
 async function bytes(path){if(!cache.has(path)){const r=await fetch(new URL(path,base));if(!r.ok)throw Error("Missing structure asset: "+path);cache.set(path,new Uint8Array(await r.arrayBuffer()))}return cache.get(path)}
 function refresh(){
  name.value=project.name;instances.replaceChildren();
  for(const r of project.pieces){const opt=make("option",instances,r.id+" · "+r.piece+" · "+r.state);opt.value=r.id}
  for(const [key,el] of swatches)el.value=project.palette[key];
 }
 function edit(next){project=validateProject(next,index);refresh();return render()}
 async function commit(fn){
  if(busy)return;const prev=structuredClone(project),next=structuredClone(project);fn(next);
  validateProject(next,index);history.push(prev);future=[];await edit(next);
 }
 function readPlacement(id){return {id,piece:pieceSelect.value,cell:xyz.map(x=>Number(x.value)),facing:Number(facing.value),state:state.value}}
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
 if(preview)btn("Preview with avatar / creature",async()=>{
  if(!project||busy)return;
  const accepted=await preview(structuredClone(project),index,bytes);
  if(accepted){status.textContent="Loaded in the shared arena";dialog.close()}
 });
 btn("Save project",()=>download(JSON.stringify(project,null,2),slug()+".structure.json"));
 btn("Export GLB",async()=>download(await buildStructure(project,index,bytes),slug()+".glb"));
 btn("Export Godot kit",async()=>{
  const k=await buildStructureKit(project,index,bytes),files=Object.fromEntries(k.files);
  Object.assign(files,{"addons/mazat_structures/structure_world.gd":strToU8(worldCode),"addons/mazat_structures/destructible_piece.gd":strToU8(pieceCode),"addons/mazat_structures/verify_structures.gd":strToU8(verifyCode),"addons/mazat_structures/mazat_toon.gdshader":strToU8(toonCode),"README.txt":strToU8("Extract into separate folder. Copy addons and kit under res://MazatStructures. Import GLBs. Add structure_world.gd to Node3D, then configure(manifest path). Keep JSON in export filter. The verify script expects the bundled 11-piece demo, not every custom building. Avatar VRM add-ons remain separate.")});
  download(zipSync(files),slug()+"-godot.zip");
 });
 async function render(){
  const ticket=++revision;busy=true;status.textContent="Building…";
  try{
   const bytesOut=await buildStructure(project,index,bytes),gltf=await new GLTFLoader().parseAsync(bytesOut.buffer,"");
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
  renderer.setAnimationLoop(()=>renderer.render(scene,camera));
 }
 dialog.addEventListener("close",()=>{revision++;busy=false;resize?.disconnect();renderer?.setAnimationLoop(null);controls?.dispose();dispose(model);model=null;dispose(scene);renderer?.dispose();renderer?.domElement.remove();renderer=null});
 async function open(p){
  if(dialog.open)return;dialog.showModal();const ticket=++revision;status.textContent="Loading catalog…";
  try{const r=await fetch(new URL("index.json",base));if(!r.ok)throw Error("Starter structure library not installed");index=validateIndex(await r.json());if(ticket!==revision||!dialog.open)return;project=validateProject(p??blank(index),index);
   pieceSelect.replaceChildren();for(const key of Object.keys(index.kits[project.kit].pieces)){const o=make("option",pieceSelect,key);o.value=key}history=[];future=[];refresh();startView();await render();
  }catch(e){status.textContent=e.message}
 }
 button.onclick=()=>open();
 return {open};
}
