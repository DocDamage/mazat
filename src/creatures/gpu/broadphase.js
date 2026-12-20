import {overlap} from '../physics-workers/physics-lod.js';
// Power-of-two quantization + outward rounding + one guard unit. The full
// accepted range fits signed i32. Out-of-range/nonfinite means CPU fallback.
export function encodeBounds(bounds){
 const out=new Int32Array(bounds.length*8);
 for(let i=0;i<bounds.length;i++){
  const b=bounds[i];if(b.length!==6||b.some(x=>!Number.isFinite(x))||b.slice(0,3).some((v,k)=>v>b[k+3]))return null;
  for(let j=0;j<6;j++){const x=b[j]*4096,q=j<3?Math.floor(x)-1:Math.ceil(x)+1;if(Math.abs(q)>2147483646)return null;out[i*8+j]=q}
 }return out
}
export function cpuPairs(bounds){
 const pairs=[];for(let i=0;i<bounds.length;i++)for(let j=i+1;j<bounds.length;j++)if(overlap(bounds[i],bounds[j]))pairs.push([i,j]);return pairs;
}
export async function gpuPairs(compute,bounds,{verify=false}={}){
 const n=bounds.length;if(n<2)return [];if(n>512||!compute?.healthy)return cpuPairs(bounds);
 const packed=encodeBounds(bounds);if(!packed)return cpuPairs(bounds);
 // Bounded compact pair stream: dense clusters overflow safely to CPU.
 const capacity=Math.min(n*(n-1)/2,Math.max(1024,n*16));
 const result=await compute.run('pairs',[packed],(capacity+1)*4,n*n,Uint32Array),pairs=[],seen=new Set();
 if(result.length!==capacity+1)throw Error('Bad GPU pair count');
 if(result[0]>capacity)return cpuPairs(bounds);
 for(let k=1;k<=result[0];k++){
  const x=result[k],i=Math.floor(x/n),j=x%n;
  if(i>=j||j>=n||seen.has(x))throw Error('Bad GPU pair index');
  seen.add(x);if(overlap(bounds[i],bounds[j]))pairs.push([i,j]);
 }
 pairs.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 // Exact double precision test eliminates false positives. Integer encoding
 // cannot eliminate a genuine overlap. Verify mode is a development oracle.
 if(verify&&JSON.stringify(pairs)!==JSON.stringify(cpuPairs(bounds)))throw Error('GPU broad-phase parity failure');
 return pairs;
}
