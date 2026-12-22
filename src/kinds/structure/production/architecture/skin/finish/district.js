// Tileable sRGB pigments multiplied into existing structure colours. No asset edits.
import {encode} from 'fast-png';
export const recipes=['pavers','asphalt','slabs','mortar','cedar','boards','granite','moss','leaves','ripples','glass','metal','lime'];
export function recipe(row){
 const id=row.id,mat=row.material;
 if(row.surface==='water')return 'ripples';
 if(row.surface==='ground')return 'moss';
 if(!/(?:^|_)f[0-9]+_canopy$/.test(id)&&/(crown|cluster|canopy|foliage|leaves|tuft|grass|petal|bloom|fruit|frond|flower|shrub|needle)/i.test(id))return 'leaves';
 if(/(zebra|_line|_park|stripe|marking)/i.test(id))return 'lime';
 if(/curb/i.test(id))return 'granite';
 if(mat==='brick')return /walk|corner|paver|pavement/i.test(id)?'pavers':'mortar';
 if(mat==='glass'||/glass|glazing/.test(id))return 'glass';
 if(mat==='wood')return /deck|floor|tread|board|plank/.test(id)?'boards':'cedar';
 if(mat==='asphalt')return 'asphalt';
 if(['steel','copper','aluminum'].includes(mat))return 'metal';
 if(mat==='stone')return 'granite';
 if(/concrete/.test(mat))return 'slabs';
 return 'lime';
}
const cache=new Map();
export function pigment(name){
 if(!recipes.includes(name))throw Error('Invalid pigment');
 if(cache.has(name))return cache.get(name);
 const size=256,data=new Uint8Array(size*size*4);
 function random(i,j){
  let h=Math.imul((i&255)+33,2246822519)^Math.imul((j&255)+15,3266489917);
  h=Math.imul(h^(h>>>15),0x85ebca6b);return ((h^(h>>>13))>>>0)/4294967296;
 }
 const fract=t=>t-Math.floor(t),rim=t=>Math.min(fract(t),1-fract(t));
 const sin=t=>Math.sin(2*Math.PI*t);
 const cell=(u,v,n)=>random(Math.floor(u*n)&(n-1),Math.floor(v*n)&(n-1));
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const u=(x+.5)/size,v=(y+.5)/size,r=random(x,y),b=cell(u,v,64);
  const f=sin(4*u+3*v)+sin(9*v-3*u)*.53+sin(18*u+11*v)*.27;
  let c=244+f*3+9*(r-.5),red=0,blue=0;
  if(name==='pavers'){
   // 2:1 bricks. Cells with x-y modulo four equal to 0 or 1 form a
   // horizontal pair. The other two form a vertical pair.
   const a=u*16,d=v*16,i=Math.floor(a),j=Math.floor(d),k=(i-j)&3;
   const along=k<2?fract(a)+k:fract(d)+(3-k),across=k<2?fract(d):fract(a);
   const tile=random((i-(k===1?1:0))&15,(j-(k===2?1:0))&15);
   const gap=Math.min(across,1-across,along,2-along);
   c=gap<.046?157:207+41*tile+9*(r-.5)+4*f;red=7;blue=-7;
  }else if(name==='mortar'||name==='granite'||name==='slabs'){
   const n=name==='mortar'?16:name==='granite'?4:2;
   const Y=v*n,X=u*(name==='slabs'?n:n/2)+((Math.floor(Y)&1)&&name!=='slabs'?.5:0);
   const base=cell(X/(name==='slabs'?n:n/2),v,n);
   const seam=Math.min(rim(Y)/n,rim(X)/(name==='slabs'?n:n/2));
   c=seam<.004?171:221+20*base+5*f+17*(r-.5);
   if(name==='granite')c+=13*(b-.5);
  }else if(name==='asphalt'){
   c=224+24*(r-.5)+18*(b-.5)+4*f+(r>.98?18:0);blue=5;
  }else if(name==='cedar'||name==='boards'){
   const wave=sin(28*v+.18*sin(2*u+v)+.045*f);
   c=230+10*wave+12*(r-.5)+4*f;red=7;blue=-9;
   if(name==='boards'&&rim(v*8)<.027)c=155;
  }else if(name==='leaves'||name==='moss'){
   const cluster=cell(u+.01*f,v,name==='leaves'?16:32);
   c=215+18*f+29*(cluster-.5)+15*(b-.5);blue=-8;
  }else if(name==='ripples'){
   const w=sin(15*v+sin(3*u+2*v)*.27+.06*f);
   c=212+10*f+9*w+(w>.92&&sin(4*u-v)>.25?35:0);blue=17;
  }else if(name==='metal'||name==='glass'){
   c=225+11*sin(u+v)+7*sin(4*u+4*v)+(name==='glass'&&fract(u+v)<.14?21:0);blue=10;
  }
  const byte=a=>Math.min(255,Math.max(0,Math.round(a)));
  data.set([byte(c+red),byte(c),byte(c+blue),255],4*(y*size+x));
 }
 const result={size,data,png:encode({width:size,height:size,data,channels:4})};
 cache.set(name,result);return result;
}
export function coatDistrict(kit){
 const layers=new Set();
 for(const {id,kit:k} of kit.sections??[{id:'main',kit}]){
  if(!k.rows)throw Error('Expected generated architecture');
  const pieces={};
  for(const row of k.rows){
   const key=recipe(row);pieces[row.id]=key;layers.add(key);
  }
  const meta={version:1,kitRevision:k.manifest.kitRevision,pieces};
  const file=new TextEncoder().encode(JSON.stringify(meta));
  k.files.set('district.json',file);
  kit.files.set((id==='main'?'':'regions/'+id+'/')+'district.json',file);
  k.district=meta;
 }
 for(const key of layers)kit.files.set('district/'+key+'.png',pigment(key).png);
 return kit;
}
