import test from 'node:test';
import assert from 'node:assert/strict';
import {SURFACES,paintSurface,factor,isSurface} from '../../src/kinds/structure/production/architecture/surfaces/library.js';
import {partsMesh} from '../../src/kinds/structure/production/architecture/surfaces/parts-mesh.js';
import * as F from '../../src/kinds/structure/production/architecture/surfaces/fittings.js';
import {garden} from '../../src/kinds/structure/production/architecture/surfaces/garden.js';
import {checkFinish} from '../../src/kinds/structure/production/architecture/surfaces/finish.js';
import {facesFrom,closed,volume,split} from '../../src/kinds/structure/advanced/live-cut.js';
import {Vector3,BufferGeometry,BufferAttribute} from 'three';
const solid=(size,form,lod)=>{const m=partsMesh(size,form,lod),g=new BufferGeometry();g.setAttribute('position',new BufferAttribute(new Float32Array(m.pos),3));g.setAttribute('normal',new BufferAttribute(new Float32Array(m.nor),3));g.setAttribute('uv',new BufferAttribute(new Float32Array(m.uv??m.pos.length/3*2),2));g.setIndex(m.slots.flat());return g};
const made={louvre:[[.42,1.6,.05],F.louvre(.42,1.6,.05)],planked:[[1,2.1,.06],F.planked(1,2.1,.06,{ring:true})],panelled:[[1,2.1,.06],F.panelled(1,2.1,.06)],sash:[[1,1.4,.06],F.sash(1,1.4,.06,{cols:3,rows:4})],
 lantern:[[.3,.62,.4],F.lantern(.3,.62,.4)],case:[[1.6,2.7,.16],F.doorCase(1.6,2.7,.16,{w:1,h:2.1})],arch:[[1.5,2.4,.1],F.archStones(1.5,2.4,.1,{w:1,spring:1.7,rise:.36})],box:[[1.2,.52,.36],F.flowerBox(1.2,.52,.36,3)],
 corbel:[[.2,.6,.16],F.corbel(.2,.6,.16)],steps:[[1.7,.3,.9],F.steps(1.7,.3,.9,3)],pier:[[.8,1.1,.8],F.pier(.8,1.1)],post:[[.5,1.6,.5],F.taperPost(.5,1.6)],bracket:[[.13,.56,.5],F.bracket(.13,.56,.5)],curtains:[[1,1.4,.05],F.curtains(1,1.4,.05)],
 pot:[[.25,.4,.25],F.pot(.25,.4)],ridge:[[3,.2,.34],F.ridgeTiles(3,.2,.34)],carving:[[2.9,.22,.04],F.carving(2.9,.22,.04)],cheek:[[.4,.48,.78],F.cheek(.4,.48,.78)]};
test('every fitting is a set of sealed solids inside its module',()=>{
 for(const [name,[size,m]] of Object.entries(made)){
  if(m.finish)checkFinish(m.finish);
  let last=Infinity;
  for(const lod of [0,1,2]){const g=solid(size,m.form,lod),f=facesFrom(g);assert(closed(f),name+' leaks at '+lod);assert(volume(f)>1e-5,name+' is inside out');assert(f.length<=last,name);last=f.length;
   g.computeBoundingBox();for(const k of [0,1,2])assert(Math.max(-g.boundingBox.min.getComponent(k),g.boundingBox.max.getComponent(k))<=size[k]/2+1e-4,name+' leaves its module')}
 }
});
test('a pair of curtains breaks when cut down the middle',()=>{
 const f=facesFrom(solid([1,1.4,.05],F.curtains(1,1.4,.05).form,0)),n=new Vector3(1,0,.2).normalize();
 assert(split(f,new Vector3(.0002,0,0),n,3));
});
test('a part that leaves its module is refused',()=>{
 assert.throws(()=>partsMesh([.2,.2,.2],{parts:[{p:'prism',pts:[[-.1,-.1],[.3,-.1],[.3,.1],[-.1,.1]],z:[-.1,.1]}]}),/leaves its module/);
});
test('painted surfaces are seamless, repeatable and keep the colour they are given',()=>{
 for(const id of Object.keys(SURFACES)){
  const a=paintSurface(id,64),b=paintSurface(id,64);assert.deepEqual(a.albedo,b.albedo);
  const s=SURFACES[id];for(let i=0;i<9;i++){const t=(i+.37)/9,p=s.at(1e-7,t),q=s.at(1-1e-7,t),u=s.at(t,1e-7),v=s.at(t,1-1e-7);assert(Math.abs(p.h-q.h)<.02&&Math.abs(p.gain-q.gain)<.12,id+' has a seam across');assert(Number.isFinite(u.gain)&&Number.isFinite(v.gain))}
  for(let i=2;i<a.normal.length;i+=3)assert(a.normal[i]>127,id+' relief points inwards');
 }
 assert(isSurface('slate')&&!isSurface('toString'));assert.deepEqual(factor('brick',[.2,.1,.1]),[1,1,1]);
});
test('yards are complete models apart from any kit',()=>{
 for(const kind of ['colonial','craftsman','medieval_european']){
  const {bytes,triangles}=garden(kind,{porch:kind==='craftsman'}),v=new DataView(bytes.buffer,bytes.byteOffset),doc=JSON.parse(new TextDecoder().decode(bytes.subarray(20,20+v.getUint32(12,true))));
  assert(triangles>1e5&&triangles<6e5);assert(doc.accessors.every(a=>a.count>0));assert(doc.materials.every(m=>isSurface(m.extras.surface)));
  assert.deepEqual(garden(kind,{porch:kind==='craftsman'}).bytes,bytes);
 }
});
