// Original modular forms, coordinates in meters, +Y up / exterior +Z.
// Box solids also define exact collision. Decorative bits are recessed or
// explicitly non-blocking; glass is visual until a separate gameplay pane.
const B=(center,size,mat='mat_ext',extra={})=>({center,size,mat,...extra});
const edge=(health,boxes)=>({slot:'edge',health,boxes}),vertex=(health,boxes)=>({slot:'vertex',health,boxes}),plane=(health,boxes)=>({slot:'plane',health,boxes});
const frame=(width,bottom,top)=>{
 const side=(2-width)/2,mid=(width+side)/2;
 return [B([-mid,1.5,0],[side,3,.25]),B([mid,1.5,0],[side,3,.25]),
  ...(bottom>0?[B([0,bottom/2,0],[width,bottom,.25])]:[]),B([0,(3+top)/2,0],[width,3-top,.25])];
};
function brickRelief(){
 const out=[];for(let row=0;row<9;row++)for(let col=0;col<4;col++){
  const x=-.75+col*.5,y=.166+row/3;out.push(B([x,y,.129],[.48,.305,.014],row%3===0&&col%2===0?'mat_trim':'mat_ext',{decor:true}));
 }return out;
}
const tile=()=>Array.from({length:16},(_,i)=>B([-.75+(i%4)*.5,-.0075,-.75+Math.floor(i/4)*.5],[.49,.015,.49],i%5===0?'mat_trim':'mat_int',{decor:true}));
export const architecture={
 masonry_wall:edge(150,[B([0,1.5,0],[2,3,.25],'mat_ext',{exterior:true}),...brickRelief()]),
 tall_window:edge(95,[...frame(1.25,.55,2.6),B([0,1.575,0],[1.25,2.05,.018],'mat_glass'),B([0,1.575,0],[.06,2.05,.10],'mat_trim'),B([0,1.55,0],[1.25,.06,.10],'mat_trim')]),
 double_window:edge(105,[B([-.87,1.5,0],[.26,3,.25]),B([.87,1.5,0],[.26,3,.25]),B([0,1.5,0],[.20,3,.25],'mat_trim'),B([0,.4,0],[1.48,.8,.25]),B([0,2.75,0],[1.48,.5,.25]),
  B([-.42,1.65,0],[.64,1.7,.018],'mat_glass'),B([.42,1.65,0],[.64,1.7,.018],'mat_glass')]),
 framed_door:edge(100,[...frame(1.24,0,2.40),B([-.64,1.2,0],[.04,2.4,.27],'mat_trim'),B([.64,1.2,0],[.04,2.4,.27],'mat_trim'),B([0,2.42,0],[1.28,.04,.27],'mat_trim')]),
 stepped_arch:edge(125,[B([-.81,1.5,0],[.38,3,.25]),B([.81,1.5,0],[.38,3,.25]),B([0,2.87,0],[1.24,.26,.25]),
  B([-.51,2.45,0],[.22,.58,.25]),B([.51,2.45,0],[.22,.58,.25]),B([-.35,2.63,0],[.14,.24,.25]),B([.35,2.63,0],[.14,.24,.25])]),
 balcony_railing:edge(40,[B([0,1.05,0],[2,.10,.12],'mat_trim'),B([0,.1,0],[2,.08,.1],'mat_trim'),...Array.from({length:7},(_,i)=>B([-.93+i*.31,.58,0],[.065,.96,.065],'mat_trim'))]),
 interior_partition:edge(70,[B([0,1.5,0],[2,3,.12],'mat_int'),B([0,.06,0],[2,.12,.15],'mat_trim'),B([0,2.94,0],[2,.12,.15],'mat_trim')]),
 overhead_beam:edge(130,[B([0,2.79,0],[2,.42,.25],'mat_trim'),B([-.65,2.56,0],[.28,.12,.22],'mat_trim'),B([.65,2.56,0],[.28,.12,.22],'mat_trim')]),
 stone_column:vertex(220,[B([0,.11,0],[.44,.22,.44],'mat_trim'),B([0,1.5,0],[.32,2.56,.32]),B([0,2.89,0],[.44,.22,.44],'mat_trim')]),
 timber_column:vertex(160,[B([0,1.5,0],[.25,3,.25],'mat_trim'),B([0,.13,0],[.34,.26,.34],'mat_int'),B([0,2.87,0],[.34,.26,.34],'mat_int')]),
 tiled_floor:plane(140,[B([0,-.1175,0],[2,.235,2],'mat_int'),...tile()]),
 flat_roof:plane(125,[B([0,.13,0],[2,.26,2],'mat_trim'),B([0,.31,0],[1.98,.10,1.98],'mat_ext'),B([-.94,.48,0],[.12,.24,2],'mat_trim'),B([.94,.48,0],[.12,.24,2],'mat_trim')]),
 deck_panel:plane(115,[B([0,-.11,0],[2,.22,2],'mat_trim'),...Array.from({length:8},(_,i)=>B([-.875+i*.25,-.006,0],[.24,.012,1.98],'mat_int',{decor:true}))])
};
