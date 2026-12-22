// Twelve deliberately different procedural sources with an expected outcome.
// They exercise intake and openings. They are not a substitute for artist work.
import {packGlb} from '../../src/kinds/structure/static-container.js';
const WALL=.2,BASE=.3;
const FACES=[[0,4,7,3],[1,2,6,5],[0,1,5,4],[3,7,6,2],[0,3,2,1],[4,5,6,7]];
// Corner order: bit pattern walks the bottom ring, then the top ring.
const box=(x0,y0,z0,x1,y1,z1,material=0)=>({material,quads:FACES.map(f=>f.map(i=>[[x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0],[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]][i]))});
// One straight wall split around its openings: {a,b,y0,y1} along x or z.
function wall(axis,at,from,to,y0,y1,cuts,material){
 const out=[],put=(a,b,c,d)=>{if(b-a>1e-6&&d-c>1e-6)out.push(axis==='x'?box(a,c,at-WALL/2,b,d,at+WALL/2,material):box(at-WALL/2,c,a,at+WALL/2,d,b,material))};
 let edge=from;
 for(const c of [...cuts].sort((p,q)=>p.a-q.a)){put(edge,c.a,y0,y1);put(c.a,c.b,y0,y0+c.y0);put(c.a,c.b,y0+c.y1,y1);edge=c.b}
 put(edge,to,y0,y1);return out;
}
export const DOOR={a:-.5,b:.5,y0:0,y1:2.1},WINDOW={a:-2.4,b:-1.2,y0:.9,y1:2};
export function house({w=8,d=7,x=0,z=0,y=0,floors=1,cuts={},materials=[0,0,0],roof=true}={}){
 const h=BASE+2.8*floors,x0=x-w/2,x1=x+w/2,z0=z-d/2,z1=z+d/2,at=(side,level)=>(cuts[side]??[]).filter(c=>(c.floor??0)===level);
 const move=(list,o)=>list.map(c=>({...c,a:c.a+o,b:c.b+o})),out=[box(x0,y,z0,x1,y+BASE,z1,materials[0])];
 for(let f=0;f<floors;f++){
  const a=y+BASE+2.8*f,b=a+2.8;
  out.push(...wall('x',z1-WALL/2,x0,x1,a,b,move(at('front',f),x),materials[1]),...wall('x',z0+WALL/2,x0,x1,a,b,move(at('back',f),x),materials[1]),
   ...wall('z',x0+WALL/2,z0+WALL,z1-WALL,a,b,move(at('left',f),z),materials[1]),...wall('z',x1-WALL/2,z0+WALL,z1-WALL,a,b,move(at('right',f),z),materials[1]));
 }
 if(roof)out.push(box(x0,y+h,z0,x1,y+h+.2,z1,materials[2]));
 return out;
}
// Each group becomes one mesh; nodes place meshes, so repeats share geometry.
export function scene(groups,{materials=[{}],nodes=null,image=null}={}){
 const chunks=[],views=[],accessors=[],meshes=[];let size=0;
 for(const boxes of groups){
  const primitives=[];
  for(const material of [...new Set(boxes.map(b=>b.material))].sort()){
   const xyz=boxes.filter(b=>b.material===material).flatMap(b=>b.quads.flatMap(([p,q,r,s])=>[p,q,r,p,r,s])).map(([x,y,z])=>[x,y,z]);
   const data=new Float32Array(xyz.flat()),min=[0,1,2].map(i=>Math.min(...xyz.map(p=>Math.fround(p[i])))),max=[0,1,2].map(i=>Math.max(...xyz.map(p=>Math.fround(p[i]))));
   views.push({buffer:0,byteOffset:size,byteLength:data.byteLength});chunks.push(new Uint8Array(data.buffer));size+=data.byteLength;
   accessors.push({bufferView:views.length-1,componentType:5126,count:xyz.length,type:'VEC3',min,max});
   primitives.push({attributes:{POSITION:accessors.length-1},material});
  }
  meshes.push({primitives});
 }
 const list=nodes??groups.map((_,mesh)=>({mesh}));
 const doc={asset:{version:'2.0',generator:'MAZAT corpus'},scene:0,scenes:[{nodes:list.map((_,i)=>i)}],nodes:list,meshes,materials,accessors,bufferViews:views,buffers:[{byteLength:size}],
  ...(image?{images:[{uri:image}],textures:[{source:0}]}:{})};
 return {doc,chunks,size};
}
const glb=(...args)=>{const {doc,chunks,size}=scene(...args);return packGlb(doc,chunks,size)};
const cuts={front:[DOOR,WINDOW],back:[WINDOW],right:[{a:-1,b:.5,y0:.9,y1:2}]};
const square=[[-4,-3.5],[4,-3.5],[4,3.5],[-4,3.5]];
const PIXEL=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64');
const hand=[{id:'door',edge:2,floor:0,kind:'door',from:3.5,to:4.5,bottom:0,top:2.1,hinge:'from'},{id:'win',edge:1,floor:0,kind:'window',from:2.5,to:4,bottom:.9,top:2}];
// expect: accept builds as traced, correct needs `fix`, refuse never builds.
export function corpus(){
 const L=[...house({w:10,d:5,z:-2.5,cuts:{back:[WINDOW]}}),...house({w:5,d:4,x:-2.5,z:2,cuts:{front:[DOOR]}})];
 const external=scene([house({cuts})],{image:'paint.png',materials:[{pbrMetallicRoughness:{baseColorTexture:{index:0}}}]});
 external.doc.buffers[0].uri='mesh.bin';
 const courtyard=[box(-6,0,-6,6,BASE,-3),box(-6,0,3,6,BASE,6),box(-6,0,-3,-3,BASE,3),box(3,0,-3,6,BASE,3)];
 return [
  {id:'mirrored',expect:'accept',openings:4,bytes:glb([house({cuts})],{nodes:[{mesh:0,scale:[-1,1,1]}]})},
  {id:'open_shell',expect:'correct',why:/trace|Trace/,openings:0,bytes:glb([house({cuts,roof:false}).slice(1)]),fix:r=>({...r,outline:square,origin:[0,0,0],front:2,floors:1,openings:hand})},
  {id:'stoop',expect:'accept',openings:4,front:2,bytes:glb([house({cuts}),[box(-1,0,3.5,1,.15,4.3)]])},
  {id:'annex',expect:'refuse',why:/2 separate buildings/,openings:0,bytes:glb([[...house({cuts}),...house({w:6,d:6,x:12})]])},
  {id:'courtyard',expect:'refuse',why:/trace|Trace/,openings:0,bytes:glb([[...courtyard,...house({w:12,d:12,cuts}).slice(1)]])},
  {id:'rotated',expect:'accept',openings:4,bytes:glb([house({cuts})],{nodes:[{mesh:0,rotation:[0,Math.sin(Math.PI/12),0,Math.cos(Math.PI/12)]}]})},
  {id:'l_shape',expect:'correct',why:/trace|Trace/,openings:0,bytes:glb([L]),
   fix:r=>({...r,outline:[[-5,-4.5],[5,-4.5],[5,.5],[0,.5],[0,4.5],[-5,4.5]],origin:[0,0,-.5],front:4,floors:1,
    openings:[{id:'door',edge:4,floor:0,kind:'door',from:2,to:3,bottom:0,top:2.1,hinge:'from'},{id:'win',edge:0,floor:0,kind:'window',from:2.6,to:3.8,bottom:.9,top:2}]})},
  {id:'materials',expect:'accept',openings:4,materials:3,bytes:glb([house({cuts,materials:[0,1,2]})],{materials:[{name:'stone'},{name:'plaster'},{name:'slate'}]})},
  {id:'instanced',expect:'accept',openings:4,bytes:glb([house({cuts}),[box(-.08,0,-.08,.08,.5,.08)]],{nodes:[{mesh:0},...[-3,-1.5,1.5,3].map(x=>({mesh:1,translation:[x,3.3,3]}))]})},
  {id:'external',expect:'accept',openings:4,files:{'mesh.bin':Buffer.concat(external.chunks),'paint.png':PIXEL},gltf:external.doc},
  {id:'raised',expect:'accept',openings:4,origin:[30,12.5,-9],bytes:glb([house({cuts,x:30,y:12.5,z:-9})])},
  {id:'two_doors',expect:'correct',why:/front edge needs a door/,openings:4,bytes:glb([house({w:7,d:8,cuts:{front:[DOOR],back:[DOOR,WINDOW],right:[WINDOW]}})]),fix:r=>({...r,front:2})}
 ];
}
