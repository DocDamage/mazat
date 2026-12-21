import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {selection,selections} from '../../src/kinds/structure/production/architecture/catalog.js';
import {buildArchitectureKit} from '../../src/kinds/structure/production/architecture/kit.js';
import {landscapePlan,terrainHeight,carveTerrain,TERRAIN,TERRAIN_SIZES,WATER} from '../../src/kinds/structure/production/architecture/landscape.js';
import {heightfieldGeometry} from '../../src/kinds/structure/production/architecture/mesh.js';
import {loadAuthoredRoom} from '../../src/kinds/structure/production/authored-room.js';
import {closed,facesFrom,volume} from '../../src/kinds/structure/advanced/live-cut.js';
import {fractureGeometry} from '../../src/kinds/structure/advanced/live-fracture.js';

const pick=type=>selection(type,'modern','standard',null);
const outline=r=>{const q=new T.Quaternion(...r.rotation);return r.points.map(([x,z])=>new T.Vector3(x,0,z).applyQuaternion(q).add(new T.Vector3(...r.center)))};
const area=p=>Math.abs(p.reduce((a,q,i)=>{const r=p[(i+1)%p.length];return a+q.x*r.z-r.x*q.z},0))/2;
const star=[[0,-10],[3,-3],[10,-2],[4,3],[6,10],[0,5],[-6,10],[-4,3],[-10,-2],[-3,-3]];

test('terrain and water are their own categories and stay out of the stock library',()=>{
 for(const t of Object.keys(TERRAIN))assert.equal(pick(t).category,'terrain');
 for(const t of Object.keys(WATER))assert.equal(pick(t).category,'water');
 assert.ok(![...selections()].some(s=>s.category==='terrain'||s.category==='water'));
});

test('heightfield tiles are sealed at every LOD and live fracture can cut them',()=>{
 const H=Array.from({length:17*17},(_,k)=>Math.sin(k%17/3)+Math.cos(Math.floor(k/17)/4));
 const ref=volume(facesFrom(heightfieldGeometry(H,16,16,6,16)));
 for(const lod of [0,1,2]){const f=facesFrom(heightfieldGeometry(H,16,16,6,16,lod));assert.ok(closed(f),'lod '+lod);assert.ok(Math.abs(volume(f)-ref)/ref<.01)}
 const r=fractureGeometry(heightfieldGeometry(H,16,16,6,16),{hit:new T.Vector3(0,1,0),normal:new T.Vector3(0,1,0),kind:'stone',count:5,budget:3000,seed:2});
 assert.ok(r?.fragments.length>1);
 assert.throws(()=>heightfieldGeometry(H.slice(1),16,16,6,16),/heightfield/);
});

test('every terrain type builds a seamless, loadable kit at every size',async()=>{
 for(const type of Object.keys(TERRAIN))for(const size of TERRAIN_SIZES){
  const rows=landscapePlan(pick(type),{size,seed:5});
  assert.equal(rows.length,(size/16)**2);
  // Neighbouring tiles share their edge heights exactly.
  const at=(r,i,j)=>r.heights[j*17+i]+r.center[1];
  for(const r of rows){
   const right=rows.find(o=>Math.abs(o.center[0]-r.center[0]-16)<1e-6&&Math.abs(o.center[2]-r.center[2])<1e-6);
   if(right)for(let j=0;j<=16;j++)assert.ok(Math.abs(at(r,16,j)-at(right,0,j))<1e-3,type+' seam');
   assert.equal(r.surface,'ground');
  }
 }
 for(const type of ['hills','mountainside']){
  const k=await buildArchitectureKit({...pick(type),building:{size:64,seed:9}},{legacy:false});
  const {room}=await loadAuthoredRoom(k.manifest,k.profile,k.files.get('current.glb'));
  assert.equal(room.triangleCount,k.triangles[0]);
  assert.ok(k.manifest.pieces.every(p=>p.surface==='ground'));
 }
});

test('the same seed gives the same ground; a new seed gives a similar variation',()=>{
 const a=terrainHeight('hills',{seed:4,size:32}),b=terrainHeight('hills',{seed:4,size:32}),c=terrainHeight('hills',{seed:5,size:32});
 const pts=Array.from({length:50},(_,i)=>[(i*7.3)%32-16,(i*3.1)%32-16]);
 assert.deepEqual(pts.map(p=>a(...p)),pts.map(p=>b(...p)));
 assert.ok(pts.some(p=>Math.abs(a(...p)-c(...p))>.2));
 const range=f=>{const v=pts.map(p=>f(...p));return Math.max(...v)-Math.min(...v)};
 assert.ok(range(c)>range(a)/3&&range(c)<range(a)*3);
});

test('baked elevation from a real place drives the terrain',()=>{
 const values=Array.from({length:9},(_,k)=>k);
 const rows=landscapePlan(pick('flat_ground'),{size:16,heights:{cells:2,values}});
 const r=rows[0],at=(i,j)=>r.heights[j*17+i]+r.center[1];
 assert.ok(Math.abs(at(0,0)-0)<1e-3&&Math.abs(at(16,16)-8)<1e-3&&Math.abs(at(8,8)-4)<1e-3);
 assert.throws(()=>landscapePlan(pick('flat_ground'),{size:16,heights:{cells:2,values:values.slice(1)}}),/baked/);
});

test('water bodies build sealed kits with swimmable water tagged for engines',async()=>{
 for(const [type,building] of [['lake',{outline:star,shore:'rock'}],['lake',{shore:'none'}],['river',{path:[[-30,0],[0,8],[30,0]]}],['canal',{}],['beach',{width:20}]]){
  const k=await buildArchitectureKit({...pick(type),building},{legacy:false});
  assert.ok(k.rows.length<=96,type);
  const {room}=await loadAuthoredRoom(k.manifest,k.profile,k.files.get('current.glb'));
  assert.equal(room.triangleCount,k.triangles[0]);
  assert.ok(k.manifest.pieces.some(p=>p.surface==='water'),type);
 }
});

test('a lake of any simple outline is filled exactly, with its shore outside the water',()=>{
 const rows=landscapePlan(pick('lake'),{outline:star,shore:'sand'}),water=rows.filter(r=>r.surface==='water'),shore=rows.filter(r=>r.id.endsWith('shore'));
 const want=area(star.map(([x,z])=>({x,z})));
 assert.ok(Math.abs(water.reduce((a,r)=>a+area(outline(r)),0)-want)<1e-3);
 // Every shore slab lies outside the water: its centre is not inside the star.
 const inside=(x,z)=>{let c=false;for(let i=0,j=star.length-1;i<star.length;j=i++){const [xi,zi]=star[i],[xj,zj]=star[j];if((zi>z)!==(zj>z)&&x<(xj-xi)*(z-zi)/(zj-zi)+xi)c=!c}return c};
 for(const r of shore){const o=outline(r),cx=o.reduce((a,p)=>a+p.x,0)/o.length,cz=o.reduce((a,p)=>a+p.z,0)/o.length;assert.ok(!inside(cx,cz),r.id)}
 assert.throws(()=>landscapePlan(pick('lake'),{outline:[[-5,-5],[5,5],[5,-5],[-5,5]]}),/crosses/);
 assert.throws(()=>landscapePlan(pick('lake'),{outline:[[0,0],[1,0],[0,1]]}),/small/);
});

test('water carves its basin and banks into the terrain under it, wherever both are placed',()=>{
 const hills={...pick('hills'),position:[4,0,-3],rotation:30,options:{size:32,seed:2}};
 const lake={...pick('lake'),position:[0,1,0],rotation:0,options:{outline:[[-6,-4],[6,-5],[8,3],[-5,5]],shore:'sand'}};
 const river={...pick('river'),position:[0,1,10],rotation:90,options:{path:[[-8,0],[8,0]],width:5}};
 const [t]=carveTerrain([hills,lake,river]);
 assert.equal(t.options.basins.length,2);
 const rows=landscapePlan(pick('hills'),t.options),a=-30*Math.PI/180;
 // Ground height of the carved terrain at a world point, read from its tiles.
 const ground=(wx,wz)=>{
  const dx=wx-4,dz=wz+3,lx=dx*Math.cos(-a)-dz*Math.sin(-a),lz=dx*Math.sin(-a)+dz*Math.cos(-a);
  const r=rows.find(r=>Math.abs(lx-r.center[0])<=8&&Math.abs(lz-r.center[2])<=8),i=Math.round((lx-r.center[0]+8)),j=Math.round((lz-r.center[2]+8));
  return r.heights[j*17+i]+r.center[1];
 };
 const plain=landscapePlan(pick('hills'),{size:32,seed:2});
 assert.ok(Math.abs(ground(0,0)+1.5)<.05,'lake bed');
 assert.ok(Math.abs(ground(0,10)+1)<.05,'river bed');
 assert.ok(Math.abs(ground(0,-6.5)-1.1)<.05,'lake shore');
 assert.ok(plain.some((r,k)=>r.heights.some((h,m)=>Math.abs(h+r.center[1]-rows[k].heights[m]-rows[k].center[1])<1e-6)),'far ground untouched');
 // Moving the water away clears the basins again.
 const [moved]=carveTerrain([t,{...lake,position:[60,1,60]}]);
 assert.equal(moved.options.basins,undefined);
 assert.throws(()=>landscapePlan(pick('hills'),{basins:[{kind:'blob'}]}),/basins/);
 // The outer corner of a river bend is still river bed, not a wedge of ground.
 const bend=[{kind:'line',points:[[-10,0],[0,0],[0,10]],water:[-2.5,2.5],banks:[-4.5,4.5],level:0,bank:.2,floor:-.5}];
 const r=landscapePlan(pick('hills'),{size:16,seed:1,basins:bend})[0];
 assert.ok(Math.abs(r.heights[7*17+9]+r.center[1]+.5)<1e-3,'bend');

});
