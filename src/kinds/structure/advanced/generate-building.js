import {validateProject,validateIndex} from '../schema.js';
import {StructuralRuntime} from './runtime.js';

export function generateBuilding(index,{width=4,depth=3,levels=2,seed=42,style='arcade',courtyard=false}={}){
  validateIndex(index);
  const kit=index.kits.architectural_kit;
  if(!kit||![width,depth,levels,seed].every(Number.isSafeInteger)||width<2||depth<2||
    width>10||depth>10||levels<1||levels>6||seed<0||seed>4294967295||
    !['arcade','warehouse','townhouse'].includes(style)||typeof courtyard!=='boolean'||
    (courtyard&&Math.min(width,depth)<4))throw Error('Invalid building parameters');
  const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  const pieces=[],nodes=[];
  const project={kind:'structure',schemaVersion:1,name:'Mazat '+style,kit:'architectural_kit',
    kitRevision:kit.revision,grid:{cell:kit.cell,thickness:kit.thickness},
    palette:{mat_ext:style==='warehouse'?'#995a45':'#ceb691',mat_int:'#ede1cd',
      mat_trim:style==='townhouse'?'#364956':'#544139',mat_glass:'#77afcd'},
    pieces,destruction:{damagedAt:.5}};
  function add(id,piece,cell,facing,parents,weight,capacity){
    pieces.push({id,piece,cell,facing,state:'intact'});
    nodes.push({id,weight,capacity,foundation:!parents.length,supports:parents.map(id=>({id,share:1}))});
  }
  const inside=(x,z)=>x>=0&&z>=0&&x<width&&z<depth&&
    !(courtyard&&x>0&&z>0&&x<width-1&&z<depth-1);
  const post=(x,y,z)=>['post',x,y,z].join('_');
  const slab=(x,y,z)=>['slab',x,y,z].join('_');
  const corners=[[0,0],[1,0],[0,1],[1,1]];
  const sides=[[0,-1,1,0,180],[1,0,1,1,90],[0,1,0,1,0],[-1,0,0,0,270]];
  for(let y=0;y<levels;y++){
    for(let x=0;x<=width;x++)for(let z=0;z<=depth;z++){
      if(!corners.some(([a,b])=>inside(x-a,z-b)))continue;
      add(post(x,y,z),style==='townhouse'?'timber_column':'stone_column',[x,y,z],0,
        y?[post(x,y-1,z)]:[],5,36*levels);
    }
    for(let x=0;x<width;x++)for(let z=0;z<depth;z++){
      if(!inside(x,z))continue;
      const supports=h=>corners.map(([a,b])=>post(x+a,h,z+b));
      add(slab(x,y,z),style==='townhouse'?'deck_panel':'tiled_floor',[x,y,z],0,y?supports(y-1):[],12,60);
      if(y===levels-1)add('roof_'+x+'_'+z,'flat_roof',[x,y+1,z],0,supports(y),14,40);
      sides.forEach(([dx,dz,a,b,angle],i)=>{
        if(inside(x+dx,z+dz))return;
        const door=y===0&&((i===0&&z===0&&x===Math.floor(width/2))||
          (i===2&&courtyard&&z===0&&x===Math.floor(width/2)));
        const type=door?'framed_door':style==='arcade'&&!y&&i===0?'stepped_arch':
          random()<(style==='warehouse'?.66:.28)?'masonry_wall':(x+z+y)%2?'tall_window':'double_window';
        add(['wall',x,y,z,i].join('_'),type,[x+a,y,z+b],angle,[slab(x,y,z)],8,26);
      });
    }
  }
  validateProject(project,index);
  return {project,profile(manifest){
    const profile={kind:'structure-support',version:1,kitRevision:kit.revision,
      manifestSha256:manifest.current.sha256,damagedCapacity:.55,nodes};
    new StructuralRuntime(manifest,profile);
    return profile;
  }};
}
