// TEST ONLY: software implementation of WGSL data layout and operations.
// Cannot validate shader compilation, GPU drivers or actual GPU performance.
const overlap=(a,i,b,j)=>a[i]<=b[j+3]&&a[i+3]>=b[j]&&a[i+1]<=b[j+4]&&a[i+4]>=b[j+1]&&a[i+2]<=b[j+5]&&a[i+5]>=b[j+2];
const f=Math.fround,add=(a,b)=>f(a+b),mul=(a,b)=>f(a*b),
 cross=(a,b)=>[f(mul(a[1],b[2])-mul(a[2],b[1])),f(mul(a[2],b[0])-mul(a[0],b[2])),f(mul(a[0],b[1])-mul(a[1],b[0]))],
 dot=(a,b)=>add(add(mul(a[0],b[0]),mul(a[1],b[1])),mul(a[2],b[2]));
export class SoftwareCompute{
 constructor(){this.healthy=true;this.stats={dispatches:0};this.fail=false;this.bad=false}
 disable(reason){this.healthy=false;this.reason=reason}
 close(){this.disable('closed')}
 async run(name,inputs,bytes,count,Type){
  if(!this.healthy||this.fail)throw Error('Simulated device failure');
  this.stats.dispatches++;const out=new Type(bytes/4);
  if(name==='pairs'){
   const a=inputs[0],n=a.length/8;let k=0;
   for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)if(overlap(a,i*8,a,j*8)){if(++k<out.length)out[k]=i*n+j}out[0]=k;
  }else if(name==='contact-flags'){
   const [a,b]=inputs,n=a.length/8,m=b.length/8;for(let i=0;i<n;i++)for(let j=0;j<m;j++)out[i*m+j]=overlap(a,i*8,b,j*8)?1:0;
  }else if(name==='inverse'){
   const [u,bones]=inputs,a=new Float32Array(u.buffer,u.byteOffset,u.length);
   for(let i=0;i<count;i++){
    const k=i*16,raw=[...a.slice(k,k+3)],d=[...a.slice(k+4,k+7)],m=Array.from({length:3},()=>[0,0,0]);let valid=true;
    if(!a[k+7]){out.set([...raw,1],i*4);continue}
    for(let j=0;j<4;j++){const w=a[k+8+j],id=u[k+12+j];if(!w)continue;if(id>=bones.length/12){valid=false;break}for(let r=0;r<3;r++)for(let c=0;c<3;c++)m[r][c]=add(m[r][c],mul(w,bones[id*12+r*4+c]))}
    const [x,y,z]=m,yz=cross(y,z),zx=cross(z,x),xy=cross(x,y),det=dot(x,yz),norm=Math.max(...m.map(r=>Math.hypot(...r)));
    if(!valid||!(Math.abs(det)>Math.max(1e-6,1e-4*norm**3))||!(norm<1e4)){out.set([...raw,0],i*4);continue}
    out.set([...raw.map((v,c)=>add(v,f(add(add(mul(yz[c],d[0]),mul(zx[c],d[1])),mul(xy[c],d[2]))/det))),1],i*4);
   }
   if(this.bad)out[0]+=1;
  }else throw Error('Unknown compute pipeline');
  return out;
 }
}
