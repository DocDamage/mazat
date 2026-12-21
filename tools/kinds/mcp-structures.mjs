import {godotRuntimeFiles} from "./godot-runtime-files.mjs";
import {z} from "zod";
import {readFile,mkdir,writeFile} from "node:fs/promises";
import {join,dirname} from "node:path";
import {blank,validateIndex,validateProject} from "../../src/kinds/structure/schema.js";
import {StructuralRuntime} from '../../src/kinds/structure/advanced/runtime.js';
import {buildStructureKit} from "../../src/kinds/structure/build.js";
const reply=value=>({content:[{type:"text",text:JSON.stringify(value,null,2)}]});
const recipe=z.string().max(1_000_000).describe("Complete .structure.json text; no arbitrary file path");
export function registerStructureTools(server,root){
 const library=join(root,"public/library/structures");
 const load=async()=>validateIndex(JSON.parse(await readFile(join(library,"index.json"),"utf8")));
 const parse=async text=>{const index=await load();return {index,p:validateProject(JSON.parse(text),index)}};
 server.tool("list_structure_pieces","List installed, pinned structure kit definitions.",{},async()=>reply(await load()));
 server.tool("create_structure","Create validated starter structure project JSON; does not write files.",{name:z.string().min(1).max(100),kit:z.string().max(80).optional()},async({name,kit})=>{const i=await load(),p=blank(i,kit??"starter_kit");p.name=name;return reply(validateProject(p,i))});
 server.tool("inspect_structure","Validate complete structure project and summarize instance counts.",{project:recipe},async({project})=>{const {p}=await parse(project);return reply({valid:true,kind:p.kind,kit:p.kit,kitRevision:p.kitRevision,count:p.pieces.length,states:Object.fromEntries(["intact","damaged","fractured"].map(s=>[s,p.pieces.filter(x=>x.state===s).length]))})});
 server.tool("patch_structure","Replace one named instance in a project; validate before returning.",{project:recipe,id:z.string().max(80),replacement:z.string().max(5000)},async({project,id,replacement})=>{
  const {index,p}=await parse(project),i=p.pieces.findIndex(r=>r.id===id);if(i<0)throw Error("Unknown instance");
  const next=JSON.parse(replacement);if(next.id!==id)throw Error("Stable instance ID must not change");p.pieces[i]=next;return reply(validateProject(p,index));
 });
 server.tool("simulate_structure_support","Validate explicit support profile against the built structure and simulate one damage/repair transaction (no files written).",{project:recipe,profile:recipe,event:z.string().max(100000),repair:z.boolean().optional()},async({project,profile,event,repair})=>{
  const {p,index}=await parse(project),{manifest}=await buildStructureKit(p,index,path=>readFile(join(library,path)));
  const runtime=new StructuralRuntime(manifest,JSON.parse(profile));const outcome=repair?runtime.repair(JSON.parse(event)):runtime.damage(JSON.parse(event));
  return reply({outcome,report:runtime.report(),save:runtime.save()});
 });
 server.tool("export_structure","Export current GLB and all destructible states to a new private directory under exports/.",{project:recipe,output:z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/)},async({project,output})=>{
  const {p,index}=await parse(project),kit=await buildStructureKit(p,index,path=>readFile(join(library,path))),dest=join(root,"exports",output);
  for(const [name,data] of await godotRuntimeFiles(join(root,"src/integration/godot-structures")))kit.files.set(name,data);
  await mkdir(join(root,"exports"),{recursive:true});await mkdir(dest);
  for(const [path,data]of kit.files){const f=join(dest,path);await mkdir(dirname(f),{recursive:true});await writeFile(f,data,{flag:"wx"})}
  return reply({path:dest,files:kit.files.size,pieces:p.pieces.length});
 });
}
