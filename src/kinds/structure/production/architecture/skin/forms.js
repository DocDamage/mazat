// The building shape of each region: how the roof sits on the walls, what it is
// covered with, and how windows and walls are made. Trim is in detail-profiles.
// roof: gable, hip, irimoya (hip below, gable above), tiers, flat, parapet.
// line: straight, bell (flares at the eaves), curve (sags throughout),
//       gambrel, steep (steep below, shallow above), salt (long rear slope).
// across: the gable faces the street. cross: width of gables on the front slope.
const S='shake',L='slate',C='clay',T='thatch';
// One window or door of a facade: middle (0 to 1), width, sill and head.
const W=(at,w,y0,y1)=>({kind:'window',at,w,y0,y1}),D=(at,w=1.05,y1=2.12)=>({kind:'door',at,w,y0:0,y1});
const table={
 colonial:{roof:'gable',pitch:43,cover:S,sash:[3,4],eave:.24,verge:.14,thick:.12,shutters:'front',door:{kind:'panelled',rows:[.24,.42,.16]},steps:true,
  paint:{wall:'#e4d3b4',roof:'#3b404e',trim:'#efe4cd',door:'#7d2028',shutter:'#7d2028'},
  layout:{width:[6,10],front:[[W(.27,1,.78,2.16),D(.72)],[W(.27,1,.78,2.1),W(.72,1,.78,2.1)]],side:[[W(.6,.95,.78,2.16)],[W(.6,.95,.78,2.1)]],rear:[[W(.28,1,.78,2.16),W(.72,1,.78,2.16)],[W(.28,1,.78,2.1),W(.72,1,.78,2.1)]]}},
 craftsman:{window:[1.5,0.85],roof:'gable',pitch:27,cover:S,sash:[3,2],eave:.8,verge:.75,thick:.13,door:{kind:'panelled',cols:3,rows:[.62,.25],lights:true},steps:true,porch:'piers',ribbon:{cols:3,rows:2,split:.62},finish:{gable:'scallop',sash:'timber',roof:'shingle'},
  paint:{wall:'#97481d',roof:'#3b4a30',trim:'#4d2b1a',door:'#235a56',shutter:'#235a56',sash:'#b8743a'},
  layout:{width:[6,10],front:[[W(.2,1.05,.85,2.1),D(.5),W(.8,1.05,.85,2.1)],[W(.5,2.5,.95,2.1)]],side:[[W(.5,2.3,.8,2.12)],[W(.5,2.1,.85,2.1)]],rear:[[W(.3,1.6,.85,2.1),W(.75,1.05,.85,2.1)],[W(.5,2.5,.95,2.1)]]}},
 victorian:{window:[0.9,0.55],roof:'hip',pitch:52,cover:L,sash:[1,2],eave:.35,deck:2.3,cross:3,crossPitch:56},
 farmhouse:{roof:'gable',pitch:42,cover:'seam',sash:[2,2],eave:.4,cross:3.6,crossPitch:46},
 adirondack:{stack:true,roof:'gable',across:true,pitch:42,cover:S,sash:[2,3],eave:.65,verge:1,walls:'logs'},
 adobe:{window:[0.8,1.05],roof:'parapet',cover:'earth',sash:[2,2],coping:.36},
 creole:{window:[1,0.35],roof:'hip',line:'bell',pitch:40,cover:'seam',sash:[2,4],eave:1.15},
 canadian_mountain:{stack:true,roof:'gable',across:true,pitch:52,cover:'seam',sash:[2,2],eave:.7,verge:1.1,walls:'logs'},
 fachwerk:{roof:'gable',across:true,line:'bell',pitch:54,cover:C,sash:[2,3],eave:.4,verge:.35},
 normandy:{roof:'hip',line:'bell',pitch:54,cover:L,sash:[2,3],eave:.35},
 tudor:{roof:'gable',pitch:52,cover:C,sash:[4,5],eave:.35,cross:3.6,crossPitch:56},
 cotswolds:{window:[0.95,1],roof:'gable',pitch:50,cover:L,sash:[3,3],eave:.15,verge:.08,cross:2.7,crossPitch:54,crosses:2},
 tuscan:{roof:'hip',pitch:20,cover:C,sash:[2,3],eave:.55},
 greek_mediterranean:{window:[0.8,0.95],roof:'parapet',cover:'earth',sash:[2,3],coping:.26},
 andalusian:{window:[0.95,0.55],roof:'hip',pitch:24,cover:C,sash:[2,4],eave:.4},
 dutch:{window:[1,0.6],roof:'gable',across:true,pitch:56,cover:C,sash:[3,5],eave:.12,verge:.04},
 scandinavian:{window:[1.1,0.8],roof:'gable',pitch:47,cover:C,sash:[2,3],eave:.3,cross:3.2,crossPitch:47},
 alpine:{roof:'gable',across:true,pitch:26,cover:S,sash:[2,2],eave:1.1,verge:1.4},
 swiss:{roof:'gable',across:true,line:'bell',pitch:38,cover:S,sash:[2,3],eave:1,verge:1.25},
 eastern_european:{roof:'gable',across:true,line:'bell',pitch:58,cover:S,sash:[2,3],eave:.45,verge:.5},
 minka:{window:[1.7,0.5],roof:'irimoya',line:'steep',pitch:50,cover:T,tone:'#94805a',sash:[5,1],eave:.8,thick:.38},
 machiya:{window:[1.35,0.6],roof:'gable',pitch:27,cover:C,sash:[8,1],eave:.75},
 hanok:{window:[1.5,0.45],roof:'irimoya',line:'curve',pitch:36,cover:C,sash:[4,5],eave:1.1,thick:.2,flare:.3},
 chinese_courtyard:{window:[1.35,0.75],roof:'irimoya',line:'curve',pitch:40,cover:C,sash:[5,5],eave:.95,thick:.2,flare:.55},
 balinese:{roof:'tiers',line:'curve',pitch:46,cover:T,tone:'#6b5a43',sash:[3,3],eave:.8,thick:.22},
 himalayan:{roof:'flat',cover:'earth',sash:[2,3]},
 moroccan:{roof:'parapet',cover:'earth',sash:[4,5]},
 kasbah:{window:[0.6,1.15],roof:'parapet',cover:'earth',sash:[3,3]},
 mexican_colonial:{roof:'parapet',cover:'earth',sash:[2,4]},
 caribbean_colonial:{roof:'hip',line:'bell',pitch:46,cover:'seam',sash:[2,3],eave:.8},
 new_england_coastal:{roof:'gable',line:'gambrel',pitch:40,cover:S,sash:[3,4],eave:.28},
 pnw_coastal:{window:[1.8,0.75],roof:'gable',line:'salt',pitch:24,cover:'seam',sash:[1,2],eave:.95,verge:.9},
 english_cottage:{stack:true,window:[1.1,1],roof:'gable',line:'salt',pitch:52,cover:T,tone:'#b3945a',sash:[3,3],eave:.4,verge:.35,thick:.36},
 french_provincial:{window:[1.05,.6],roof:'hip',line:'steep',pitch:60,cover:L,sash:[2,4],eave:.25},
 bavarian:{roof:'gable',across:true,pitch:30,cover:C,sash:[2,3],eave:1.05,verge:1.2},
 kura:{window:[0.75,1.1],roof:'gable',across:true,pitch:33,cover:C,sash:[3,1],eave:.5,verge:.5,thick:.26},
 medieval_european:{roof:'gable',pitch:53,cover:C,sash:[3,4],eave:.42,verge:.5,thick:.14,door:{kind:'planked',straps:2,ring:true},steps:true,lead:true,finish:{foundation:'block',brick:'block',sash:'timber',shutter:'timber'},
  paint:{wall:'#e6c48d',roof:'#7c2a15',trim:'#50301e',door:'#9a5a2c',shutter:'#a4632f',foundation:'#a89a84',sash:'#7a4a28'},
  layout:{width:[6,10],front:[[D(.5)],[W(.5,1.05,.95,2)]],side:[[W(.55,.9,.85,2)],[W(.5,.9,.85,1.95)]],rear:[[W(.3,.9,.85,2)],[W(.3,.9,.95,2),W(.72,.9,.95,2)]]}}
};
// Colours chosen for detailed houses replace the plain profile's.
export function regionalLook(look,form){
 const p=form?.paint;return p?{...look,sidings:[p.wall],roofs:[p.roof],trim:p.trim,doors:[p.door],shutters:[p.shutter],foundation:p.foundation??look.foundation}:look;
}
// Reviewed window and door places for a house of this size, as fractions of
// each wall from the left, seen from outside.
export function regionalOpenings(form,runs,front,floors){
 const L=form?.layout;if(!L||floors!==2||runs.length!==4)return null;
 const f=runs[front],out=[];if(runs.some(r=>r.to-r.from<L.width[0]-.45||r.to-r.from>L.width[1]))return null;
 for(let floor=0;floor<floors;floor++)for(const [run,r] of runs.entries()){
  const kind=run===front?'front':r.axis===f.axis?'rear':'side',len=r.to-r.from,back=r.axis==='u'?r.out<0:r.out>0,list=[];
  for(const q of L[kind][floor]){const t=r.from+len*(back?1-q.at:q.at);list.push({kind:q.kind,floor,run,from:t-q.w/2,to:t+q.w/2,bottom:q.y0,top:q.y1,hinge:q.kind==='door'?(back?1:-1):0})}
  list.sort((a,b)=>a.from-b.from);out.push(...list.map((c,i)=>({id:(c.kind==='door'?'door':'win')+i,...c})));
 }
 return out;
}
export function regionalForm(id){
 if(!Object.hasOwn(table,id))throw Error('No regional form for '+id);
 return {line:'straight',across:false,eave:.3,verge:.35,thick:.17,flare:0,crosses:1,...table[id]};
}
// Surface of one roof plane, as a mesh form.
export function cover(kind,width,length){
 const n=(size,step,most)=>Math.max(1,Math.min(most,Math.round(size/step)));
 if(kind==='clay')return {kind:'ribs',n:n(width,.36,26),lap:.06};
 if(kind==='seam')return {kind:'ribs',n:n(width,.55,18),lap:.035};
 if(kind==='thatch')return {kind:'courses',n:n(length,1.6,3),lap:.045,even:true};
 return {kind:'courses',n:n(length,kind==='slate'?.27:.36,18),lap:kind==='slate'?.028:.05};
}
