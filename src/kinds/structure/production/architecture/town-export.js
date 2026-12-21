import {Quaternion,Vector3} from 'three';
import {TOWN_PLACES,TOWN_TILE,TOWN_ATTRIBUTION} from './town-places.js';
import {loadTown,townModel,townTile,clip} from './town.js';
import {compositionRows} from './kit.js';
import {buildRegionalKit} from './regions.js';
import {roadReach} from './roads.js';
// Exports a town as engine-ready tiles: each tile is a regional kit (the same
// format as an assembled architecture export) plus tile.json with its water
// volumes and the lines people walk along. town.json indexes the tiles.
//   town/town.json
//   town/tiles/t_<i>_<j>/regions.json, manifest.json, …, tile.json
const T=TOWN_TILE,encode=x=>new TextEncoder().encode(JSON.stringify(x));
const CAR=['street','main_street','country_road'];
// Sidewalk centre lines, as [lateral offset, height] per road type.
const WALKS={street:[[4.25,.24]],main_street:[[7.55,.24]],country_road:[[3.85,.08]],gravel_lane:[[0,.08]],footpath:[[0,.1]]};
function offsetLine(p,d){
 return p.map((q,i)=>{
  const a=p[Math.max(0,i-1)],b=p[Math.min(p.length-1,i+1)],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1;
  return [q[0]-dz/l*d,q[1]+dx/l*d,q[2]];
 });
}
// Walk lines of the whole town, world coordinates with heights.
function walkLines(m){
 const lines=[];
 for(const r of m.roads){
  const sides=r.type==='street'||r.type==='main_street'?{both:[1,-1],left:[1],right:[-1],none:[]}[r.sides]:[1];
  for(const [d,lift] of WALKS[r.type]??[])for(const s of d?sides:[0])lines.push(offsetLine(r.path,d*s).map(q=>[q[0],q[1],q[2]+lift]));
 }
 // Crosswalks: across each intersection arm, linking the sidewalks.
 for(const c of m.crossings){
  const reach=c.road==='main_street'?7.55:4.25,mid=(roadReach(c.road)+reach+2.5)/2+.5,a=c.rotation*Math.PI/180;
  for(const deg of c.kind==='cross'?[0,90,180,270]:[0,180,270]){
   const t=deg*Math.PI/180-a,along=[Math.cos(t),Math.sin(t)],across=[-along[1],along[0]],o=[c.at[0]+along[0]*mid,c.at[1]+along[1]*mid];
   lines.push([[o[0]-across[0]*reach,o[1]-across[1]*reach,c.y+.12],[o[0]+across[0]*reach,o[1]+across[1]*reach,c.y+.12]]);
  }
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
export async function exportTown(id,{seed=1,season='summer',area=null,spawn=null,write,progress=()=>{}}){
 const place=TOWN_PLACES[id];if(!place)throw Error('Unknown town');
 const data=await loadTown(id),m=townModel(id,data,seed);
 const [i0,j0,i1,j1]=area??[0,0,m.cols-1,m.rows-1];
 if(![i0,j0,i1,j1].every(Number.isInteger)||i0<0||j0<0||i1>=m.cols||j1>=m.rows||i0>i1||j0>j1)throw Error('Invalid town area');
 const lines=walkLines(m),tiles=[],total=(i1-i0+1)*(j1-j0+1);let done=0;
 for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
  const t=townTile(m,i,j,{season}),e=t.entries,folder='town/tiles/'+tileId(i,j)+'/';
  const kit=await buildRegionalKit({...e[0],building:e[0].options},{legacy:false,composition:e});
  // Godot reads the piece states and LOD proxies; current.glb is a preview only.
  for(const [p,b] of kit.files)if(!/(^|\/)current\.glb$/.test(p))await write(folder+p,b);
  const x0=i*T,z0=j*T,cx=x0+T/2,cz=z0+T/2,walk=[];
  for(const l of lines)for(const piece of clip(l,x0,z0,x0+T,z0+T))if(piece.length>1)walk.push(piece.map(q=>[+(q[0]-cx).toFixed(2),+q[2].toFixed(2),+(q[1]-cz).toFixed(2)]));
  const info={version:1,kind:'mazat-town-tile',id:tileId(i,j),i,j,origin:[cx,0,cz],water:waterVolumes(e),walk,stats:t.stats};
  await write(folder+'tile.json',encode(info));
  tiles.push({id:tileId(i,j),i,j,path:'tiles/'+tileId(i,j),origin:[cx,0,cz],buildings:t.stats.counts.building+t.stats.counts.shed,water:info.water.length>0,regions:kit.regionIndex.regions.length});
  progress(++done,total);
 }
 // Spawn on a main street sidewalk near the middle of the area, unless given.
 const mid=[(i0+i1+1)/2*T,(j0+j1+1)/2*T];
 const start=spawn??lines.flat().filter(q=>q[0]>=i0*T&&q[0]<(i1+1)*T&&q[1]>=j0*T&&q[1]<(j1+1)*T).sort((a,b)=>Math.hypot(a[0]-mid[0],a[1]-mid[1])-Math.hypot(b[0]-mid[0],b[1]-mid[1]))[0]??[mid[0],mid[1],m.height(...mid)];
 const index={version:1,kind:'mazat-town',id,name:place.name,attribution:TOWN_ATTRIBUTION,seed,season,tile:T,cols:m.cols,rows:m.rows,area:[i0,j0,i1,j1],datum:m.datum,
  spawn:[+start[0].toFixed(2),+(start[2]+1).toFixed(2),+start[1].toFixed(2)],tiles};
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
