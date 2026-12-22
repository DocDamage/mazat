import {mountSkinPanel} from './skin/panel.js';
import {duplicateFloor,removePlacement,roomRise,floorLevels,placementLimit,validatePlan,stackToStoreys,MAX_STOREYS} from './floor-editing.js';
import {CUSTOM,wallPlacement,roomPlacements,STOREY} from './custom-plan.js';
import {GROUPS,BUILDINGS,ALL_STYLES,SIZES,MATERIALS,selection} from './catalog.js';
import {OUTLINE_ROOFS,OUTLINE_PORCHES,validateOutline} from './outline-building.js';
import {PLANTS,PLANT_SEASONS} from './plant-catalog.js';
import {ROADS,ROAD_SIDES,CROSSING_KINDS,CROSSING_ROADS} from './road-catalog.js';
import {crossingReach,roadReach,validatePath} from './roads.js';
import {TERRAIN,TERRAIN_SURFACES,TERRAIN_SIZES,WATER,SHORES} from './landscape-catalog.js';
import {carveTerrain} from './landscape.js';
import {TOWN_PLACES,TOWN_TILE,TOWN_ATTRIBUTION} from './town-places.js';
import {loadTown,townModel,townTile,townSummary} from './town.js';
import {compositionRows} from './kit.js';
import {buildRegionalKit,splitPlacements} from './regions.js';
import {validateSupport,collapse,initialHealth} from '../../advanced/support-graph.js';
export function mountArchitectureStudio(root,{preview,downloadKit,saveProject,report}){
 const field=(label,values)=>{const l=document.createElement('label'),e=document.createElement('select');l.textContent=label+' ';l.append(e);root.append(l);for(const [id,name] of values)e.add(new Option(name,id));return e};
 const group=field('Architecture category',[...Object.keys(GROUPS),'buildings','custom','plants','roads','terrain','water'].map(x=>[x,x]));
 const type=field('Architecture component',[]),style=field('Architectural style',Object.entries(ALL_STYLES).map(([id,v])=>[id,v[0]])),size=field('Architecture size',Object.keys(SIZES).map(x=>[x,x])),mat=field('Architecture material',[['default','Default'],...MATERIALS.map(x=>[x,x])]);
 const number=(label,value,min,max,step)=>{const l=document.createElement('label'),e=document.createElement('input');l.textContent=label+' ';e.type='number';Object.assign(e,{value,min,max,step});l.append(e);root.append(l);return e};
 const floors=number('Building floors',2,1,MAX_STOREYS,1),width=number('Building width (m)',8,6,18,.5),depth=number('Building depth (m)',7,6,18,.5),roof=field('Building roof',['default','flat','gable','hip','parapet','none'].map(x=>[x,x]));
 const presets=document.createElement('div'),summary=document.createElement('div');
 presets.style.cssText='display:flex;gap:6px;flex-wrap:wrap';
 summary.setAttribute('role','status');summary.style.cssText='font-size:12px;color:#ccd5df';
 root.append(presets,summary);
 const buildingCount=()=>{
  const n=Number(floors.value);
  if(!Number.isInteger(n)||n<1||n>Number(floors.max))throw Error('Choose 1–'+floors.max+' whole storeys');
  return n;
 };
 const describeBuilding=()=>{
  if(group.value!=='buildings')return;
  const count=Number(floors.value);
  summary.textContent=Number.isInteger(count)&&count>0&&count<=Number(floors.max)?
   count+' storey'+(count===1?'':'s')+' · '+(STOREY*SIZES[size.value]).toFixed(2)+' m spacing · top floor +'+((count-1)*STOREY*SIZES[size.value]).toFixed(2)+' m':
   'Choose 1–'+floors.max+' whole storeys';
 };
 for(const n of [10,12,20]){
  const b=document.createElement('button');b.type='button';b.textContent=n+' storeys';
  b.onclick=()=>{floors.value=n;describeBuilding()};presets.append(b);
 }
 floors.oninput=describeBuilding;size.onchange=describeBuilding;
 const x=number('Placement X',0,-64,64,.5),y=number('Placement Y',0,0,64,.05),z=number('Placement Z',0,-64,64,.5),facing=field('Placement rotation',[0,90,180,270].map(v=>[String(v),v+'°']));
 const length=number('Custom length',3,.5,18,.5),height=number('Custom height',2.6,.15,5,.05),thickness=number('Custom thickness / depth',.2,.05,18,.05),opening=field('Wall opening',['none','door','window'].map(v=>[v,v]));
 // Outline buildings: drawn corner by corner, then filled with walls and a roof.
 const outlineFloors=number('Outline storeys',2,1,4,1),outlineRoof=field('Outline roof',OUTLINE_ROOFS.map(x=>[x,x])),porch=field('Outline porch',OUTLINE_PORCHES.map(x=>[x,x]));
 const check=label=>{const l=document.createElement('label'),e=document.createElement('input');e.type='checkbox';l.append(e,' '+label);root.append(l);return e};
 const chimney=check('Chimney'),widowsWalk=check("Widow's walk"),seed=number('Variation seed',1,0,999999,1);
 outlineRoof.value='gable';porch.value='front';chimney.checked=true;
 const outlineFields=[outlineFloors,outlineRoof,porch,chimney,widowsWalk];
 // Plants: a season and, for hedges, flower beds and vine rows, a length.
 const season=field('Plant season',PLANT_SEASONS.map(x=>[x,x])),plantLength=number('Plant row length',4,1,12,.5);
 const isPlant=()=>group.value==='plants',isPlantRow=()=>isPlant()&&['hedge','flower_bed','vine_row'].includes(type.value);
 const seedValue=()=>Math.max(0,Math.round(Number(seed.value)||0));
 // Roads follow a drawn centre line; intersections are placed and roads snap to them.
 const roadSides=field('Road sidewalks',ROAD_SIDES.map(x=>[x,x])),crossingRoad=field('Crossing road type',CROSSING_ROADS.map(x=>[x,x.replaceAll('_',' ')])),crossingKind=field('Crossing shape',CROSSING_KINDS.map(x=>[x,x]));
 const crosswalks=check('Crosswalks');crosswalks.checked=true;
 let currentPath=[[-6,0],[6,0]];
 const isRoad=()=>group.value==='roads',isCrossing=()=>isRoad()&&type.value==='intersection';
 const roadOptions=()=>isCrossing()?{road:crossingRoad.value,kind:crossingKind.value,crosswalks:crosswalks.checked}:{path:currentPath,sides:roadSides.value};
 // Terrain is placed with a click; water is drawn: lakes corner by corner, rivers,
 // canals and beaches along a line like roads.
 const terrainSize=field('Terrain size',TERRAIN_SIZES.map(x=>[x,x+' × '+x+' m'])),relief=number('Terrain relief',1,0,2,.1),ground=field('Ground surface',Object.keys(TERRAIN_SURFACES).map(x=>[x,x]));
 terrainSize.value='32';
 const waterWidth=number('Water width',10,3,30,.5),shore=field('Lake shore',SHORES.map(x=>[x,x]));
 let currentLake=[[-6,-4],[6,-5],[8,3],[-5,5]],currentStream=[[-10,0],[10,0]];
 const isTerrain=()=>group.value==='terrain',isWater=()=>group.value==='water',isLake=()=>isWater()&&type.value==='lake';
 const terrainOptions=()=>({size:Number(terrainSize.value),relief:Number(relief.value),surface:ground.value,seed:seedValue()});
 const waterOptions=()=>isLake()?{outline:currentLake,shore:shore.value}:{path:currentStream,width:Number(waterWidth.value)};
 const plantOptions=()=>({seed:seedValue(),season:season.value,...(isPlantRow()?{length:Number(plantLength.value)}:{})});
 let currentOutline=[[-4,-3.5],[4,-3.5],[4,3.5],[-4,3.5]],sketch=[];
 const isOutline=()=>group.value==='custom'&&type.value==='outline_building';
 const outlineOptions=()=>({outline:currentOutline,floors:Number(outlineFloors.value),roof:outlineRoof.value,porch:porch.value,chimney:chimney.checked,widowsWalk:widowsWalk.checked,seed:seedValue()});
 // Plan zoom (pixels per metre) and whether pieces at every height are drawn.
 const zoom=field('Plan zoom',[['10','28 × 24 m'],['5','56 × 48 m'],['3.5','80 × 68 m'],['2','140 × 120 m']]),allLevels=check('Plan shows all heights');
 const K=()=>Number(zoom.value);
 zoom.onchange=()=>draw();allLevels.onchange=()=>draw();
 const tool=field('Plan tool',[['move','Select / move'],['wall','Draw wall'],['room','Draw room'],['outline','Draw outline building'],['road','Draw road'],['water','Draw water (lake, river, canal, beach)'],['plant','Click to place (plants, crossings, terrain)']]),supportInput=number('Support placement (0 = automatic)',0,0,120,1);
 const options=()=>isOutline()?outlineOptions():isPlant()?plantOptions():isTerrain()?terrainOptions():isWater()?waterOptions():isRoad()?roadOptions():group.value==='custom'?{length:Number(length.value),height:Number(height.value),thickness:Number(thickness.value),opening:opening.value,...(type.value.endsWith('_panel')?{rise:roomRise(entries)}:{})}:group.value==='buildings'?{floors:buildingCount(),width:Number(width.value),depth:Number(depth.value),...(roof.value==='default'?{}:{roof:roof.value})}:{};
 function syncType(){type.replaceChildren();const types=group.value==='buildings'?BUILDINGS:group.value==='custom'?CUSTOM:isPlant()?PLANTS:isRoad()?ROADS:isTerrain()?TERRAIN:isWater()?WATER:GROUPS[group.value];for(const id of Object.keys(types))type.add(new Option(id.replaceAll('_',' '),id));syncOptions()}
 function syncOptions(){const building=group.value==='buildings';for(const e of [length,height,thickness,opening])e.parentElement.hidden=group.value!=='custom'||isOutline();for(const e of outlineFields)e.parentElement.hidden=!isOutline();seed.parentElement.hidden=!isOutline()&&!isPlant()&&!isTerrain();for(const e of [terrainSize,relief,ground])e.parentElement.hidden=!isTerrain();waterWidth.parentElement.hidden=!isWater()||isLake();shore.parentElement.hidden=!isLake();season.parentElement.hidden=!isPlant();plantLength.parentElement.hidden=!isPlantRow();roadSides.parentElement.hidden=!isRoad()||isCrossing()||!['street','main_street'].includes(type.value);for(const e of [crossingRoad,crossingKind,crosswalks])e.parentElement.hidden=!isCrossing();for(const e of [floors,width,depth,roof])e.parentElement.hidden=!building;summary.hidden=!building;
  const block=building&&type.value==='city_block';
  presets.style.display=building&&!block?'flex':'none';
  if(building){
   const [w,d,n]=BUILDINGS[type.value];
   width.value=w;depth.value=d;floors.value=n;roof.value='default';
   floors.max=block?1:MAX_STOREYS;floors.disabled=block;
   describeBuilding();
  }
 }
 group.onchange=syncType;type.onchange=syncOptions;syncType();style.value='modern';size.value='standard';
 const current=()=>({...selection(type.value,style.value,size.value,mat.value==='default'?null:mat.value),options:options()});
 const position=()=>[x,y,z].map(e=>Number(e.value));
 const list=field('Architecture placements',[]);list.size=5;const canvas=document.createElement('canvas');canvas.width=280;canvas.height=240;canvas.style.cssText='max-width:100%;border:1px solid #64748b;touch-action:none';canvas.setAttribute('aria-label','Top-down snapped placement editor');root.append(canvas);
 const g=canvas.getContext('2d'),hist=[],redo=[];let entries=[],drag=null,anchor=null;
 const levelStatus=document.createElement('div');
 levelStatus.setAttribute('role','status');levelStatus.style.cssText='font-size:12px;color:#ccd5df';
 root.append(levelStatus);
 const levelPicker=field('Plan storey',[]);
 levelPicker.onchange=()=>{y.value=levelPicker.value;draw()};
 let cached=null;
 function planRows(sections){
  if(cached?.entries===entries)return cached.rows;
  const tall=entries.some(e=>e.category==='buildings'&&e.options?.floors>4);
  const set=sections??(tall?splitPlacements(entries):null);
  // Upper region rows keep their local IDs. Use the owner from the section ID.
  const rows=set?set.flatMap(s=>{
   const match=/^p(\d+)_/.exec(s.id);
   return match?s.rows.map(row=>({...row,placement:Number(match[1])})):s.rows;
  }):entries.length?compositionRows(entries,{regional:true}):[];
  cached={entries,rows};return rows;
 }
 let visibleLevels=[],rise=STOREY;
 function levelReadout(){
  const elevation=Number(y.value);
  const active=visibleLevels.findLastIndex(h=>elevation>=h-1e-6&&elevation<h+rise-1e-6);
  const floor=active>=0?'Storey '+(active+1)+' of '+visibleLevels.length:visibleLevels.length+' storeys';
  levelStatus.textContent=floor+' · elevation '+elevation.toFixed(2)+' m · '+entries.length+'/'+supportInput.max+' placements';
  levelPicker.selectedIndex=active;
 }

 const reportError=e=>report(e.message??String(e));
 function draw(){g.fillStyle='#202833';g.fillRect(0,0,280,240);g.strokeStyle='#344354';for(let i=0;i<280;i+=20){g.beginPath();g.moveTo(i,0);g.lineTo(i,240);g.stroke()}for(let i=0;i<240;i+=20){g.beginPath();g.moveTo(0,i);g.lineTo(280,i);g.stroke()}
  let rows=[];try{levelReadout();rows=planRows()}catch(e){reportError(e)}
  const yCurrent=Number(y.value);
  for(const r of rows){const i=r.placement??Number(r.id.split('_')[0].slice(1));const entry=entries[i];if(!entry)continue;
   const delta=drag?.i===i?[entry.position[0]-drag.original[i].position[0],entry.position[2]-drag.original[i].position[2]]:[0,0];
   if(!allLevels.checked&&(entry.category==='buildings'?Math.abs(r.center[1]-yCurrent)>1.8:Math.abs(entry.position[1]-yCurrent)>1.4))continue;const angle=2*Math.atan2(r.rotation[1],r.rotation[3]);g.save();g.translate(140+(r.center[0]+delta[0])*K(),120+(r.center[2]+delta[1])*K());g.rotate(-angle);g.fillStyle=i===Number(list.value)?'#f0bb72':'#7aafbc';g.globalAlpha=.6;g.fillRect(-r.size[0]*K()/2,-r.size[2]*K()/2,r.size[0]*K(),r.size[2]*K());g.restore()}
  for(const [i,e] of entries.entries()){if(!allLevels.checked&&Math.abs(e.position[1]-yCurrent)>1.4)continue;g.fillStyle='#fff';g.fillText(String(i+1),140+e.position[0]*K(),120+e.position[2]*K())}
  if(sketch.length){g.strokeStyle='#f0bb72';g.fillStyle='#f0bb72';g.lineWidth=2;g.beginPath();sketch.forEach(([px,pz],i)=>{const cx=140+px*K(),cz=120+pz*K();i?g.lineTo(cx,cz):g.moveTo(cx,cz)});g.stroke();g.lineWidth=1;for(const [px,pz] of sketch)g.fillRect(138+px*K(),118+pz*K(),4,4)}
 }
 function refresh(selected=entries.length-1){
  const levels=floorLevels(entries);
  rise=roomRise(entries);
  const prefab=entries.find(e=>e.category==='buildings');
  if(!levels.length&&prefab){
   rise=STOREY*SIZES[prefab.size];
   const count=prefab.options?.floors??BUILDINGS[prefab.type][2];
   for(let i=0;i<count;i++)levels.push(Math.round((prefab.position[1]+i*rise)*1e6)/1e6);
  }
  visibleLevels=levels;
  levelPicker.replaceChildren();levelPicker.parentElement.hidden=!levels.length;
  levels.forEach((h,i)=>levelPicker.add(new Option((i+1)+' · '+h.toFixed(2)+' m',String(h))));
  supportInput.max=placementLimit(entries);
  list.replaceChildren();for(const [i,e] of entries.entries())list.add(new Option((i+1)+'. '+e.type+' @ '+e.position.join(','),String(i)));list.value=String(selected);draw()}
 function snapshot(){return {entries:structuredClone(entries),elevation:y.value,selected:list.selectedIndex}}
 function restore(state){entries=state.entries;y.value=state.elevation;refresh(state.selected);supportInput.value=(entries[state.selected]?.supports?.[0]??-1)+1}
 function commit(next,elevation=y.value){
  next=carveTerrain(next);validatePlan(next);
  const sections=next.length?splitPlacements(next):[];
  hist.push(snapshot());if(hist.length>50)hist.shift();redo.length=0;
  entries=next;planRows(sections);y.value=elevation;refresh();
 }
 function placement(){return {...current(),position:position(),rotation:Number(facing.value),...(Number(supportInput.value)>0?{supports:[Number(supportInput.value)-1]}:{})}}
 function button(label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;root.append(b);b.onclick=async()=>{if(b.disabled)return;b.disabled=true;try{await fn()}catch(e){reportError(e)}finally{b.disabled=false}}}
 mountSkinPanel(root,{button,field,report,preview,downloadKit,add:entry=>{
  if(entries.some(e=>e.uid===entry.uid))throw Error('Building UID already in this plan');
  commit([...entries,{...entry,position:position(),rotation:Number(facing.value)}]);
 }});
 button('Add architecture placement',()=>commit([...entries,placement()]));
 button('Update architecture placement',()=>{const i=list.selectedIndex;if(i<0)throw Error('Select a placement');const next=structuredClone(entries);next[i]=placement();commit(next)});
 button('Remove architecture placement',()=>{
  if(list.selectedIndex<0)return;
  commit(removePlacement(entries,list.selectedIndex));
  supportInput.value=(entries[list.selectedIndex]?.supports?.[0]??-1)+1;
 });
 button('Duplicate floor above',()=>{
  const next=duplicateFloor(entries,Number(y.value));
  commit(next.entries,next.elevation);supportInput.value=0;
 });
 const goal=number('Target drawn storeys',10,2,MAX_STOREYS,1);
 button('Stack drawn room to target',()=>{
  const next=stackToStoreys(entries,Number(goal.value));
  commit(next.entries,next.elevation);supportInput.value=0;
 });
 button('Finish drawing',()=>{try{tool.value==='road'?finishRoad():tool.value==='water'?finishWater():finishOutline()}catch(err){sketch=[];draw();reportError(err)}});
 button('Cancel drawing',()=>{sketch=[];draw()});
 // Town generator: pick a real place and a 64 m tile on its map, then build
 // that tile as editable placements. The seed varies buildings and trees only.
 const townPlace=field('Town',Object.entries(TOWN_PLACES).map(([id,p])=>[id,p.name])),townSeed=number('Town seed',1,1,999999,1),townSeason=field('Town season',PLANT_SEASONS.map(x=>[x,x]));
 const townMap=document.createElement('canvas');townMap.width=264;townMap.height=208;townMap.setAttribute('aria-label','Town map: click a tile to choose it');townMap.style.cssText='display:block;width:100%;cursor:crosshair;background:#1b2430;margin:4px 0';root.append(townMap);
 const townNote=document.createElement('p');townNote.style.cssText='font-size:11px;opacity:.8;margin:2px 0 6px';townNote.textContent='Choose a town tile on the map.';root.append(townNote);
 let townData=null,townPick=null;const tg=townMap.getContext('2d');
 const townSeedValue=()=>Math.max(1,Math.min(999999,Math.round(Number(townSeed.value)||1)));
 async function openTown(){
  townData=null;drawTown();townNote.textContent='Loading map data…';
  const id=townPlace.value,data=await loadTown(id);if(townPlace.value!==id)return;
  townData={id,data,model:townModel(id,data,townSeedValue())};townData.cells=townSummary(townData.model);
  townPick??=[Math.floor(townData.model.cols/2),Math.floor(townData.model.rows/2)];
  townNote.textContent=data.name+' · '+townData.model.cols+' × '+townData.model.rows+' tiles of '+TOWN_TILE+' m. '+TOWN_ATTRIBUTION;drawTown();
 }
 function drawTown(){
  tg.fillStyle='#1b2430';tg.fillRect(0,0,264,208);if(!townData)return;
  const {data,model,cells}=townData,k=Math.min(264/data.size[0],208/data.size[1]),w=data.water;
  tg.fillStyle='#2f5f8a';w.runs.forEach((r,j)=>{for(let n=0;n<r.length;n+=2)tg.fillRect(r[n]*w.step*k,j*w.step*k,r[n+1]*w.step*k+.5,w.step*k+.5)});
  tg.strokeStyle='#d8c27a';tg.lineWidth=.7;for(const r of model.roads){tg.beginPath();r.path.forEach((p,i)=>i?tg.lineTo(p[0]*k,p[1]*k):tg.moveTo(p[0]*k,p[1]*k));tg.stroke()}
  tg.fillStyle='#e6e1d6';for(const h of model.houses)tg.fillRect(h.c[0]*k-.6,h.c[1]*k-.6,1.2,1.2);
  tg.strokeStyle='rgba(255,255,255,.12)';for(let i=0;i<=model.cols;i++){tg.beginPath();tg.moveTo(i*TOWN_TILE*k,0);tg.lineTo(i*TOWN_TILE*k,model.rows*TOWN_TILE*k);tg.stroke()}for(let j=0;j<=model.rows;j++){tg.beginPath();tg.moveTo(0,j*TOWN_TILE*k);tg.lineTo(model.cols*TOWN_TILE*k,j*TOWN_TILE*k);tg.stroke()}
  if(townPick){const [i,j]=townPick,c=cells[j][i];tg.strokeStyle='#f0bb72';tg.lineWidth=2;tg.strokeRect(i*TOWN_TILE*k,j*TOWN_TILE*k,TOWN_TILE*k,TOWN_TILE*k);tg.lineWidth=1;townNote.dataset.tile=i+','+j;townNote.firstChild&&(townNote.title=c.houses+' buildings')}
 }
 townMap.onclick=e=>{if(!townData)return;const b=townMap.getBoundingClientRect(),{data,model}=townData,k=Math.min(264/data.size[0],208/data.size[1]);const i=Math.floor((e.clientX-b.left)/b.width*264/k/TOWN_TILE),j=Math.floor((e.clientY-b.top)/b.height*208/k/TOWN_TILE);if(i<0||j<0||i>=model.cols||j>=model.rows)return;townPick=[i,j];drawTown();const c=townData.cells[j][i];townNote.textContent='Tile '+i+','+j+': about '+c.houses+' buildings. '+TOWN_ATTRIBUTION};
 townPlace.onchange=()=>{townPick=null;openTown().catch(reportError)};
 townSeed.onchange=()=>{if(townData)openTown().catch(reportError)};
 button('Build town tile',async()=>{
  if(!townData)await openTown();if(!townPick)throw Error('Choose a tile on the town map');
  const [i,j]=townPick,t=townTile(townData.model,i,j,{season:townSeason.value}),c=t.stats.counts;
  commit(t.entries,0);zoom.value='2';allLevels.checked=true;draw();
  const lost=Object.values(t.stats.dropped).reduce((a,b)=>a+b,0);
  townNote.textContent=`${townData.data.name}, tile ${i},${j} (seed ${townSeedValue()}): ${c.building+c.shed} buildings, ${c.road+c.path} roads and paths, ${c.trees} groves, ${c.water} water, ${t.stats.rows} pieces in ${t.stats.sections} sections${lost?`, ${lost} left out`:''}. ${TOWN_ATTRIBUTION}`;
 });
 openTown().catch(()=>{});
 button('New variation',()=>{seed.value=Math.floor(Math.random()*999999);const i=list.selectedIndex;if(i>=0&&(entries[i]?.type==='outline_building'||entries[i]?.category==='plants'||entries[i]?.category==='terrain')){const next=structuredClone(entries);next[i]={...next[i],options:{...next[i].options,seed:Number(seed.value)}};commit(next);list.value=String(i)}});
 tool.onchange=()=>{sketch=[];draw()};
 button('Undo architecture',()=>{if(hist.length){redo.push(snapshot());restore(hist.pop())}});
 button('Redo architecture',()=>{if(redo.length){hist.push(snapshot());restore(redo.pop())}});
 list.onchange=()=>{const e=entries[list.selectedIndex];if(!e)return;group.value=e.category;syncType();type.value=e.type;syncOptions();style.value=e.style;size.value=e.size;mat.value=e.material;[x,y,z].forEach((v,i)=>v.value=e.position[i]);if(![...facing.options].some(o=>Number(o.value)===e.rotation))facing.add(new Option(e.rotation.toFixed(1)+'°',String(e.rotation)));facing.value=e.rotation;supportInput.value=(e.supports?.[0]??-1)+1;if(e.category==='roads'){const o=e.options??{};if(o.path)currentPath=o.path;if(o.sides)roadSides.value=o.sides;if(o.road)crossingRoad.value=o.road;if(o.kind)crossingKind.value=o.kind;if(o.crosswalks!==undefined)crosswalks.checked=o.crosswalks;syncOptions();draw();return}if(e.category==='terrain'){const o=e.options??{};seed.value=o.seed??1;terrainSize.value=String(o.size??32);relief.value=o.relief??1;ground.value=o.surface??'grass';syncOptions();draw();return}if(e.category==='water'){const o=e.options??{};if(o.outline)currentLake=o.outline;if(o.path)currentStream=o.path;if(o.width)waterWidth.value=o.width;if(o.shore)shore.value=o.shore;syncOptions();draw();return}if(e.category==='plants'){const o=e.options??{};seed.value=o.seed??1;season.value=o.season??'summer';if(o.length)plantLength.value=o.length;syncOptions();draw();return}if(e.type==='outline_building'){const o=e.options;currentOutline=o.outline;outlineFloors.value=o.floors;outlineRoof.value=o.roof;porch.value=o.porch;chimney.checked=o.chimney;widowsWalk.checked=o.widowsWalk;seed.value=o.seed;syncOptions();draw();return}for(const [k,v] of Object.entries(e.options??{})){const target={floors,width,depth,roof,length,height,thickness,opening}[k];if(target)target.value=v}describeBuilding();draw()};
 y.oninput=draw;
 const point=e=>{const b=canvas.getBoundingClientRect();return [Math.round(((e.clientX-b.left)/b.width*280-140)/K()*2)/2,Math.round(((e.clientY-b.top)/b.height*240-120)/K()*2)/2]};
 // Click corners; click the first corner again (or Finish outline) to build.
 function finishOutline(){
  if(sketch.length<3)throw Error('Click at least three corners');
  const xs=sketch.map(p=>p[0]),zs=sketch.map(p=>p[1]),cx=(Math.min(...xs)+Math.max(...xs))/2,cz=(Math.min(...zs)+Math.max(...zs))/2;
  const outline=sketch.map(([px,pz])=>[px-cx,pz-cz]);sketch=[];validateOutline(outline);
  currentOutline=outline;group.value='custom';syncType();type.value='outline_building';syncOptions();
  const m=mat.value==='default'?'wood':mat.value;
  commit([...entries,{...selection('outline_building',style.value,'standard',m),position:[cx,Number(y.value),cz],rotation:0,options:outlineOptions()}]);
 }
 // Lakes close on their first corner; rivers, canals and beaches end on a repeated click.
 function finishWater(){
  if(!isWater())throw Error('Choose a lake, river, canal or beach in the water category');
  if(sketch.length<(isLake()?3:2))throw Error(isLake()?'Click at least three shore points':'Click at least two points');
  const xs=sketch.map(p=>p[0]),zs=sketch.map(p=>p[1]),cx=(Math.min(...xs)+Math.max(...xs))/2,cz=(Math.min(...zs)+Math.max(...zs))/2;
  const local=sketch.map(([px,pz])=>[+(px-cx).toFixed(3),+(pz-cz).toFixed(3)]);sketch=[];
  if(isLake())currentLake=local;else{validatePath(local);currentStream=local}
  commit([...entries,{...current(),position:[cx,Number(y.value),cz],rotation:0}]);
 }
 // Road ends near an intersection arm snap onto it and leave it in a straight line.
 function snapRoad(px,pz,radius){
  let best=null;
  for(const e of entries){
   if(e.type!=='intersection')continue;
   const o=e.options??{},reach=crossingReach(o.road??'street'),a=(e.rotation??0)*Math.PI/180;
   for(const [dx,dz] of (o.kind==='tee'?[[1,0],[-1,0],[0,-1]]:[[1,0],[-1,0],[0,1],[0,-1]])){
    const wx=e.position[0]+(dx*Math.cos(a)+dz*Math.sin(a))*reach,wz=e.position[2]+(-dx*Math.sin(a)+dz*Math.cos(a))*reach,d=Math.hypot(wx-px,wz-pz);
    const out=[dx*Math.cos(a)+dz*Math.sin(a),-dx*Math.sin(a)+dz*Math.cos(a)];
    if(d<radius&&(!best||d<best[2]))best=[+wx.toFixed(3),+wz.toFixed(3),d,out];
   }
  }
  return best?{point:[best[0],best[1]],out:best[3]}:null;
 }
 // Click points along the road; click the last point again (or Finish drawing) to build.
 function finishRoad(){
  if(sketch.length<2)throw Error('Click at least two points');
  if(!isRoad()||isCrossing()){group.value='roads';syncType();type.value='street';syncOptions()}
  const xs=sketch.map(p=>p[0]),zs=sketch.map(p=>p[1]),cx=(Math.min(...xs)+Math.max(...xs))/2,cz=(Math.min(...zs)+Math.max(...zs))/2;
  const path=sketch.map(([px,pz])=>[+(px-cx).toFixed(3),+(pz-cz).toFixed(3)]);sketch=[];validatePath(path);currentPath=path;
  commit([...entries,{...current(),position:[cx,Number(y.value),cz],rotation:0}]);
 }
 canvas.onpointerdown=e=>{const [px,pz]=point(e);if(tool.value==='road'){
   const last=sketch.at(-1),snap=snapRoad(px,pz,sketch.length?1.5:2.5);
   const lead=Math.max(2,roadReach(isRoad()&&!isCrossing()?type.value:'street',roadSides.value)),step=(p,o)=>[+(p[0]+o[0]*lead).toFixed(3),+(p[1]+o[1]*lead).toFixed(3)];
   if(snap&&!sketch.length){sketch.push(snap.point,step(snap.point,snap.out));draw();return}
   if(snap){const into=step(snap.point,snap.out);if(Math.hypot(into[0]-last[0],into[1]-last[1])>.3)sketch.push(into);sketch.push(snap.point);try{finishRoad()}catch(err){sketch=[];reportError(err)}draw();return}
   if(last&&Math.hypot(last[0]-px,last[1]-pz)<.3){try{finishRoad()}catch(err){sketch=[];reportError(err)}draw();return}
   sketch.push([px,pz]);draw();return}
  if(tool.value==='water'){
   const first=sketch[0],last=sketch.at(-1),done=isLake()?sketch.length>=3&&Math.hypot(px-first[0],pz-first[1])<.6:last&&Math.hypot(px-last[0],pz-last[1])<.3;
   if(done){try{finishWater()}catch(err){sketch=[];reportError(err)}draw();return}
   if(!sketch.some(p=>p[0]===px&&p[1]===pz))sketch.push([px,pz]);draw();return}
  if(tool.value==='plant'){
   // Each click drops the current plant with a fresh seed. Trees get a random
   // turn; hedges, beds and vine rows keep the chosen facing so rows line up.
   try{if(isCrossing()||isTerrain()){commit([...entries,{...current(),position:[px,Number(y.value),pz],rotation:Number(facing.value)}]);return}
    if(!isPlant())throw Error('Choose a plant, a terrain, or an intersection in the roads category');seed.value=Math.floor(Math.random()*999999);
    commit([...entries,{...current(),position:[px,Number(y.value),pz],rotation:isPlantRow()?Number(facing.value):Math.floor(Math.random()*360)}])}catch(err){reportError(err)}
   return}
  if(tool.value==='outline'){
   if(sketch.length>=3&&Math.hypot(px-sketch[0][0],pz-sketch[0][1])<.6){try{finishOutline()}catch(err){reportError(err)}return}
   if(!sketch.some(p=>p[0]===px&&p[1]===pz))sketch.push([px,pz]);draw();return}
  if(tool.value!=='move'){anchor=[px,pz];canvas.setPointerCapture(e.pointerId);return}const i=entries.findIndex(a=>Math.hypot(a.position[0]-px,a.position[2]-pz)<1.2&&Math.abs(a.position[1]-Number(y.value))<1.4);if(i<0){x.value=px;z.value=pz;return}list.value=String(i);list.onchange();drag={i,original:structuredClone(entries)};canvas.setPointerCapture(e.pointerId)};
 canvas.onpointermove=e=>{if(!drag)return;const [px,pz]=point(e);entries[drag.i].position[0]=px;entries[drag.i].position[2]=pz;x.value=px;z.value=pz;draw()};
 canvas.onpointercancel=()=>{anchor=null;if(drag){entries=drag.original;drag=null;refresh()}};
 canvas.onpointerup=e=>{if(anchor){const a=anchor;anchor=null;const b=point(e);try{const m=mat.value==='default'?'concrete':mat.value,at=Number(y.value);commit([...entries,...(tool.value==='wall'?[wallPlacement(a,b,at,style.value,m,opening.value,roomRise(entries))]:roomPlacements(a,b,at,style.value,m,roof.value!=='none',roomRise(entries)))])}catch(err){reportError(err)}return}if(!drag)return;const next=structuredClone(entries),i=drag.i;entries=drag.original;drag=null;try{commit(next)}catch(e){reportError(e)}refresh(i)};
 const paintWorld=field('World surface finish',[['base','Original'],['district','Regional surface patterns']]);
 const build=async(composite,legacy)=>{
  if(composite&&!entries.length)throw Error('Draw a plan or add a placement first');
  const s=current();
  const result=await buildRegionalKit({...s,building:s.options},{legacy,composition:composite?entries:null});
  if(paintWorld.value==='district'){
   const {coatDistrict}=await import('./skin/finish/district.js');
   coatDistrict(result);
  }
  const links=result.regionIndex?.regions.reduce((n,r)=>n+r.links.length,0)??0;
  report((result.sections?.length??1)+' regions · '+(result.allRows??result.rows).length+' modules · '+links+' cross-region support links');
  return result;
 };
 button('Preview architecture destruction',async()=>preview(await build(false,false)));
 button('Export architecture GLB',async()=>{const k=await build(false,false);await downloadKit(k,'glb')});
 button('Export architecture kit',async()=>downloadKit(await build(false,true),'zip'));
 button('Preview assembled architecture',async()=>preview(await build(true,false)));
 button('Export assembled GLB',async()=>downloadKit(await build(true,false),'glb'));
 button('Export assembled architecture',async()=>downloadKit(await build(true,true),'zip'));
 button('Show structural support loads',async()=>{const k=await build(!!entries.length,false);const loads=(k.sections??[{id:'main',kit:k}]).flatMap(({id,kit})=>{
  const graph=validateSupport(kit.manifest,kit.profile),result=collapse(graph,initialHealth(graph,.5),.5);
  return kit.profile.nodes.map(n=>[id+'/'+n.id,Math.round(100*(result.loads[n.id]??0)/n.capacity)]);
 }).sort((a,b)=>b[1]-a[1]);report('Highest gameplay load ratios: '+loads.slice(0,8).map(([id,pct])=>id+' '+pct+'%').join('; ')+' · '+k.triangles.join('/')+' LOD triangles')});
 button('Save architectural prefab',()=>saveProject({version:1,kind:'mazat-architecture-prefab',entries}));
 const file=document.createElement('input');file.type='file';file.accept='.json';file.hidden=true;root.append(file);
 button('Open architectural prefab',()=>file.click());file.onchange=async()=>{try{const f=file.files[0];if(!f||f.size>500000)throw Error('Invalid prefab file');const p=JSON.parse(await f.text());if(p.version!==1||p.kind!=='mazat-architecture-prefab'||!Array.isArray(p.entries))throw Error('Invalid prefab');commit(p.entries)}catch(e){reportError(e)}finally{file.value=''}};
 refresh();
}
