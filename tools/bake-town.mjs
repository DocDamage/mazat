#!/usr/bin/env node
// Bakes one real place for the town generator from OpenStreetMap (Overpass API)
// and Mapzen Terrain Tiles into src/.../architecture/towns/<id>.js.
//   node tools/bake-town.mjs niagara_on_the_lake [--cache <dir>]
// Network only runs here, offline; the editor and tests use the baked file.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {decode} from 'fast-png';
import {TOWN_PLACES,TOWN_TILE,TOWN_ATTRIBUTION} from '../src/kinds/structure/production/architecture/town-places.js';

const id=process.argv[2],place=TOWN_PLACES[id];
if(!place){console.error('Usage: node tools/bake-town.mjs <'+Object.keys(TOWN_PLACES).join('|')+'> [--cache dir]');process.exit(1)}
const ci=process.argv.indexOf('--cache'),cache=ci>0?process.argv[ci+1]:path.join(os.tmpdir(),'mazat-town-cache');
fs.mkdirSync(cache,{recursive:true});
const [S,W,N,E]=place.bbox,bb=`${S},${W},${N},${E}`;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function overpass(name,query){
 const file=path.join(cache,id+'-'+name+'.json');
 if(fs.existsSync(file))return JSON.parse(fs.readFileSync(file,'utf8'));
 for(let t=0;t<6;t++){
  const r=await fetch('https://overpass-api.de/api/interpreter',{method:'POST',headers:{'User-Agent':'mazat-town-baker','Content-Type':'application/x-www-form-urlencoded'},body:'data='+encodeURIComponent('[out:json][timeout:110];('+query+');'+(name.startsWith('water')?'out geom;':'out geom('+bb+');'))});
  const text=await r.text();
  if(r.ok&&text.startsWith('{')){fs.writeFileSync(file,text);return JSON.parse(text)}
  console.log(name,'busy, retrying…');await sleep(20000);
 }
 throw Error('Overpass kept failing for '+name);
}
// Local metres: x east, z south, from the north-west corner.
const lat0=(S+N)/2,mx=Math.cos(lat0*Math.PI/180)*111320,mz=110540;
const X=lon=>(lon-W)*mx,Z=lat=>(N-lat)*mz;
const width=Math.ceil(X(E)/TOWN_TILE)*TOWN_TILE,height=Math.ceil(Z(S)/TOWN_TILE)*TOWN_TILE;
const dm=v=>Math.round(v*10);

// ---- Elevation from Terrarium PNG tiles (zoom 15) ----
async function elevation(step){
 const z=15,n=2**z,tx=lon=>(lon+180)/360*n,ty=lat=>{const r=lat*Math.PI/180;return (1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*n};
 const tiles=new Map();
 async function tile(x,y){
  const key=x+'_'+y;if(tiles.has(key))return tiles.get(key);
  const file=path.join(cache,'terrarium-'+z+'-'+key+'.png');
  if(!fs.existsSync(file)){const r=await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`);if(!r.ok)throw Error('Elevation tile '+key);fs.writeFileSync(file,Buffer.from(await r.arrayBuffer()))}
  const png=decode(fs.readFileSync(file)),c=png.channels,h=new Float32Array(256*256);
  for(let i=0;i<256*256;i++){const d=png.data;h[i]=d[i*c]*256+d[i*c+1]+d[i*c+2]/256-32768}
  tiles.set(key,h);return h;
 }
 async function at(lon,lat){
  const fx=tx(lon)*256-.5,fy=ty(lat)*256-.5,x0=Math.floor(fx),y0=Math.floor(fy),a=fx-x0,b=fy-y0;
  const px=async(px,py)=>(await tile(Math.floor(px/256),Math.floor(py/256)))[(py%256)*256+(px%256)];
  return (await px(x0,y0)*(1-a)+await px(x0+1,y0)*a)*(1-b)+(await px(x0,y0+1)*(1-a)+await px(x0+1,y0+1)*a)*b;
 }
 const cols=width/step+1,rows=height/step+1,values=[];
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++)values.push(Math.max(-80,Math.min(300,dm(await at(W+i*step/mx,N-j*step/mz)-place.waterLevel))));
 return {step,cols,rows,dm:values};
}

// ---- Water: scan each column from open water southward ----
// bodies: one list of member ways (full geometry) per water relation.
function waterMask(bodies,step){
 const segs=new Map();
 for(const [k,data] of bodies.entries()){
  const list=[];segs.set(k,list);
  for(const w of data.elements.filter(e=>e.type==='way'))for(let i=1;i<w.geometry.length;i++)list.push([X(w.geometry[i-1].lon),Z(w.geometry[i-1].lat),X(w.geometry[i].lon),Z(w.geometry[i].lat)]);
 }
 const cols=width/step,rows=height/step,top=Z(place.open),runs=[];
 const wet=Array.from({length:rows},()=>new Uint8Array(cols));
 for(let i=0;i<cols;i++){
  const x=(i+.5)*step;
  for(const [k,[rel,list]] of [...segs].entries()){
   // Crossings of this column, from far north (open lake: inside the first relation only).
   const zs=list.filter(([x0,,x1])=>(x0<=x)!==(x1<=x)).map(([x0,z0,x1,z1])=>z0+(x-x0)/(x1-x0)*(z1-z0)).filter(z=>z>=top).sort((a,b)=>a-b);
   let inside=k===0,c=0;
   for(let j=0;j<rows;j++){const z=(j+.5)*step;while(c<zs.length&&zs[c]<z){inside=!inside;c++}if(inside)wet[j][i]=1}
  }
 }
 for(const row of wet){const r=[];for(let i=0;i<cols;){if(!row[i]){i++;continue}let k=i;while(k<cols&&row[k])k++;r.push(i,k-i);i=k}runs.push(r)}
 return {step,cols,rows,runs};
}

// ---- Roads: split ways where they meet, keep junction nodes ----
const KEEP=new Set(['primary','secondary','tertiary','residential','unclassified','living_street','service','track','footway','path','pedestrian','cycleway','primary_link','secondary_link','tertiary_link']);
function roads(data,names){
 const ways=data.elements.filter(e=>e.type==='way'&&KEEP.has(e.tags?.highway)&&e.tags.area!=='yes'&&!['sidewalk','crossing'].includes(e.tags.footway)&&!['driveway','parking_aisle','drive-through'].includes(e.tags.service));
 const uses=new Map();for(const w of ways)w.nodes.forEach((n,i)=>uses.set(n,(uses.get(n)??0)+(i===0||i===w.nodes.length-1?1:2)));
 const nodeIndex=new Map(),nodes=[],out=[];
 const node=(nid,g)=>{if(!nodeIndex.has(nid)){nodeIndex.set(nid,nodes.length/2);nodes.push(dm(X(g.lon)),dm(Z(g.lat)))}return nodeIndex.get(nid)};
 for(const w of ways){
  const t=w.tags,name=t.name?names(t.name):-1;let cur=[],start=null;
  const flush=end=>{if(cur.length>=4)out.push({k:t.highway.replace('_link',''),...(t.service?{s:t.service}:{}),n:name,a:start,b:end,p:cur});cur=[];start=null};
  for(let i=0;i<w.nodes.length;i++){
   const g=w.geometry[i];
   if(!g){flush(null);continue}
   const split=uses.get(w.nodes[i])>=3||i===0||i===w.nodes.length-1;
   if(!cur.length)start=split?node(w.nodes[i],g):null;
   cur.push(dm(X(g.lon)),dm(Z(g.lat)));
   if(split&&cur.length>=4){flush(node(w.nodes[i],g));start=node(w.nodes[i],g);cur.push(dm(X(g.lon)),dm(Z(g.lat)))}
  }
  if(cur.length>=4)flush(null);
 }
 return {roads:out,nodes};
}
const ring=g=>{const p=[];for(const q of g??[]){if(!q)return null;p.push(dm(X(q.lon)),dm(Z(q.lat)))}if(p.length>=4&&p[0]===p.at(-2)&&p[1]===p.at(-1))p.length-=2;return p.length>=6?p:null};
function buildingKind(t){
 const b=t.building;
 if(['garage','garages','shed','carport'].includes(b))return 'shed';
 if(['church','chapel','cathedral'].includes(b)||t.amenity==='place_of_worship')return 'church';
 if(t.shop||['commercial','retail','hotel'].includes(b)||['restaurant','cafe','pub','bank'].includes(t.amenity)||t.tourism==='hotel')return 'shop';
 if(['house','detached','residential','semidetached_house','yes'].includes(b))return 'house';
 return 'other';
}
const AREAS={park:t=>t.leisure==='park'||t.leisure==='garden',grass:t=>['grass','recreation_ground','village_green'].includes(t.landuse)||t.natural==='grassland',wood:t=>t.natural==='wood'||t.landuse==='forest',vineyard:t=>t.landuse==='vineyard',cemetery:t=>t.landuse==='cemetery',pitch:t=>t.leisure==='pitch'||t.leisure==='golf_course',parking:t=>t.amenity==='parking'};

const nameList=[],nameIndex=new Map(),names=s=>{if(!nameIndex.has(s)){nameIndex.set(s,nameList.length);nameList.push(s)}return nameIndex.get(s)};
console.log('Fetching map data for',place.name,'…');
const road=await overpass('roads',`way[highway](${bb});`);
const built=await overpass('buildings',`way[building](${bb});`);
const land=await overpass('land',`way[landuse](${bb});way[leisure](${bb});node[natural=tree](${bb});way[natural][natural!=coastline](${bb});way[amenity=parking](${bb});`);
const water=[];for(const r of place.water)water.push(await overpass('water-'+r,`relation(${r});way(r)(${S},${W},${place.open},${E});`));
console.log('Sampling elevation…');
const elev=await elevation(8);
const {roads:roadList,nodes}=roads(road,names);
const buildings=[];
for(const e of built.elements){const p=e.type==='way'&&ring(e.geometry);if(!p)continue;const t=e.tags;buildings.push({k:buildingKind(t),...(+t['building:levels']>0?{l:Math.min(4,Math.round(+t['building:levels']))}:{}),...(t.name?{n:names(t.name)}:{}),p})}
const trees=[],areas=[];
for(const e of land.elements){
 const t=e.tags??{};
 if(e.type==='node'&&t.natural==='tree'){trees.push(dm(X(e.lon)),dm(Z(e.lat)));continue}
 if(t.natural==='tree_row'&&e.geometry){for(let i=1;i<e.geometry.length;i++){const a=e.geometry[i-1],b=e.geometry[i];if(!a||!b)continue;const ax=X(a.lon),az=Z(a.lat),bx=X(b.lon),bz=Z(b.lat),l=Math.hypot(bx-ax,bz-az);for(let s=0;s<l;s+=8)trees.push(dm(ax+(bx-ax)*s/l),dm(az+(bz-az)*s/l))}continue}
 const k=Object.keys(AREAS).find(k=>AREAS[k](t)),p=k&&ring(e.geometry);if(p)areas.push({k,p});
}
const data={id,name:place.name,attribution:TOWN_ATTRIBUTION,baked:new Date().toISOString().slice(0,10),size:[width,height],tile:TOWN_TILE,
 elevation:elev,water:waterMask(water,2),nodes,roads:roadList,buildings,trees,areas,names:nameList};
const file=path.resolve('src/kinds/structure/production/architecture/towns/'+id+'.js');
fs.mkdirSync(path.dirname(file),{recursive:true});
fs.writeFileSync(file,'// Baked by tools/bake-town.mjs. '+TOWN_ATTRIBUTION+'\nexport default '+JSON.stringify(data)+';\n');
console.log(`Wrote ${path.relative(process.cwd(),file)}: ${width}×${height} m, ${roadList.length} road pieces, ${buildings.length} buildings, ${trees.length/2} trees, ${areas.length} areas, ${(fs.statSync(file).size/1024).toFixed(0)} KB`);
