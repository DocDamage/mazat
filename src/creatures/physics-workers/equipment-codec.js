import * as T from 'three';
import {SurfaceField} from '../collision/surface.js';
import {CapsuleField,WorldContactField,solveEquipmentLocal} from '../collision/runtime.js';
import {snapshotWorkerWorld} from './world-registry.js';
import {rebuildWorld} from './world-codec.js';
const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const surfaceTrees=new WeakMap();
export function packPoints(points){
 const arr=new Float64Array(points.length*3);for(let i=0;i<points.length;i++)points[i].toArray(arr,i*3);return arr;
}
export function unpackPoints(arr){return Array.from({length:arr.length/3},(_,i)=>v().fromArray(arr,i*3))}
function packSurface(f){
 const data=new Float64Array(f.items.length*12);
 for(let i=0;i<f.items.length;i++){const t=f.items[i];t.tri.a.toArray(data,i*12);t.tri.b.toArray(data,i*12+3);t.tri.c.toArray(data,i*12+6);t.normal.toArray(data,i*12+9)}
 // Preserve the original BVH leaf traversal order and tree shape. Rebuilding
 // from a deformed pose could change tie-breaks and flip a contact normal.
 if(!surfaceTrees.has(f)){
  const index=new Map(f.items.map((item,i)=>[item,i]));
  const tree=n=>!n?null:n.items?{items:n.items.map(t=>index.get(t))}:{left:tree(n.left),right:tree(n.right)};
  surfaceTrees.set(f,tree(f.root));
 }
 return {kind:'surface',name:f.name,outward:f.outward,data,open:Uint8Array.from(f.items,t=>t.open??0),tree:surfaceTrees.get(f)};
}
function unpackSurface(x){
 const items=Array.from({length:x.data.length/12},(_,i)=>{
  const a=v().fromArray(x.data,i*12),b=v().fromArray(x.data,i*12+3),c=v().fromArray(x.data,i*12+6);
  return {tri:new T.Triangle(a,b,c),normal:v().fromArray(x.data,i*12+9),bounds:new T.Box3().setFromPoints([a,b,c]),open:x.open?.[i]??0};
 });
 const tree=n=>{
  if(!n)return null;const bounds=new T.Box3();
  if(n.items){const list=n.items.map(i=>items[i]);for(const t of list)bounds.union(t.bounds);return {bounds,items:list}}
  const left=tree(n.left),right=tree(n.right);bounds.union(left.bounds).union(right.bounds);return {bounds,left,right};
 };
 return Object.assign(Object.create(SurfaceField.prototype),{name:x.name,outward:x.outward,items,root:tree(x.tree),count:items.length});
}
export function packField(f){
 if(f instanceof SurfaceField)return packSurface(f);
 if(f instanceof CapsuleField)return {kind:'capsule',name:f.name,a:f.a.toArray(),b:f.b.toArray(),r:f.r};
 if(f instanceof WorldContactField){const world=snapshotWorkerWorld(f.world);if(world)return {kind:'world',world}}
 throw Error('Unsupported equipment field; use exact local collision');
}
export function unpackField(x){
 if(x.kind==='surface')return unpackSurface(x);
 if(x.kind==='capsule')return new CapsuleField(x,x.name);
 if(x.kind==='world')return new WorldContactField(rebuildWorld(x.world));
 throw Error('Unknown equipment field');
}
export function solveEquipmentJob(p){
 const base=unpackPoints(p.base),state=p.previous?{points:unpackPoints(p.previous),base:unpackPoints(p.oldBase)}:{};
 const result=solveEquipmentLocal({...p,base,state,contacts:p.fields.map(unpackField)});
 return {...result,points:packPoints(result.points)};
}
