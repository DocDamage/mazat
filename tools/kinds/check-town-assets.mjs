// Check every emitted region. The native walk-through only visits a subset.
import {readFileSync,realpathSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join,resolve,relative,sep,isAbsolute} from 'node:path';
import assert from 'node:assert/strict';
const root=realpathSync(resolve(process.argv[2],'town'));
const seen=new Set();
let regions=0,modules=0,states=0,assets=0,lods=0;
function read(base,file){
 const path=realpathSync(resolve(base,file)),local=relative(root,path);
 assert(!isAbsolute(local)&&local!=='..'&&!local.startsWith('..'+sep),'Invalid town path');
 return readFileSync(path);
}
const json=(base,file)=>JSON.parse(read(base,file).toString('utf8'));
function check(base,{path,bytes,sha256}){
 const data=read(base,path);
 if(bytes!==undefined)assert.equal(data.length,bytes,join(base,path));
 assert.equal(createHash('sha256').update(data).digest('hex'),sha256,join(base,path));
 return data;
}
const town=json(root,'town.json');
assert.equal(town.kind,'mazat-town');
const [x0,z0,x1,z1]=town.area;
assert.equal(town.tiles.length,(x1-x0+1)*(z1-z0+1));
assert(town.tiles.length>0);
for(const t of town.tiles){
 assert(t.i>=x0&&t.i<=x1&&t.j>=z0&&t.j<=z1&&Number.isInteger(t.i)&&Number.isInteger(t.j));
 assert.equal(t.id,'t_'+t.i+'_'+t.j);
 assert.equal(t.path,'tiles/'+t.id);
 assert(!seen.has(t.id),'Repeated tile '+t.id);
 seen.add(t.id);
 const folder=join(root,t.path),tile=json(folder,'tile.json');
 assert.equal(tile.id,t.id);
 const spec=json(folder,'regions.json');
 assert.equal(spec.regions.length,t.regions);
 assert(t.regions>0&&t.regions<=24,t.id);
 const ids=new Set();
 for(const r of spec.regions){
  assert(!ids.has(r.id));ids.add(r.id);
  const base=join(folder,r.path);
  const records={};
  for(const path of ['manifest.json','asset.json','support.json']){
   records[path]=JSON.parse(check(base,{path,sha256:r.hashes[path]}).toString('utf8'));
  }
  const m=records['manifest.json'];
  assert.equal(m.pieces.length,r.modules,base);
  assert(r.modules<=96&&r.triangles[0]<=20000,base);
  for(const a of Object.values(m.assets)){
   for(const stage of ['intact','damaged','fractured']){
    assert(a.states[stage],base+' missing '+stage);
    check(base,a.states[stage]);states++;
   }
   assets++;
  }
  for(const path of ['lod1.glb','lod2.glb']){
   const lod=m.lods.find(l=>l.path===path);
   assert(lod,base+' missing '+path);check(base,lod);lods++;
  }
  modules+=r.modules;regions++;
 }
}
console.log('MAZAT TOWN ASSETS VERIFIED',JSON.stringify({tiles:seen.size,regions,modules,assets,states,lods}));
