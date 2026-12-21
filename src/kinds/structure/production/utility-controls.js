// All readouts come from the live network. DOM writes are capped at 5 Hz
// apart from explicit operator commands and session changes.
const node=(parent,tag,cls,label)=>{
 const el=document.createElement(tag);
 if(cls)el.className=cls;
 if(label)el.textContent=label;
 parent.append(el);return el;
};
const setText=(el,label)=>{if(el.textContent!==label)el.textContent=label};
const gridName=(name,i)=>{
 const lot=String(name).match(/lot(\d+)$/);
 return lot?'Lot '+(Number(lot[1])+1):'Grid '+(i+1);
};
const serviceParts=[
 ['wire','Short wiring','Repair wiring'],
 ['panel','Break panel','Repair panel'],
 ['pipe','Burst pipe','Repair pipe'],
 ['valve','Break valve','Repair valve'],
 ['pump','Break pump','Repair pump'],
 ['generator','Break generator','Repair generator'],
 ['sprinkler','Break sprinkler','Repair sprinkler'],
 ['drain','Break drain','Repair drain'],
 ['supply','Break supply','Repair supply'],
 ['lamp','Break light','Repair light'],
 ['tap','Break tap','Repair tap']
];
export function mountUtilityControls(parent,{session,blocked,focus=null}){
 const panel=node(parent,'details','mazat-utilities');
 panel.open=true;panel.hidden=true;
 node(panel,'summary',null,'Power & water');
 const label=node(panel,'label','services-zone','Utility zone');
 const picker=node(label,'select');picker.setAttribute('aria-label','Utility zone');
 const meters=node(panel,'div','services-grid'),displays={};
 for(const [key,name] of [['power','Electricity'],['pressure','Pressure'],['depth','Flood depth'],['flow','Water inflow']]){
  const cell=node(meters,'div','services-readout',name);
  displays[key]=node(cell,'b');displays[key].dataset.meter=key;
 }
 const alerts=node(panel,'div','services-alarms'),events=node(panel,'div','services-events');
 const note=node(panel,'div','services-note');note.setAttribute('role','status');
 const buttons=[];
 let last=null,elapsed=0,signature='',pending=false,closed=false;
 const selected=()=>session().network.zones.get(picker.value);
 function group(title){
  node(panel,'strong','services-title',title);
  return node(panel,'div','services-grid');
 }
 function button(area,action,name,run){
  const el=node(area,'button',null,name);el.type='button';el.dataset.action=action;
  el.onclick=async()=>{
   const s=session(),zone=selected();
   if(!zone||closed||pending||blocked()||s.streaming)return;
   const key=zone.key;
   try{
    const result=run(s,zone);
    if(result?.then){pending=true;note.textContent='Applying impact or repair…';refresh()}
    const message=await result;
    if(!closed&&session()===s&&picker.value===key)note.textContent=message;
   }catch(e){if(!closed&&session()===s)note.textContent=e.message}
   finally{pending=false;if(!closed)refresh()}
  };
  return el;
 }
 function command(area,action,flag,on,off,role){
  const el=button(area,action,on,(s,z)=>{
   const label=el.textContent;
   if(!s.network.command(z.key,action))return action==='reset'?
    'Reset blocked. Check upstream power, damaged wiring, overload and standing water.':'Control unavailable for this zone.';
   return label+' · Command accepted';
  });
  buttons.push({el,flag,on,off,role,action});
 }
 const building=group('Shared grid');
 command(building,'main','mainOff','Cut power','Restore power');
 command(building,'backup','backup','Start backup','Stop backup');
 command(building,'water','waterOff','Close mains','Open mains');
 if(focus)button(building,'focus','View zone',(_,z)=>{focus(z);return 'Viewing floor '+(z.floor+1)});
 const branch=group('Selected zone');
 if(focus){
  const bay=button(branch,'bay','View service bay',(_,z)=>{
   const ref=['panel','wire','pipe','sprinkler','pump','generator','valve','tap'].flatMap(key=>z.roles[key]??[])[0];
   if(!ref)return 'Choose a zone with utility hardware.';
   focus(z,ref);return 'Viewing service hardware on floor '+(z.floor+1);
  });
  bay.className='services-bay';buttons.push({el:bay,action:'bay'});
 }
 command(branch,'breaker','isolated','Isolate circuit','Connect circuit');
 command(branch,'reset',null,'Reset breaker');
 command(branch,'valve','valveClosed','Close valve','Open valve');
 command(branch,'drain','draining','Start draining','Stop draining');
 command(branch,'tap','tapOpen','Open tap','Close tap','tap');
 command(branch,'sprinkler','manualSpray','Start sprinkler','Stop sprinkler','sprinkler');
 const incidents=node(panel,'details','services-incidents');
 node(incidents,'summary',null,'Faults & repairs');
 const grid=node(incidents,'div','services-grid');
 command(grid,'overload','overload','Add overload','Clear overload');
 for(const [role,damage,repair] of serviceParts){
  for(const fix of [false,true]){
   const el=button(grid,(fix?'fix-':'hit-')+role,fix?repair:damage,async(s,z)=>{
    const ok=await s.network.strike(z.key,role,fix);
    if(!ok)return 'No change. Check the component and wait for pending damage to settle.';
    if(!fix)return damage+' · Impact applied';
    return 'Repair applied. Reset any tripped breaker when the fault clears.';
   });
   buttons.push({el,role,fix});
  }
 }
 function refresh(){
  const s=session(),network=s.network,zones=network.zones;
  if(!zones.size){panel.hidden=true;signature='';return}
  if(panel.hidden)panel.hidden=false;
  const next=[...zones.keys()].join('|');
  if(network!==last||signature!==next){
   const prior=picker.value,grids=[...new Set(Array.from(zones.values(),z=>z.grid))];
   const rows=Array.from(zones.values()).sort((a,b)=>grids.indexOf(a.grid)-grids.indexOf(b.grid)||a.floor-b.floor);
   picker.replaceChildren();
   for(const z of rows)picker.add(new Option(gridName(z.grid,grids.indexOf(z.grid))+' · Floor '+(z.floor+1),z.key));
   if(zones.has(prior))picker.value=prior;
   last=network;signature=next;note.textContent='';
  }
  const z=selected();if(!z)return;
  const power=z.arcing?'Arcing':z.tripped?'Tripped':z.isolated?'Isolated':z.powered?(z.mainOff?'Backup':'Online'):'Outage';
  setText(displays.power,power);
  const state=z.powered?'good':'warn';if(displays.power.dataset.state!==state)displays.power.dataset.state=state;
  setText(displays.pressure,Math.round(z.pressure*100)+'%');
  setText(displays.depth,(z.depth*100).toFixed(1)+' cm');
  setText(displays.flow,((z.inflow??z.flow)*1000).toFixed(1)+' L/s');
  const active=[];
  if(z.tripped)active.push('Breaker tripped');
  if(z.overload)active.push('Overload');
  if(z.waterOff)active.push('Mains closed');
  if(z.valveClosed)active.push('Valve closed');
  if(z.leaking)active.push('Leaking');
  if(z.spraying)active.push('Sprinkler active');
  if(z.draining)active.push((z.drainFlow??0)<.2?'Manual drainage':'Pumping');
  if(z.depth>=.08)active.push('Flood short risk');
  setText(alerts,active.join(' · '));
  const counts=network.stats();
  setText(events,counts.blackouts+' offline · '+counts.flooded+' flooded · '+counts.ignitions+' ignitions');
  for(const {el,flag,on,off,role,fix,action} of buttons){
   const refs=role?z.roles[role]:null;
   const absent=action==='bay'?!['panel','wire','pipe','sprinkler','pump','generator','valve','tap'].some(r=>z.roles[r]?.length):!!role&&!refs?.length;
   if(el.hidden!==absent)el.hidden=absent;
   if(absent)continue;
   if(flag){
    setText(el,z[flag]?off:on);
    const checked=String(!!z[flag]);if(el.getAttribute('aria-pressed')!==checked)el.setAttribute('aria-pressed',checked);
   }
   let disabled=pending||blocked()||s.streaming||action==='reset'&&!z.tripped;
   if(fix!==undefined)disabled||=!refs.some(({key,id})=>{
    const rt=s.rooms.get(key)?.rt,hp=rt?.health.get(id);
    return fix?hp<rt?.maximum.get(id):hp>0;
   });
   if(el.disabled!==!!disabled)el.disabled=!!disabled;
  }
 }
 function selectZone(z){
  if(!z)return;
  picker.value=z.key;note.textContent='';refresh();
 }
 function findPiece(world,id){
  for(const z of session().network.zones.values()){
   if(Object.values(z.roles).some(items=>items.some(ref=>ref.key===world&&ref.id===id)))return z;
  }
 }
 picker.onchange=()=>{note.textContent='';refresh()};
 panel.ontoggle=()=>{if(!closed&&panel.open)refresh()};
 refresh();
 return {
  tick(dt){elapsed+=dt;if(elapsed>=.2){elapsed=0;if(panel.open||last!==session().network)refresh()}},
  selectFloor(id){selectZone(Array.from(session().network.zones.values()).find(z=>Object.values(z.roles).some(items=>items.some(ref=>ref.key===id))))},
  selectPiece(world,id){const z=findPiece(world,id);selectZone(z);return z},
  reset(){last=null;refresh()},
  dispose(){closed=true;panel.remove()}
 };
}
