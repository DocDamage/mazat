const attrs=new WeakMap();
function influences(g){
 const {skinIndex:i,skinWeight:w}=g.attributes;if(!i||!w||i.itemSize!==4||w.itemSize!==4||i.count!==w.count||i.count!==g.attributes.position.count)return null;
 if(i.isInterleavedBufferAttribute||w.isInterleavedBufferAttribute||i.isFloat16BufferAttribute||w.isFloat16BufferAttribute)return null;
 const old=attrs.get(g);if(old?.i===i&&old.w===w&&old.iv===i.version&&old.wv===w.version)return old;
 const ids=new Uint32Array(i.count*4),weights=new Float32Array(i.count*4);
 for(let j=0;j<i.count;j++)for(let k=0;k<4;k++){
  const id=i.getComponent(j,k),weight=w.getComponent(j,k);
  if(!Number.isInteger(id)||id<0||id>0xffffffff||!Number.isFinite(weight)||weight<0)return null;
  ids[j*4+k]=id;weights[j*4+k]=weight;
 }
 const cached={i,w,iv:i.version,wv:w.version,ids,weights};attrs.set(g,cached);return cached;
}
function rows(m){
 const a=m.elements;return [a[0],a[4],a[8],0,a[1],a[5],a[9],0,a[2],a[6],a[10],0]
}
export function snapshotSkin(correction,base,solved){
 const m=correction.mesh,g=correction.geometry,n=correction.position.count,raw=correction.position.array;
 if(m.geometry!==g||base.length!==n||solved.length!==n||raw.length!==n*3||!raw.every(Number.isFinite))return null;
 if(!g.morphTargetsRelative&&(m.morphTargetInfluences??[]).some(w=>Math.abs(w)>1e-7))return null;
 m.updateWorldMatrix(true,false);
 let maps,weights;
 if(m.isSkinnedMesh){
  weights=influences(g);if(!weights||!m.skeleton?.bones.length)return null;
  const inv=m.bindMode==='attached'?m.matrixWorld.clone().invert():m.bindMatrixInverse;
  const prefix=m.matrixWorld.clone().multiply(inv);
  maps=m.skeleton.bones.map((b,i)=>rows(prefix.clone().multiply(b.matrixWorld).multiply(m.skeleton.boneInverses[i]).multiply(m.bindMatrix)));
  for(let j=0;j<weights.ids.length;j++)if(weights.weights[j]&&weights.ids[j]>=maps.length)return null;
 }else maps=[rows(m.matrixWorld)];
 const bones=new Float32Array(maps.flat());
 if(!bones.every(Number.isFinite))return null;
 const input=new ArrayBuffer(n*64),f=new Float32Array(input),u=new Uint32Array(input);
 let moved=0;
 for(let i=0;i<n;i++){
  const p=base[i],q=solved[i],k=i*16,b=i*3;
  if(!p||!q||![p.x,p.y,p.z,q.x,q.y,q.z].every(Number.isFinite))return null;
  f[k]=raw[b];f[k+1]=raw[b+1];f[k+2]=raw[b+2];const x=q.x-p.x,y=q.y-p.y,z=q.z-p.z;
  if(x*x+y*y+z*z>=1e-14){f[k+4]=x;f[k+5]=y;f[k+6]=z;f[k+7]=1;moved++}
  if(weights){f.set(weights.weights.subarray(i*4,i*4+4),k+8);u.set(weights.ids.subarray(i*4,i*4+4),k+12)}
  else f[k+8]=1;
 }
 if(!f.every((x,i)=>i%16>=12||Number.isFinite(x)))return null;
 // Capture matrix/morph and attribute revision, so an editor edit cannot
 // accidentally apply a stale GPU result to a different source geometry.
 const stamp=()=>JSON.stringify([m.geometry.uuid,m.bindMode,m.matrixWorld.elements,m.bindMatrix?.elements,m.bindMatrixInverse?.elements,
  m.skeleton?.bones.map(b=>b.matrixWorld.elements),m.skeleton?.boneInverses.map(b=>b.elements),m.morphTargetInfluences,
  correction.original.attributes.position.version,correction.original.attributes.normal?.version,
  g.attributes.skinIndex?.version,g.attributes.skinWeight?.version,...(g.morphAttributes.position??[]).map(a=>a.version)]);
 return {input:new Uint32Array(input),bones,n,moved,raw:raw.slice(),stamp:stamp(),currentStamp:stamp};
}
