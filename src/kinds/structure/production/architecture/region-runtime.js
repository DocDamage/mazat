import {toon} from './skin/toon.js';
// Ordered region graph. All coordinates are in the same world frame. A support
// may have several alternative parents, which must all fail before it falls.
import {loadWallPreview} from '../wall-preview.js';
export function regionalLoader(kit){
 const segments=kit.sections??[{id:'main',kit,links:[]}];
 const rooms=segments.map(({id,links,kit})=>({
  id,links,kit,key:id==='main'?'room_a':'region_'+id
 }));
 const loader=async(key='room_a')=>{
  const row=rooms.find(x=>x.key===key);
  if(!row)throw Error('Unknown building region');
  const result=await loadWallPreview(row.kit);
  try{
   if(row.kit.district){
    const {districtPreview}=await import('./skin/finish/district-preview.js');
    districtPreview(result.room,row.kit.district);
   }
   if(kit.skinPreview)toon(result.room);
   if(row.kit.finish){
    const {attachFinish}=await import('./skin/finish/preview.js');
    attachFinish(result.room,row.kit.finish);
   }
  }catch(e){result.room.dispose();throw e}
  return result;
 };
 loader.regions=rooms;
 return loader;
}
export function bindRegions(session,regions){
 if(!regions?.length)return;
 const byId=new Map(),links=[];
 for(const {key,id,links:edges} of regions){
  const e=session.rooms.get(key),sources=new Map();
  if(!e||byId.has(id)||session.coldRooms.has(key))throw Error('Building region unavailable');
  for(const edge of edges){
   const parent=byId.get(edge.region??'main');
   if(!parent?.rt.maximum.has(edge.source)||!e.rt.maximum.has(edge.id))throw Error('Invalid inter-region link');
   if(!sources.has(edge.id))sources.set(edge.id,[]);
   sources.get(edge.id).push({entry:parent,id:edge.source});
  }
  for(const [piece,parents] of sources)links.push({e,piece,parents});
  byId.set(id,e);
 }
 if(links.length){
  session.bridges=links;
  session.bridgeTime=0;session.bridgeIndex=0;
 }
}
export function unsupported({e,piece,parents}){
 return e.rt.health.get(piece)>0&&parents.every(p=>p.entry.rt.health.get(p.id)<=0);
}
export function stepRegions(s,dt){
 if(!s.bridges?.length)return;
 s.bridgeTime+=dt;
 if(s.bridgeTime<.05)return;
 s.bridgeTime=0;
 // One cascade admission at a time. Transfer heat without changing a pending
 // transaction's revision. Fire and impact solve through the live runtime.
 for(let n=0;n<Math.min(12,s.bridges.length);n++){
  const link=s.bridges[s.bridgeIndex++%s.bridges.length],{e,piece,parents}=link;
  if(e.task||e.rt.inFlight||e.rt.health.get(piece)<=0)continue;
  if(unsupported(link)){
   const at=e.meshes.get(piece).getWorldPosition(e.meshes.get(piece).position.clone()).toArray();
   const event={eventId:'region-'+(++s.serial),point:at,normal:[0,1,0],impulse:[0,-2,0],
    operations:[{id:piece,amount:4*e.rt.maximum.get(piece)}]};
   e.task=e.rt.submit(event).catch(err=>{if(!s.closed)s.error=err.message}).finally(()=>{e.task=null});
   break;
  }
  for(const {entry,id} of parents){
   if(entry.rt.inFlight||entry.task||entry.rt.health.get(id)<=0)continue;
   const a=entry.rt.thermal.states.get(id)?.heat??0,b=e.rt.thermal.states.get(piece)?.heat??0;
   if(a>.5&&a>b+.1)e.rt.exposeHeat(piece,.04);
   if(b>.5&&b>a+.1)entry.rt.exposeHeat(id,.04);
  }
 }
}
