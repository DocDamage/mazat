import {assignLots} from './skin/lots.js';
import {approveBlock} from './skin/block.js';
import {Quaternion,Vector3} from 'three';
import {TOWN_PLACES,TOWN_TILE,TOWN_ATTRIBUTION} from './town-places.js';
import {loadTown,townModel,townTile,clip} from './town.js';
import {compositionRows} from './kit.js';
import {buildRegionalKit} from './regions.js';
import {walkLines} from './town-walks.js';
// Exports a town as engine-ready tiles: each tile is a regional kit (the same
// format as an assembled architecture export) plus tile.json with its water
// volumes and the lines people walk along. town.json indexes the tiles.
//   town/town.json
//   town/tiles/t_<i>_<j>/regions.json, manifest.json, …, tile.json
const T=TOWN_TILE,encode=x=>new TextEncoder().encode(JSON.stringify(x));
// Trace walk segments on the actual top faces. This also follows the
// narrowing sidewalks on the fork, the turning court and the graded landing.
export function fittedWalk(kit,cx,cz){
 const lines=[];
 for(const {kit:k} of kit.sections)for(const r of k.rows){
  if(!/^p\d+_s\d+_(walk[LR]|shoulder[LR]|lane|path)$/.test(r.id)||r.points?.length!==4)continue;
  const lift=r.lift??[0,0,0,0],top=r.center[1]+r.size[1]/2-Math.max(...lift);
  const mid=(i,j)=>[cx+r.center[0]+(r.points[i][0]+r.points[j][0])/2,
   cz+r.center[2]+(r.points[i][1]+r.points[j][1])/2,top+(lift[i]+lift[j])/2];
  lines.push([mid(0,3),mid(1,2)]);
 }
 return lines;
}
// Water volumes of a tile: each water slab's outline and surface, tile-local.
function waterVolumes(entries){
 const out=[];
 for(const r of compositionRows(entries,{regional:true})){
  if(r.surface!=='water')continue;
  const q=new Quaternion(...r.rotation),c=new Vector3(...r.center);
  const points=r.points.map(([x,z])=>{const v=new Vector3(x,0,z).applyQuaternion(q).add(c);return [+v.x.toFixed(3),+v.z.toFixed(3)]});
  out.push({id:r.id,points,top:+(r.center[1]+r.size[1]/2).toFixed(3)});
 }
 return out;
}
export const tileId=(i,j)=>'t_'+i+'_'+j;
// write(path,bytes) is awaited for every file; progress(done,total) after each tile.
export async function exportTown(id,{seed=1,season='summer',area=null,spawn=null,lots=[],district=false,write,progress=()=>{}}){
 const place=TOWN_PLACES[id];if(!place)throw Error('Unknown town');
 const data=await loadTown(id),plain=townModel(id,data,seed),m=assignLots(plain,lots);
 const [i0,j0,i1,j1]=area??[0,0,m.cols-1,m.rows-1];
 if(![i0,j0,i1,j1].every(Number.isInteger)||i0<0||j0<0||i1>=m.cols||j1>=m.rows||i0>i1||j0>j1)throw Error('Invalid town area');
 for(const h of m.houses)if(h.skinEntry){
  const [i,j]=h.c.map(n=>Math.floor(n/T));
  if(i<i0||i>i1||j<j0||j>j1)throw Error('Reviewed lot outside selected area');
 }
 // Refuse a block that does not fit before the first file is written.
 const block=approveBlock(plain,lots);
 const lines=walkLines(m),crossings=walkLines(m,[]),tiles=[],total=(i1-i0+1)*(j1-j0+1);let done=0;
 for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
  const t=townTile(m,i,j,{season}),e=t.entries,folder='town/tiles/'+tileId(i,j)+'/';
  const kit=await buildRegionalKit({...e[0],building:e[0].options},{legacy:true,composition:e});
  if(district){
   const {coatDistrict}=await import('./skin/finish/district.js');
   coatDistrict(kit);
  }
  // Godot reads the piece states and LOD proxies; current.glb is a preview only.
  for(const [p,b] of kit.files)if(!/(^|\/)current\.glb$/.test(p))await write(folder+p,b);
  const x0=i*T,z0=j*T,cx=x0+T/2,cz=z0+T/2,walk=[];
  const navigation=e.some(v=>v.options?.repair)?crossings.concat(fittedWalk(kit,cx,cz)):lines;
  for(const l of navigation)for(const piece of clip(l,x0,z0,x0+T,z0+T))if(piece.length>1)walk.push(piece.map(q=>[+(q[0]-cx).toFixed(2),+q[2].toFixed(2),+(q[1]-cz).toFixed(2)]));
  const bindings=[];
  for(const [slot,entry] of e.entries()){
   if(!entry.uid)continue;
   const prefix='p'+slot+'_';
   for(const section of kit.sections)for(const row of section.kit.rows)if(row.id.startsWith(prefix)){
    bindings.push({logical:entry.uid+'/base/'+row.id.slice(prefix.length),section:section.id,runtime:row.id});
   }
  }
  const info={...(bindings.length?{bindings}:{}),version:1,kind:'mazat-town-tile',id:tileId(i,j),i,j,origin:[cx,0,cz],water:waterVolumes(e),walk,stats:t.stats};
  await write(folder+'tile.json',encode(info));
  tiles.push({id:tileId(i,j),i,j,path:'tiles/'+tileId(i,j),origin:[cx,0,cz],buildings:t.stats.counts.building+t.stats.counts.shed,water:info.water.length>0,regions:kit.regionIndex.regions.length});
  progress(++done,total);
 }
 // Spawn on a main street sidewalk near the middle of the area, unless given.
 const mid=[(i0+i1+1)/2*T,(j0+j1+1)/2*T];
 const start=spawn??lines.flat().filter(q=>q[0]>=i0*T&&q[0]<(i1+1)*T&&q[1]>=j0*T&&q[1]<(j1+1)*T).sort((a,b)=>Math.hypot(a[0]-mid[0],a[1]-mid[1])-Math.hypot(b[0]-mid[0],b[1]-mid[1]))[0]??[mid[0],mid[1],m.height(...mid)];
 const index={version:1,kind:'mazat-town',id,name:place.name,attribution:TOWN_ATTRIBUTION,seed,season,tile:T,cols:m.cols,rows:m.rows,area:[i0,j0,i1,j1],datum:m.datum,
  spawn:[+start[0].toFixed(2),+(start[2]+1).toFixed(2),+start[1].toFixed(2)],tiles};
 if(block.length)await write('town/lots.json',encode({version:1,kind:'mazat-town-lots',town:id,seed,lots:block.map(({problems,tile,...l})=>({...l,tile:tileId(...tile)}))}));
 await write('town/town.json',encode(index));
 return index;
}
// A ready-to-open Godot 4 project: the structure runtime, the town and a
// demo scene to walk it. runtime maps add-on paths to bytes
// (addons/mazat_structures/…), as godotRuntimeFiles gives them.
export async function exportGodotTown(id,{runtime,write,...options}){
 if(!(runtime instanceof Map)||!runtime.has('addons/mazat_structures/town_world.gd'))throw Error('Godot runtime files are missing');
 const place=TOWN_PLACES[id];if(!place)throw Error('Unknown town');
 const text=s=>new TextEncoder().encode(s);
 for(const [p,b] of runtime)await write(p,b);
 const index=await exportTown(id,{...options,write});
 const name=place.name.replace(/["\\]/g,'');
 await write('project.godot',text(`; Exported by Mazat. Open this folder in Godot 4.4 or later.
config_version=5

[application]
config/name="${name}"
run/main_scene="res://town_demo.tscn"
config/features=PackedStringArray("4.4", "Forward Plus")

[display]
window/size/viewport_width=1600
window/size/viewport_height=900

[rendering]
renderer/rendering_method="forward_plus"
`));
 await write('town_demo.tscn',text(`[gd_scene load_steps=2 format=3]

[ext_resource type="Script" path="res://addons/mazat_structures/town_demo.gd" id="1"]

[node name="Town" type="Node3D"]
script = ExtResource("1")
`));
 // Tiles load their GLB files directly; keep Godot from importing 100 000 of them.
 await write('town/.gdignore',text(''));
 const [i0,j0,i1,j1]=index.area;
 await write('README.txt',text(`${place.name}, generated by Mazat (seed ${index.seed}, ${index.season}).
${index.tiles.length} tiles of ${index.tile} m (${(i1-i0+1)*index.tile} x ${(j1-j0+1)*index.tile} m).

Open this folder in Godot 4.4 or later and press F5 (Run Project).
WASD walk, Shift run, Space jump or swim up, mouse look (click to capture,
Esc to release), E opens and closes doors, F or a click hits a wall.

Your characters: select the Town node in town_demo.tscn and drop an imported
VRM or GLB scene into Player Character and Townsfolk Characters. Animations
whose names contain idle, walk, run or swim are played when present.

Tiles stream in around the player (View Tiles: 1 keeps 3 x 3 loaded). Every
building, road, tree and the ground is destructible; damage is kept when a
tile unloads. town_world.gd has save_town() and restore_town() for saves.

Check the export headless:
  godot --headless --path . --script addons/mazat_structures/verify_town.gd

For a shipped game build, copy the town folder next to the executable and
set Town Folder to its absolute path: the export filter skips town/.

${TOWN_ATTRIBUTION}
`));
 return index;
}
