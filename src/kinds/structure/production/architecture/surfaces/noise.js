// Seamless noise on a unit square: every lattice wraps, so tiles have no edges.
const mix=(a,b,t)=>a+(b-a)*t,wrap=(i,n)=>((i%n)+n)%n;
export const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
export const step=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t)};
export function hash(x,y=0,z=0){
 let h=Math.imul(x|0,374761393)^Math.imul(y|0,668265263)^Math.imul(z|0,2147483647-88);
 h=Math.imul(h^h>>>13,1274126177);h=Math.imul(h^h>>>16,2246822519);return ((h^h>>>15)>>>0)/4294967296;
}
export function value(u,v,nx,ny,seed=0){
 const x=u*nx,y=v*ny,i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j,s=f*f*(3-2*f),t=g*g*(3-2*g);
 const a=wrap(i,nx),b=wrap(i+1,nx),c=wrap(j,ny),d=wrap(j+1,ny);
 return mix(mix(hash(a,c,seed),hash(b,c,seed),s),mix(hash(a,d,seed),hash(b,d,seed),s),t);
}
export function fbm(u,v,nx,ny,seed=0,octaves=4){
 let sum=0,amp=.5,total=0;
 for(let k=0;k<octaves;k++){sum+=amp*value(u,v,nx<<k,ny<<k,seed+k*17);total+=amp;amp*=.55}
 return sum/total;
}
// Nearest and second nearest jittered cell, for stones. Cells are nx by ny.
export function cells(u,v,nx,ny,seed=0,jitter=.8,stagger=0){
 const x=u*nx,y=v*ny,j0=Math.floor(y);let a=9,b=9,id=0,dx=0,dy=0;
 for(let j=j0-1;j<=j0+1;j++){
  const row=wrap(j,ny),off=stagger*(row%2)*.5,i0=Math.floor(x-off);
  for(let i=i0-1;i<=i0+1;i++){
   const col=wrap(i,nx),px=i+off+.5+(hash(col,row,seed)-.5)*jitter,py=j+.5+(hash(col,row,seed+1)-.5)*jitter;
   const ex=x-px,ey=y-py,d=Math.hypot(ex,ey);
   if(d<a){b=a;a=d;id=row*nx+col;dx=ex;dy=ey}else if(d<b)b=d;
  }
 }
 return {near:a,edge:b-a,id,dx,dy};
}
