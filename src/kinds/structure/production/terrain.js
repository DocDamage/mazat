import {BufferGeometry,BufferAttribute,DynamicDrawUsage} from 'three';
export class TerrainPatch {
 constructor(size=33,spacing=1){if(!Number.isInteger(size)||size<3||size>129||!Number.isFinite(spacing)||spacing<=0)throw Error('Invalid terrain');this.size=size;this.spacing=spacing;this.heights=new Float32Array(size*size);this.surfaces=new Uint8Array(size*size);this.dirty=true;this.revision=0;this.dirtyMin=0;this.dirtyMax=size*size-1}
 sculpt(x,z,radius,amount,surface=1){
  if(![x,z,radius,amount].every(Number.isFinite)||radius<=0||radius>16||Math.abs(amount)>2||!Number.isInteger(surface)||surface<0||surface>3)throw Error('Invalid terrain edit');
  const s=this.spacing,n=this.size;let changed=0;
  for(let j=Math.max(0,Math.floor((z-radius)/s));j<=Math.min(n-1,Math.ceil((z+radius)/s));j++)for(let i=Math.max(0,Math.floor((x-radius)/s));i<=Math.min(n-1,Math.ceil((x+radius)/s));i++){
   const f=1-Math.hypot(i*s-x,j*s-z)/radius;if(f<=0)continue;const k=j*n+i;this.heights[k]=Math.max(-4,Math.min(4,this.heights[k]+amount*f*f*(3-2*f)));this.surfaces[k]=surface;this.dirtyMin=Math.min(this.dirtyMin,k);this.dirtyMax=Math.max(this.dirtyMax,k);changed++;
  }
  if(changed){this.dirty=true;this.revision++}return changed
 }
 heightAt(x,z){
  const n=this.size,s=this.spacing,u=Math.max(0,Math.min(n-1,x/s)),v=Math.max(0,Math.min(n-1,z/s)),i=Math.min(n-2,Math.floor(u)),j=Math.min(n-2,Math.floor(v)),a=u-i,b=v-j,k=j*n+i,h=this.heights;
  return a+b<=1?h[k]+a*(h[k+1]-h[k])+b*(h[k+n]-h[k]):h[k+n+1]+(1-a)*(h[k+n]-h[k+n+1])+(1-b)*(h[k+1]-h[k+n+1])
 }
 geometry(){
  const n=this.size,p=new Float32Array(n*n*3),c=new Float32Array(n*n*3),indices=[];const colors=[[.31,.36,.29],[.23,.22,.20],[.45,.38,.30],[.4,.4,.4]];
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){const k=j*n+i;p.set([i*this.spacing,this.heights[k],j*this.spacing],k*3);c.set(colors[this.surfaces[k]],k*3);if(i<n-1&&j<n-1)indices.push(k,k+n,k+1,k+1,k+n,k+n+1)}
  const g=new BufferGeometry();g.setAttribute('position',new BufferAttribute(p,3).setUsage(DynamicDrawUsage));g.setAttribute('color',new BufferAttribute(c,3).setUsage(DynamicDrawUsage));g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();return g
 }
 flush(commit){if(!this.dirty)return false;const g=this.geometry();try{commit(g,this.revision)}catch(e){g.dispose();throw e}this.dirty=false;this.dirtyMin=this.heights.length;this.dirtyMax=-1;return true}
 // Reuses GPU buffers and indices for a visual terrain patch. The collision host
 // must separately replace its shape after the successful geometry update.
 updateGeometry(g){
  if(!this.dirty)return false;
  const p=g.getAttribute('position'),c=g.getAttribute('color'),n=this.size;
  if(p?.count!==n*n||c?.count!==n*n)throw Error('Wrong terrain geometry');
  const colors=[[.31,.36,.29],[.23,.22,.20],[.45,.38,.30],[.4,.4,.4]];
  for(let k=this.dirtyMin;k<=this.dirtyMax;k++){p.setY(k,this.heights[k]);c.setXYZ(k,...colors[this.surfaces[k]])}
  for(const a of [p,c]){a.clearUpdateRanges();a.addUpdateRange(this.dirtyMin*3,(this.dirtyMax-this.dirtyMin+1)*3);a.needsUpdate=true}
  g.computeVertexNormals();g.computeBoundingSphere();this.dirty=false;this.dirtyMin=n*n;this.dirtyMax=-1;return true
 }
 save(){return {size:this.size,spacing:this.spacing,heights:Array.from(this.heights),surfaces:Array.from(this.surfaces)}}
 static restore(d){const t=new TerrainPatch(d.size,d.spacing),n=t.heights.length;if(d.heights?.length!==n||d.surfaces?.length!==n||!d.heights.every(v=>Number.isFinite(v)&&Math.abs(v)<=4)||!d.surfaces.every(v=>Number.isInteger(v)&&v>=0&&v<=3))throw Error('Invalid terrain save');t.heights.set(d.heights);t.surfaces.set(d.surfaces);return t}
}
