// Neutral sRGB modulation: multiply the regional vertex colour in linear light.
// Each swatch gets its own padded quadrant. Rows run downward from the GLB UV origin.
import {encode} from 'fast-png';
const N=512,half=N/2;
let cached;
export const swatches=['grain','shingle','masonry','lime'];
export function atlas(){
 if(cached)return cached;
 const data=new Uint8Array(N*N*4);
 const hash=(x,y)=>{let h=Math.imul(x+31,1597334677)^Math.imul(y+73,3812015801);
  h=Math.imul(h^(h>>>16),2246822519);return ((h^(h>>>13))>>>0)/4294967296};
 for(let j=0;j<N;j++)for(let i=0;i<N;i++){
  const tile=(i>=half?1:0)+(j>=half?2:0);
  const x=Math.max(0,Math.min(239,i%half-8)),y=Math.max(0,Math.min(239,j%half-8));
  const grain=hash(x,y),dapple=hash(x>>2,y>>2);
  const u=x/239,v=y/239;
  const flow=Math.sin(14*u+5*v)+Math.sin(5*u+11*v);
  let l=244+5*grain+4*dapple;
  if(tile===0){
   const p=v*101+flow+4*Math.exp(-((u-.32)**2*85+(v-.47)**2*112));
   l+=3*Math.sin(p*.37)-8*Math.sin(p)**14-5*Math.sin(p*.72);
   if(v<.045)l-=30*(1-v/.045);
  }else if(tile===1){
   l-=25*v**5+12*(Math.abs(u-.5)*2)**6+7*Math.sin(u*128+flow/3)**6;
   if(y<5||x<3)l-=34;
   if(y>223&&y<230)l+=13;
  }else if(tile===2){
   const row=Math.floor(y/48),q=(x+row%2*40)%80,dy=y%48;
   l-=18*hash(Math.floor((x+row%2*40)/80),row)+6*flow;
   if(dy<3||q<3)l=155+grain*12;
   else if(dy<6||q<5)l=254;
  }else{
   l-=7*flow+4*Math.sin(v*26+u*4)+4*dapple;
  }
  const k=4*(j*N+i);
  data[k]=Math.min(255,l+2);data[k+1]=Math.min(255,l);data[k+2]=Math.min(255,l-3);data[k+3]=255;
 }
 return cached={data,size:N,png:encode({width:N,height:N,data,channels:4,depth:8})};
}
export function corners(slot){
 const n=swatches.indexOf(slot);
 if(n<0)throw Error('Unknown finish tile '+slot);
 const x=(n%2)*.5+8.5/N,y=(n>>1)*.5+8.5/N,d=239/N;
 return [x,y+d,x+d,y+d,x+d,y,x,y];
}
