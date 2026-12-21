import {InstancedMesh,BoxGeometry,MeshStandardMaterial,Matrix4,Vector3,Quaternion,Color,Frustum,DataTexture,RGBAFormat,UnsignedByteType,DynamicDrawUsage} from 'three';
export class FrameGovernor{
 constructor({minQuality=0}={}){this.minQuality=Math.max(0,Math.min(3,minQuality|0));this.level=this.minQuality;this.average=16;this.over=0;this.under=0;this.samples=new Float64Array(180);this.cursor=0;this.count=0;this.startupMs=0}
 noteStartup(ms){if(Number.isFinite(ms)&&ms>=0)this.startupMs=Math.max(this.startupMs,ms)}
 sample(ms){if(!Number.isFinite(ms)||ms<=0)return this.level;this.samples[this.cursor++%this.samples.length]=ms;this.count=Math.min(this.count+1,this.samples.length);this.average=this.average*.9+Math.min(ms,100)*.1;this.over=this.average>17?this.over+1:0;this.under=this.average<14?this.under+1:0;if(this.over>=12){this.level=Math.min(3,this.level+1);this.over=0;this.under=0}if(this.under>=120){this.level=Math.max(this.minQuality,this.level-1);this.under=0}return this.level}
 get timing(){const a=Array.from(this.samples.subarray(0,this.count)).sort((x,y)=>x-y),p=q=>a[Math.max(0,Math.ceil(a.length*q)-1)]??0;return {samples:this.count,startupMs:this.startupMs,p95:p(.95),p99:p(.99),max:p(1),overBudget:a.filter(ms=>ms>1000/60).length}}
 get caps(){return [{instances:1024,distance:80,work:4},{instances:512,distance:60,work:3},{instances:256,distance:40,work:2},{instances:128,distance:25,work:1}][this.level]}
}
export function createDamageAtlas(){
 const size=16,data=new Uint8Array(size*size*4);for(let y=0;y<size;y++)for(let x=0;x<size;x++){const k=(y*size+x)*4,damaged=x>=8,shade=damaged&&((x+y*3)%7<2)?75:damaged?150:230;data.set([shade,shade,shade,255],k)}
 const t=new DataTexture(data,size,size,RGBAFormat,UnsignedByteType);t.needsUpdate=true;return t
}
// Cosmetic proxies only; physical objects remain in the V18 pool.
export class ProxyBatch{
 constructor(capacity=1024){if(!Number.isInteger(capacity)||capacity<1||capacity>2048)throw Error('Invalid proxy capacity');this.capacity=capacity;this.mesh=new InstancedMesh(new BoxGeometry(1,1,1),new MeshStandardMaterial({roughness:.9}),capacity);this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);this.mesh.count=0;this.mesh.frustumCulled=false;this.m=new Matrix4();this.p=new Vector3();this.s=new Vector3();this.q=new Quaternion();this.color=new Color();this.frustum=new Frustum()}
 update(rows,camera,caps){
  if(!Array.isArray(rows)||rows.length>10000)throw Error('Proxy input cap');camera.updateMatrixWorld();this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));let n=0;
  for(const r of rows){if(n>=Math.min(this.capacity,caps.instances))break;if(!Array.isArray(r.position)||r.position.length!==3||!r.position.every(Number.isFinite))continue;this.p.fromArray(r.position);if(this.p.distanceToSquared(camera.position)>caps.distance**2||!this.frustum.containsPoint(this.p))continue;const size=Math.max(.02,Math.min(2,r.size??.1));this.s.setScalar(size);this.m.compose(this.p,this.q,this.s);this.mesh.setMatrixAt(n,this.m);this.color.set(r.color??0xaaaaaa).multiplyScalar(1-.6*Math.max(0,Math.min(1,r.damage??0)));this.mesh.setColorAt(n,this.color);n++}
  this.mesh.count=n;this.mesh.instanceMatrix.needsUpdate=true;if(this.mesh.instanceColor)this.mesh.instanceColor.needsUpdate=true;return n
 }
 dispose(){this.mesh.geometry.dispose();this.mesh.material.dispose();this.mesh.dispose()}
}
export async function warmShaders(renderer,scene,camera){if(typeof renderer.compileAsync==='function')await renderer.compileAsync(scene,camera);else renderer.compile(scene,camera)}
