// Index-only clustering preserves original position/normal/UV buffers, material
// groups and winding. Repeated/degenerate triangles are removed. Approximation
// is for distant render geometry, never collider or source regeneration.
export function clusterGeometry(g,divisions=5){
 const p=g.getAttribute('position'),n=g.getAttribute('normal'),ix=g.index;
 if(!p||!ix||ix.count<24)return null;
 g.computeBoundingBox();const {min,max}=g.boundingBox;
 const cell=[Math.max((max.x-min.x)/divisions,1e-5),Math.max((max.y-min.y)/divisions,1e-5),Math.max((max.z-min.z)/divisions,1e-5)];
 const groups=g.groups.length?g.groups:[{start:0,count:ix.count,materialIndex:0}];
 const result=[],outGroups=[];
 for(const group of groups){
  const map=new Map(),seen=new Set(),start=result.length;
  const key=i=>[Math.floor((p.getX(i)-min.x)/cell[0]),Math.floor((p.getY(i)-min.y)/cell[1]),Math.floor((p.getZ(i)-min.z)/cell[2]),n?Math.sign(Math.round(n.getX(i)*2)):0,n?Math.sign(Math.round(n.getY(i)*2)):0,n?Math.sign(Math.round(n.getZ(i)*2)):0].join(',');
  const remap=i=>{const k=key(i);if(!map.has(k))map.set(k,i);return map.get(k)};
  for(let i=group.start;i<group.start+group.count;i+=3){
   const a=remap(ix.getX(i)),b=remap(ix.getX(i+1)),c=remap(ix.getX(i+2));
   if(a===b||b===c||a===c)continue;
   const k=[a,b,c].sort((a,b)=>a-b).join(',');
   if(seen.has(k))continue;seen.add(k);result.push(a,b,c);
  }
  if(result.length-start<3){for(let i=group.start;i<group.start+group.count;i++)result.push(ix.getX(i))}
  outGroups.push({start,count:result.length-start,materialIndex:group.materialIndex});
 }
 if(result.length>=ix.count||result.length<12)return null;
 const ArrayType=p.count>65535?Uint32Array:Uint16Array;
 return {index:new ArrayType(result),groups:outGroups,triangles:result.length/3};
}
