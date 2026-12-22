// Export live regional kits and compare their actual near-LOD triangle silhouettes.
import {TOWN_ATTRIBUTION,TOWN_TILE} from '../../src/kinds/structure/production/architecture/town-places.js';
import {mkdir,writeFile,copyFile} from 'node:fs/promises';
import {dirname,resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {Vector3} from 'three';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {validateBytes} from 'gltf-validator';
import {godotRuntimeFiles} from './godot-runtime-files.mjs';
import {BUILDINGS,selection,tallSelections} from '../../src/kinds/structure/production/architecture/catalog.js';
import {townModel,townTile,loadTown} from '../../src/kinds/structure/production/architecture/town.js';
import {buildRegionalKit} from '../../src/kinds/structure/production/architecture/regions.js';
import {loadAuthoredRoom} from '../../src/kinds/structure/production/authored-room.js';
import {coatDistrict} from '../../src/kinds/structure/production/architecture/skin/finish/district.js';
import {reviewGLB} from '../../src/kinds/structure/production/architecture/skin/finish/review.js';
import {encode} from 'fast-png';
const root=resolve(process.argv[2]||'identity-review'),local=f=>fileURLToPath(new URL(f,import.meta.url));
const records=[],masks=new Map(),size=192;
await mkdir(root);
async function put(path,bytes){
 const f=join(root,path);await mkdir(dirname(f),{recursive:true});await writeFile(f,bytes);
}
await put('models/.gdignore','');
await put('ATTRIBUTION.txt',TOWN_ATTRIBUTION+'\nhttps://www.openstreetmap.org/copyright\n');
await put('visual/.gdignore','');
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const edge=(a,b,x,y)=>(b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0]);
async function project(k){
 const right=new Vector3(.86,0,-.51).normalize(),up=new Vector3(.51,.49,.86).normalize().cross(right).normalize();
 const pts=[],p=new Vector3();
 let l=Infinity,b=Infinity,r=-Infinity,t=-Infinity;
 for(const {kit} of k.sections){
  const {room}=await loadAuthoredRoom(kit.manifest,kit.profile,kit.files.get('current.glb'));
  try{
   room.group.updateMatrixWorld(true);
   for(const obj of room.group.children){
    const g=obj.geometry,attr=g.attributes.position,idx=g.index;
    for(let j=0;j<(idx?.count??attr.count);j++){
     p.fromBufferAttribute(attr,idx?idx.getX(j):j).applyMatrix4(obj.matrixWorld);
     const x=p.dot(right),y=-p.dot(up);
     pts.push([x,y]);l=Math.min(l,x);b=Math.min(b,y);r=Math.max(r,x);t=Math.max(t,y);
    }
   }
  }finally{room.dispose()}
 }
 assert.ok(r>l&&t>b&&pts.length%3===0);
 const data=new Uint8Array(size*size);
 // Normalize X and Y independently. Simple display scaling cannot pass.
 for(const q of pts){q[0]=2+(q[0]-l)*(size-4)/(r-l);q[1]=2+(q[1]-b)*(size-4)/(t-b)}
 for(let i=0;i<pts.length;i+=3){
  const a=pts[i],b=pts[i+1],c=pts[i+2],sg=Math.sign(edge(a,b,...c));if(!sg)continue;
  const startX=Math.floor(Math.min(a[0],b[0],c[0])),endX=Math.ceil(Math.max(a[0],b[0],c[0]));
  const startY=Math.floor(Math.min(a[1],b[1],c[1])),endY=Math.ceil(Math.max(a[1],b[1],c[1]));
  for(let y=startY;y<endY;y++)for(let x=startX;x<endX;x++){
   if(sg*edge(a,b,x+.5,y+.5)>=0&&sg*edge(b,c,x+.5,y+.5)>=0&&sg*edge(c,a,x+.5,y+.5)>=0)data[y*size+x]=255;
  }
 }
 assert.ok(data.some(Boolean));
 return data;
}
async function emit(id,s,entry=null,tile=null){
 const composition=entry?[{...entry,position:[0,0,0]}]:null;
 const k=coatDistrict(await buildRegionalKit(s,{composition,legacy:true}));
 for(const [key,value] of k.files)await put('models/'+id+'/'+key,value);
 const data=await project(k),hash=digest(data);
 await put('visual/'+id+'.png',encode({width:size,height:size,channels:1,depth:8,data}));
 const exterior=k.allRows.filter(r=>r.id.includes('arch_')).length;
 if(!entry){
  assert.ok(exterior>0);assert.ok(!masks.has(hash),'Duplicate silhouette '+id+' and '+masks.get(hash));
  masks.set(hash,id);
 }else{
  const bytes=await reviewGLB(k),{issues}=await validateBytes(bytes);
  assert.equal(issues.numErrors+issues.numWarnings,0,JSON.stringify(issues.messages.slice(0,2)));
  await put('visual/'+id+'.glb',bytes);
 }
 const info={id,tile,position:entry?.position??null,pieces:k.allRows.length,regions:k.sections.length,
  exterior,triangles:k.triangles,silhouette:hash};
 records.push(info);console.log(id,info.pieces,info.regions);
}
for(const type of Object.keys(BUILDINGS))await emit(type,selection(type));
for(const s of tallSelections())await emit(s.type+'-'+s.storeys,s);
assert.equal(masks.size,22);
const town='niagara_on_the_lake',model=townModel(town,await loadTown(town),1),found=new Set();
for(const [i,j] of [[3,11],[14,10],[16,12],[24,15],[29,18]]){
 const {entries}=townTile(model,i,j);
 for(const e of entries){
  const repair=e.options?.parcel??e.options?.repair;
  if(repair){assert.ok(!found.has(repair));found.add(repair);await emit(repair,e,e,[i,j])}
 }
}
assert.equal(found.size,6);
for(const use of ['house','shop','church','shed','other']){
 const lot=model.houses.find(h=>h.kind===use);
 const i=Math.floor(lot.c[0]/TOWN_TILE),j=Math.floor(lot.c[1]/TOWN_TILE);
 const e=townTile(model,i,j).entries.find(e=>e.options?.mappedUse===use);
 assert.ok(e,use);await emit('mapped_'+use,e,e,[i,j]);
}
for(const [path,b] of await godotRuntimeFiles(local('../../src/integration/godot-structures/')))await put(path,b);
await put('project.godot','config_version=5\n[application]\nconfig/name="MAZAT Identity"\n');
await put('identity.json',JSON.stringify(records,null,2)+'\n');
await copyFile(local('verify-identity.gd'),join(root,'verify-identity.gd'));
console.log('MAZAT geometry verified',records.length,'kits',masks.size,'distinct catalog silhouettes');
