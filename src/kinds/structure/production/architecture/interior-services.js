import {onFace} from './interior-space.js';
// Wires and pipes run along the walls under the ceiling and drop behind each
// fixture. A run stops at each face of a partition; the pair is one sleeve.
export const RUNS={
 power:{offset:.03,size:.04,height:2.56,material:'copper',tint:'#ba6335',role:'wire'},
 water:{offset:.09,size:.06,height:2.47,material:'copper',tint:'#368eb6',role:'pipe'}
};
const EPS=1e-6,key=p=>p.map(v=>Math.round(v*1000)).join('/');
// Service equipment, one bay on every floor at the same place.
export function bayParts(f){
 const p=(id,t,n,y,w,d,h,mat,on,extra)=>['bay_'+f+'_'+id,t,n,y,w,d,h,mat,on,extra],foot=f?0:.3;
 return [p('panel',.2,.13,1.05,.42,.14,.55,'steel','wall',{role:'panel',tint:'#344857'}),p('switches',.2,.12,1.62,.4,.12,.18,'plastic','wall',{role:'fuel',tint:'#edaf4b'}),
  p('wire',.2,.03,1.82,.04,.04,.76,'copper','wall',{role:'wire',tint:RUNS.power.tint}),
  p('pipe',-.25,.09,foot,.06,.06,2.55-foot,'copper','wall',{role:'pipe',tint:RUNS.water.tint}),p('valve',-.25,.17,1.05,.2,.08,.08,'steel','pipe',{role:'valve',tint:'#d44737'}),
  ...(f?[]:[p('supply',-.25,.12,0,.18,.18,.3,'steel','floor',{role:'supply'}),p('battery',.2,.22,0,.5,.3,.55,'steel','floor',{role:'generator',tint:'#526847'})])];
}
export const portColumn=(face,t,kind,y,base)=>{const r=RUNS[kind];return onFace(face,[t-r.size/2,t+r.size/2],[r.offset-r.size/2,r.offset+r.size/2],[base+y,base+r.height-r.size/2])};
// Lanes along every wall face, joined where they meet.
function network(level,kind,ports,blocked){
 const run=RUNS[kind],half=run.size/2,y=level.y+run.height,lanes=level.faces.map(f=>({...f,c:f.at+f.dir*run.offset})),edges=new Map(),points=new Map();
 const at=(lane,t)=>lane.axis==='u'?[t,lane.c]:[lane.c,t];
 const node=p=>{const k=key(p);if(!edges.has(k)){edges.set(k,[]);points.set(k,p)}return k};
 for(const lane of lanes){
  const stops=lanes.filter(o=>o.axis!==lane.axis&&o.c>lane.from-EPS&&o.c<lane.to+EPS&&lane.c>o.from-EPS&&lane.c<o.to+EPS).map(o=>o.c);
  for(const p of ports)if(p.face.axis===lane.axis&&p.face.at===lane.at&&p.face.dir===lane.dir)stops.push(p.t);
  const list=[...new Set(stops.map(v=>Math.round(v*1000)/1000))].sort((a,b)=>a-b);
  for(let i=1;i<list.length;i++){
   const [a,b]=[list[i-1],list[i]],through=level.walls.filter(w=>w.axis!==lane.axis&&w.line-.06>a-EPS&&w.line+.06<b+EPS&&lane.c>w.low-EPS&&lane.c<w.high+EPS);
   const box=onFace(lane,[a,b],[run.offset-half,run.offset+half],[y-half,y+half]);
   if(blocked(box,through.map(w=>'f'+level.f+'_part_'+w.id+'_')))continue;
   const p=node(at(lane,a)),q=node(at(lane,b)),cost=b-a+through.length*.5;
   edges.get(p).push({to:q,cost});edges.get(q).push({to:p,cost});
  }
 }
 return {edges,points,node:p=>key(at(lanes.find(l=>l.axis===p.face.axis&&l.at===p.face.at&&l.dir===p.face.dir),Math.round(p.t*1000)/1000))};
}
function shortest(net,sources,goal){
 const cost=new Map([...sources].map(k=>[k,0])),from=new Map(),open=new Set(sources);
 while(open.size){
  let at=null;for(const k of open)if(at===null||cost.get(k)<cost.get(at)-EPS)at=k;
  if(at===goal){const path=[at];while(from.has(path[0]))path.unshift(from.get(path[0]));return path}
  open.delete(at);
  for(const e of net.edges.get(at)??[]){const c=cost.get(at)+e.cost;if(c<(cost.get(e.to)??Infinity)-EPS){cost.set(e.to,c);from.set(e.to,at);open.add(e.to)}}
 }
 return null;
}
const feeder=(bay,kind)=>({kind,face:bay.face,t:bay.t+(kind==='power'?.2:-.25)});
// Low roofs and stairs can cut a wall off, so check before placing a fixture.
export function routable(level,bay,port,blocked){
 const root=feeder(bay,port.kind),net=network(level,port.kind,[root,port],blocked),a=net.node(root),b=net.node(port);
 return net.edges.has(a)&&net.edges.has(b)&&!!shortest(net,[a],b);
}
// Route every port on one floor back to the bay. `put` adds one finished box.
export function routeFloor(level,bay,ports,{put,blocked}){
 const connections=[];
 for(const kind of ['power','water']){
  const mine=ports.filter(p=>p.kind===kind);if(!mine.length)continue;
  const run=RUNS[kind],half=run.size/2,y=level.y+run.height,root=feeder(bay,kind);
  const net=network(level,kind,[root,...mine],blocked),start=net.node(root),via=new Map([[start,{pieces:['bay_'+level.f+'_'+(kind==='power'?'wire':'pipe')],sleeves:[]}]]);
  for(const port of mine){
   const goal=net.node(port),path=net.edges.has(goal)&&net.edges.has(start)?shortest(net,[...via.keys()],goal):null;
   if(!path)throw Error('No clear '+kind+' route to '+port.fixture);
   const chain=via.get(path[0]),pieces=[...chain.pieces],sleeves=[...chain.sleeves],pts=path.map(k=>net.points.get(k));
   let n=0;
   for(let i=1;i<pts.length;){
    const a=pts[i-1],along=Math.abs(pts[i][0]-a[0])>EPS?0:1;let j=i;
    while(j+1<pts.length&&Math.abs(pts[j+1][1-along]-a[1-along])<EPS)j++;
    const b=pts[j],sign=Math.sign(b[along]-a[along]);
    // Butt each piece against the last one, and cover the corner ahead.
    let [low,high]=[a[along]+sign*half,b[along]+sign*half].sort((p,q)=>p-q);
    const cuts=level.walls.filter(w=>(w.axis==='u'?1:0)===along&&w.line>low&&w.line<high&&a[1-along]>w.low-EPS&&a[1-along]<w.high+EPS).sort((p,q)=>sign*(p.line-q.line));
    const spans=[];let edge=sign>0?low:high;
    for(const w of cuts){spans.push([edge,w.line-sign*.06]);edge=w.line+sign*.06;sleeves.push(w.id)}
    spans.push([edge,sign>0?high:low]);
    for(const s of spans){
     const [p,q]=s.sort((x,z)=>x-z),c=a[1-along];if(q-p<.02)continue;
     const min=[0,y-half,0],max=[0,y+half,0];min[along*2]=p;max[along*2]=q;min[2-along*2]=c-half;max[2-along*2]=c+half;
     pieces.push(put('run_'+kind+'_'+port.fixture+'_'+n++,{min,max},run));
    }
    for(let k=i;k<=j;k++)via.set(path[k],{pieces:[...pieces],sleeves:[...sleeves]});
    i=j+1;
   }
   if(port.y<run.height-half-.02)pieces.push(put('drop_'+kind+'_'+port.fixture,portColumn(port.face,port.t,kind,port.y,level.y),run));
   connections.push({id:kind+':'+port.fixture,kind,floor:level.f,from:'bay_'+level.f,to:port.fixture,pieces,sleeves:[...new Set(sleeves)]});
  }
 }
 return connections;
}
