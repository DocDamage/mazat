import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {makeArchitectureLibrary} from '../../../src/kinds/structure/advanced/architecture-mesh.js';
import {validateIndex,validateProject} from '../../../src/kinds/structure/schema.js';
import {buildStructureKit} from '../../../src/kinds/structure/build.js';
import {validateSupport,collapse,initialHealth} from '../../../src/kinds/structure/advanced/support-graph.js';
const root=resolve(process.argv[2]??'generated-architecture'),{index,files}=await makeArchitectureLibrary(),kit=index.kits.architectural_kit;validateIndex(index);
const project={kind:'structure',schemaVersion:1,name:'Stone Arcade Workshop',kit:'architectural_kit',kitRevision:kit.revision,grid:{cell:[2,3],thickness:.25},palette:{mat_ext:'#b9a58d',mat_int:'#e3d5bb',mat_trim:'#605649',mat_glass:'#82b9ce'},pieces:[],destruction:{damagedAt:.5}};
const add=(id,piece,cell,facing=0)=>project.pieces.push({id,piece,cell,facing,state:'intact'});
for(let i=0;i<2;i++){add('floor'+i,'tiled_floor',[i,0,0]);add('roof'+i,'flat_roof',[i,1,0]);add('back'+i,'masonry_wall',[i,0,1]);}
add('front0','stepped_arch',[0,0,0]);add('front1','tall_window',[1,0,0]);add('left','framed_door',[0,0,1],90);add('right','double_window',[2,0,1],90);
add('p0','stone_column',[0,0,0]);add('p1','timber_column',[1,0,0]);add('p2','stone_column',[2,0,0]);
validateProject(project,index);const packed=await buildStructureKit(project,index,async name=>files.get(name));
const profile={kind:'structure-support',version:1,kitRevision:kit.revision,manifestSha256:packed.manifest.current.sha256,damagedCapacity:.55,nodes:project.pieces.map(p=>{
 const roof=p.id.startsWith('roof'),i=Number(p.id.at(-1)),supports=roof?[{id:'p'+i,share:1},{id:'p'+(i+1),share:1},{id:'back'+i,share:1}]:[];
 return {id:p.id,weight:roof?14:8,capacity:p.id.startsWith('p')?38:p.id.startsWith('back')?35:25,foundation:!roof,supports};
})};
const graph=validateSupport(packed.manifest,profile);if(collapse(graph,initialHealth(graph,.5),.5).broken.length)throw Error('Unstable demo support profile');
async function save(dir,entries){await mkdir(dir,{recursive:true});for(const [name,data] of entries){
 const path=join(dir,name);await mkdir(resolve(path,'..'),{recursive:true});try{await writeFile(path,data,{flag:'wx'})}catch(e){if(e.code!=='EEXIST'||!Buffer.from(data).equals(await readFile(path)))throw Error('Refusing to overwrite '+path)}
}}
await save(join(root,'library'),files);await save(join(root,'demo'),packed.files);
await save(join(root,'demo'),new Map([['support.json',Buffer.from(JSON.stringify(profile,null,2))]]));
await save(root,new Map([['stone-arcade.structure.json',Buffer.from(JSON.stringify(project,null,2))]]));
console.log('ARCHITECTURE OK',Object.keys(kit.pieces).length,'pieces',files.size-1,'states',project.pieces.length,'placed instances');
