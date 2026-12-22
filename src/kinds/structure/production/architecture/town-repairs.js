// Source-local fitting rules. Never snap arbitrary user roads or approved lots.
const length=([x,z])=>Math.hypot(x,z);
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]];
const unit=p=>p.map(x=>x/length(p));
const mix=(a,b,t)=>a.map((v,k)=>v+(b[k]-v)*t);
const left=([x,z])=>[-z,x];
const at=(p,d,k)=>[p[0]+k*d[0],p[1]+k*d[1]];
export function parcelFor(h){
 if(h.skinEntry||h.options.skin)return null;
 // Check both placement and shape so reordering the bake cannot retarget a repair.
 for(const [x,z,n,kind] of [[930.4,676.3,6,'retail_wing'],[218.15,736.1,8,'courtyard_house'],[1084.05,784,4,'retail_strip']]){
  if(length(sub(h.c,[x,z]))<.001&&h.outline.length===n)return kind;
 }
 return null;
}
function bevel(path,reach){
 const [a,b,c]=path;
 return [a,mix(b,a,reach/length(sub(a,b))),mix(b,c,reach/length(sub(c,b))),c];
}
function loopSections(path){
 const pts=path.slice(0,-1),n=pts.length;
 const centre=[0,1].map(k=>pts.reduce((t,p)=>t+p[k],0)/n);
 const steps=[];
 for(const [i,p] of pts.entries()){
  const a=pts[(i+n-1)%n],b=pts[(i+1)%n];
  const before=left(unit(sub(p,a))),after=left(unit(sub(b,p)));
  const det=before[0]*after[1]-before[1]*after[0];
  if(det>=-1e-5)throw Error('Turning court requires a clockwise convex loop');
  // The outside is a full gravel shoulder. A smaller raised-ground island
  // replaces the folded inside mitres of a constant-width strip.
  for(const [q,d] of [[a,before],[b,after]]){
   const near=mix(p,q,.18);
   steps.push([at(near,d,1.8),mix(centre,near,.22)]);
  }
 }
 // Join the two offsets at every corner and preserve the mapped centre line.
 return [...steps,steps[0]];
}
function queenSections(path){
 const [outer,,guide,arm]=path;
 const tangent=unit(sub(guide,arm)),normal=left(tangent);
 const xy=(x,z)=>at(at(arm,tangent,x),normal,z);
 const incoming=unit(sub(outer,path[1])),across=left(incoming);
 // The two ends use the exact width and heading of the existing tee and exit.
 // Intermediate sections avoid extending the tee tangent through a storefront.
 return [
  [xy(0,9.15),xy(0,-9.15)],
  [xy(.58,9.62),xy(2.7,-3.45)],
  [xy(.8,10.82),xy(5.6,2.9)],
  [xy(.64,16.29),xy(8.4,11.72)],
  [at(outer,across,9.15),at(outer,across,-9.15)]
 ];
}
export function specialRoute(type,path,position,i,j){
 if(type==='footpath'&&i===29&&j===18&&path.length===3&&Math.abs(position[0]-9.447)<.01&&Math.abs(position[2]-26.05)<.01){
  return {repair:'landing',path:bevel(path,1.65)};
 }
 if(type==='main_street'&&i===16&&j===12&&path.length===4&&Math.abs(position[0]-20.979)<.01&&Math.abs(position[2]+4.11)<.01){
  const sections=queenSections(path);
  return {repair:'queen',sections,path:sections.map(pair=>[...mix(...pair,.5),0])};
 }
 if(type==='gravel_lane'&&i===24&&j===15&&path.length===10&&length(sub(path[0],path.at(-1)))<1e-5&&Math.abs(position[0]+26.2)<.01){
  const sections=loopSections(path);
  // The navigation line uses the centre of each rounded end station.
  const route=path.slice(0,-1).map((p,k)=>[...mix(...sections[2*k+1],.5),0]);
  return {repair:'court',sections,path:[...route,route[0]]};
 }
 return null;
}
export function routeRows(b,s,o,sp){
 const sections=o.sections;
 const queen=o.repair==='queen'&&s.type==='main_street',court=o.repair==='court'&&s.type==='gravel_lane';
 if(!queen&&!court||!Array.isArray(sections)||sections.length!==(queen?5:19))throw Error('Invalid road stations');
 if(sections.some(v=>!Array.isArray(v)||v.length!==2||v.some(p=>!Array.isArray(p)||p.length!==2||
   p.some(x=>!Number.isFinite(x)||Math.abs(x)>60))||length(sub(...v))<1))throw Error('Bad road station points');
 const width=queen?9.15:1.8;
 for(let i=1;i<sections.length;i++){
  const point=(k,x)=>mix(...sections[k],.5-x/(2*width));
  for(const [name,[lo,hi],[bottom,top],material,tint,kind] of sp.layers){
   const poly=[point(i-1,lo),point(i,lo),point(i,hi),point(i-1,hi)];
   b.slab('s'+(i-1)+'_'+name,poly,bottom,top,kind==='paint'?['s'+(i-1)+'_road']:[],material,tint);
  }
 }
 return b.rows;
}
