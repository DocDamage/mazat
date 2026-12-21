extends RefCounted
## V59 gameplay utilities. Hydraulic storage and vertical drainage are per
## floor. All mechanical damage goes through the host's fracture transactions.
const Support=preload("res://addons/mazat_structures/support_graph.gd")
const ROLES=["panel","wire","pipe","valve","sprinkler","drain","supply","pump","generator","lamp","fuel","deck","load","tap"]
const LEGACY_ROOM=[{"id":"room_0","grid":"room","floor":0,"center":[0,0,0],"size":[6,6],"roles":{
 "deck":["floor"],"lamp":["ceiling"],"wire":["ceiling"],"pipe":["back_sill"],"fuel":["cabinet","table"],"tap":["back_sill"]}}]
const FLAGS=["isolated","mainOff","waterOff","backup","tripped","valveClosed","manualSpray","overload","tapOpen","draining","leaking","spraying","pendingIgnition"]
const TIMERS={"depth":.38,"overloadTime":1.5,"arcTime":.56,"sprayTime":3.0,"soak":2.0}
const GRID_COMMANDS={"main":"mainOff","water":"waterOff","backup":"backup"}
const LOCAL_COMMANDS={"breaker":"isolated","valve":"valveClosed","sprinkler":"manualSpray","tap":"tapOpen","drain":"draining","overload":"overload"}
const DT=.1
var worlds:Dictionary={}
var zones:Dictionary={}
var grids:Dictionary={}
var motors:Array=[]
var thermal_zones:Dictionary={}
var counters:={"trips":0,"arcs":0,"bursts":0,"maxDepth":0.0,"ignitions":0,"sprays":0,"waterDamage":0,"delivered":0.0,"removed":0.0}
var clock:=0.0
var serial:=0
var cursor:=0
var steps:=0
var skipped:=0.0
var keys:Array=[]

static func number(value:Variant,limit:float)->bool:
 return (value is float or value is int) and is_finite(value) and value>=0 and value<=limit

func add_zone(row:Variant,rid:String,w:Node3D)->bool:
 if not row is Dictionary or not Support.valid_id(row.get("id")) or not Support.valid_id(row.get("grid")):return false
 if row.id.length()>64 or row.grid.length()>64 or "-" in row.id or "-" in row.grid:return false
 if not number(row.get("floor"),19) or floor(row.floor)!=row.floor:return false
 if not row.get("center") is Array or row.center.size()!=3 or not row.get("size") is Array or row.size.size()!=2:return false
 for v in row.center:
  if not (v is int or v is float) or not is_finite(v) or absf(v)>1024:return false
 for v in row.size:
  if not number(v,1024) or v<=.005:return false
 if not row.get("roles") is Dictionary:return false
 var key:String=row.id
 if not zones.has(key):
  if zones.size()>=256:return false
  var z:={"key":key,"grid":row.grid,"floor":int(row.floor),"center":row.center.duplicate(),"size":row.size.duplicate(),
   "area":row.size[0]*row.size[1],"roles":{},"powered":true,"pressure":1.0,"flow":0.0,
   "lit":true,"arcing":false,"upstream":true,"heat":0.0,"hot":[],"incoming":0.0,"inflow":0.0,"drainFlow":0.0,"loadOn":true,"floorRefs":[]}
  for role in ROLES:z.roles[role]=[]
  for k in FLAGS:z[k]=false
  for k in TIMERS:z[k]=0.0
  zones[key]=z
  if not grids.has(row.grid):grids[row.grid]=[]
  for other in grids[row.grid]:
   if other.floor==z.floor:return false
  grids[row.grid].append(z)
 var zone:Dictionary=zones[key]
 if zone.grid!=row.grid or zone.floor!=row.floor:return false
 for role in row.roles:
  if role not in ROLES or not row.roles[role] is Array or row.roles[role].size()>96:return false
  var seen:={}
  for id in row.roles[role]:
   if not id is String or seen.has(id) or not w.pieces.has(id):return false
   seen[id]=true;zone.roles[role].append({"key":rid,"id":id})
 return true

func setup(sources:Dictionary)->bool:
 worlds=sources.duplicate()
 for rid in worlds:
  var w:Node3D=worlds[rid]
  var rows:Variant=w.manifest.get("utilityZones",LEGACY_ROOM if w.manifest.get("kit")=="production_interior" else [])
  if not rows is Array or rows.size()>120:return false
  var seen:={}
  for row in rows:
   if not add_zone(row,rid,w) or seen.has(row.id):return false
   seen[row.id]=true
 if zones.is_empty():return true
 keys=zones.keys()
 for grid in grids.values():grid.sort_custom(func(a,b):return a.floor<b.floor)
 # Resolve zone membership once. No nearest-piece search during gameplay.
 for rid in worlds:
  var w:Node3D=worlds[rid]
  thermal_zones[rid]={}
  for id in w.pieces:
   var p:Vector3=w.pieces[id].position
   var z:=nearest(p)
   thermal_zones[rid][id]=z.key
   if w.kinds[id]=="wood" and z.roles.fuel.size()<8:
    var ref:={"key":rid,"id":id}
    if not z.roles.fuel.has(ref):z.roles.fuel.append(ref)
   if p.y<=z.center[1]+.58:z.floorRefs.append({"key":rid,"id":id,"h":p.y-z.center[1]})
  for name in w.mechanisms.groups:
   var g:Dictionary=w.mechanisms.groups[name]
   if g.drive!="":continue
   if g.kind=="hinge" and g.sensor==0 and not name.ends_with("rotor") and not name.ends_with("wheel"):continue
   var z:=nearest(g.members[0].base)
   if g.floor!=null:z=grids[z.grid][0]
   motors.append({"zone":z.key,"group":g})
 refresh()
 return true

func nearest(point:Vector3)->Dictionary:
 var best:Dictionary={}
 var distance:=INF
 for z in zones.values():
  var dy:float=point.y-z.center[1]
  var d:float=(point.x-z.center[0])**2+(point.z-z.center[2])**2+(dy-1.0)**2
  if d<distance:best=z;distance=d
 return best

func health(z:Dictionary,role:String)->float:
 var value:=1.0
 for r in z.roles[role]:
  var w:Node3D=worlds[r.key]
  value=minf(value,w.health_map[r.id]/w.maximum[r.id])
 return value

func alive(r:Dictionary)->bool:
 return worlds[r.key].health_map[r.id]>0

func available(w:Node3D)->bool:
 return w.task<0 and w.active_event.is_empty() and w.pending.is_empty()

func strike(key:String,role:String,repair:=false)->bool:
 if not zones.has(key) or role not in ROLES:return false
 for r in zones[key].roles[role]:
  var w:Node3D=worlds[r.key]
  if repair and w.health_map[r.id]>=w.maximum[r.id] or not repair and not alive(r):continue
  if not w.pending.is_empty() or not w.active_event.is_empty():return false
  var token:="util_"+str(w.sequence+1)+"_"+str(serial)
  serial+=1
  if repair:
   return w.queue_event({"eventId":token,"operations":[{"id":r.id,"amount":w.maximum[r.id]}]},true)
  return w.queue_surface_hit(r.id,token,w.pieces[r.id].global_position,Vector3.BACK,Vector3.FORWARD*6,w.maximum[r.id]*4)
 return false

func command(key:String,action:String)->bool:
 if not zones.has(key):return false
 var z:Dictionary=zones[key]
 if action=="sprinkler" and z.roles.sprinkler.is_empty():return false
 if action=="tap" and z.roles.tap.is_empty():return false
 if GRID_COMMANDS.has(action):
  var flag:String=GRID_COMMANDS[action]
  var state:bool=not z[flag]
  for floor_zone in grids[z.grid]:floor_zone[flag]=state
 elif LOCAL_COMMANDS.has(action):
  var flag:String=LOCAL_COMMANDS[action]
  z[flag]=not z[flag]
  if flag=="overload" and not z.overload:z.overloadTime=0.0
 elif action=="reset":
  if not z.tripped or not z.upstream or z.depth>=.08 or z.overload or health(z,"wire")<.8 or health(z,"panel")<.8:return false
  z.tripped=false;z.overloadTime=0.0
 else:return false
 refresh()
 return true

func stats()->Dictionary:
 var info:=counters.duplicate()
 info.zones=zones.size();info.flooded=0;info.water=0.0;info.blackouts=0
 info.steps=steps;info.discardedTime=skipped
 for z in zones.values():
  if z.depth>.001:info.flooded+=1
  info.water+=z.depth*z.area
  if not z.powered:info.blackouts+=1
 return info

func save()->Dictionary:
 var data:={"version":1,"zones":{},"counters":counters.duplicate(),"serial":serial,"clock":clock}
 for z in zones.values():
  var state:={}
  for k in FLAGS:state[k]=z[k]
  for k in TIMERS:state[k]=z[k]
  data.zones[z.key]=state
 return data

func valid(data:Variant)->bool:
 if not data is Dictionary or data.get("version")!=1 or not data.get("zones") is Dictionary or data.zones.size()!=zones.size():return false
 if not number(data.get("serial"),1e12) or data.serial!=floor(data.serial) or not number(data.get("clock"),.21):return false
 if not data.get("counters") is Dictionary or data.counters.size()!=counters.size():return false
 for k in counters:
  if not number(data.counters.get(k),1e12):return false
 for key in zones:
  var state:Variant=data.zones.get(key)
  if not state is Dictionary:return false
  for flag in FLAGS:
   if not state.get(flag) is bool:return false
  for k in TIMERS:
   if not number(state.get(k),TIMERS[k]):return false
 for grid in grids.values():
  for z in grid:
   for flag in GRID_COMMANDS.values():
    if data.zones[z.key][flag]!=data.zones[grid[0].key][flag]:return false
 return true

func restore(data:Dictionary)->void:
 if data.is_empty():refresh();return
 serial=int(data.serial);clock=data.clock;counters=data.counters.duplicate()
 for key in zones:
  var z:Dictionary=zones[key]
  for flag in FLAGS:z[flag]=data.zones[key][flag]
  for timer in TIMERS:z[timer]=data.zones[key][timer]
  z.arcing=z.arcTime>0
 refresh()

# One floor pass propagates feeder availability and branch pressure up each
# riser. Local isolation does not interrupt another floor's through-feed.
func refresh(dt:=0.0)->void:
 for grid in grids.values():
  var base:Dictionary=grid[0]
  var feed:bool=not base.mainOff or (base.backup and health(base,"generator")>=.8)
  var water:=0.0 if base.waterOff else 1.0
  for z in grid:
   z.upstream=feed
   var fault:bool=health(z,"wire")<.8 or health(z,"panel")<.8
   var live:bool=feed and not z.tripped and not z.isolated
   z.arcTime=maxf(0.0,z.arcTime-dt)
   z.overloadTime=minf(1.5,z.overloadTime+dt) if z.overload and live else 0.0
   if live and (fault or z.overloadTime>=1.5 or z.depth>=.08):
    z.tripped=true;z.arcTime=.55;z.pendingIgnition=true
    counters.trips+=1;counters.arcs+=1
   z.arcing=z.arcTime>0
   feed=feed and not z.tripped and not fault
   z.powered=feed and not z.isolated
   z.lit=z.powered and health(z,"lamp")>0
   z.loadOn=z.powered and health(z,"load")>0
   if health(z,"supply")<.8:water=0.0
   var branch:bool=not z.valveClosed and health(z,"valve")>=.8
   var boost:=1.0 if z.floor<4 or (base.powered and health(base,"pump")>=.8) else .6
   z.pressure=water*maxf(.4,1.0-z.floor*.025)*boost if branch else 0.0
   var pipe:=health(z,"pipe")
   var damage:=1.0-pipe if pipe<.8 and branch else 0.0
   water*=1.0-.18*damage
   var leak:bool=damage>0 and z.pressure>0
   if leak and not z.leaking:counters.bursts+=1
   z.leaking=leak;z.flow=.48*z.pressure*damage
   z.inflow=z.flow
   if z.tapOpen and health(z,"tap")>0:z.inflow+=.09*z.pressure
   z.sprayTime=maxf(0,z.sprayTime-dt)
   if z.heat>=.5:z.sprayTime=3.0
   var spray:bool=not z.roles.sprinkler.is_empty() and z.pressure>0 and health(z,"sprinkler")>=.8 and (z.sprayTime>0 or z.manualSpray)
   if spray:
    if not z.spraying:counters.sprays+=1
    z.inflow+=.08*z.pressure
   z.spraying=spray
   z.drainFlow=.012 if not z.roles.drain.is_empty() and health(z,"drain")>0 else 0.0
   if z.draining:z.drainFlow+=.25 if z.powered and health(z,"pump")>=.8 else .10
 for m in motors:m.group.powered=zones[m.zone].powered

# Pull only the bounded thermal active set. Never inspect all scene meshes.
func sample_heat()->void:
 for z in zones.values():
  z.hot.clear();z.heat=0.0;z.incoming=0.0
 for rid in worlds:
  var w:Node3D=worlds[rid]
  if not w.fire_enabled or w.thermal.active.is_empty():continue
  for id in w.thermal.active:
   var z:Dictionary=zones[thermal_zones[rid][id]]
   var s:Dictionary=w.thermal.states[id]
   z.heat=maxf(z.heat,1.0 if s.burning else s.heat)
   if s.heat>.005:z.hot.append({"key":rid,"id":id})

func drain_grid(grid:Array)->void:
 # Runoff uses previous depth, so ordinary transfer crosses only one floor
 # per step. Overflow above the storage cap is transferred immediately.
 for i in range(grid.size()-1,-1,-1):
  var z:Dictionary=grid[i]
  var volume:float=z.depth*z.area+z.incoming+z.inflow*DT
  counters.delivered+=z.inflow*DT
  var removed:=minf(volume,z.drainFlow*DT)
  counters.removed+=removed;volume-=removed
  var open:bool=health(z,"deck")<=0
  var spill:float=z.depth*z.area*1.5*DT if open else (maxf(0,z.depth-.035)*z.area*.55*DT if i>0 else 0.0)
  spill=clampf(maxf(spill,volume-.38*z.area),0.0,volume)
  if i>0:grid[i-1].incoming+=spill
  else:counters.removed+=spill
  z.depth=clampf((volume-spill)/z.area,0,.38)
  counters.maxDepth=maxf(counters.maxDepth,z.depth)
  z.soak=minf(2.0,z.soak+DT) if z.depth>=.06 else 0.0

func ignite(z:Dictionary)->void:
 for r in z.roles.fuel:
  var w:Node3D=worlds[r.key]
  if w.kinds[r.id]!="wood" or not w.fire_enabled or not alive(r):continue
  if not available(w):return
  if w.expose_heat(r.id,1.0):
   w.update_fire_visuals()
   if w.thermal.states[r.id].fuel>0:counters.ignitions+=1
   z.pendingIgnition=false;z.arcTime=.55;z.arcing=true
  return
 z.pendingIgnition=false

func water_hit(z:Dictionary)->bool:
 for role in ["fuel","deck"]:
  for r in z.roles[role]:
   if not alive(r):continue
   var w:Node3D=worlds[r.key]
   if not available(w):return false
   var amount:float=w.maximum[r.id]*(.09 if z.depth>=.20 else .04)
   var token:="soak_"+str(w.sequence+1)+"_"+str(serial)
   serial+=1
   var queued:bool=w.queue_surface_hit(r.id,token,w.pieces[r.id].global_position,Vector3.UP,Vector3.DOWN*.2,amount)
   if queued:
    z.soak=0.0;counters.waterDamage+=1
    w.splash(r.id,.3)
   return queued
 return false

func effects(quality:int)->void:
 var hits:=1 if quality>=2 else 2
 var cooling:=16 if quality>=2 else 32
 var arcs:=4
 for i in keys.size():
  var z:Dictionary=zones[keys[(cursor+i)%keys.size()]]
  if arcs>0 and z.pendingIgnition:ignite(z);arcs-=1
  if hits>0 and z.soak>=2.0 and water_hit(z):hits-=1
  # Active fuel is priority work, independent of the cosmetic wetness cap.
  if z.spraying and not z.arcing:
   for r in z.roles.fuel:
    var w:Node3D=worlds[r.key]
    if available(w) and w.thermal.states.get(r.id,{}).get("heat",0)>0:
     w.cool_heat(r.id,.2*z.pressure);w.splash(r.id,.12)
   for j in z.hot.size():
    if cooling<=0:break
    var r:Dictionary=z.hot[(steps+j)%z.hot.size()]
    var w:Node3D=worlds[r.key]
    if available(w) and not z.roles.fuel.has(r):
     w.cool_heat(r.id,.2*z.pressure)
     w.splash(r.id,.12);cooling-=1
 # Standing water only wets nearby surfaces. Later frames cover any
 # skipped surfaces by starting at a rotating offset.
 if cooling>0:
  for i in keys.size():
   var z:Dictionary=zones[keys[(cursor+i)%keys.size()]]
   if z.depth<=.01:continue
   for j in z.floorRefs.size():
    if cooling<=0:break
    var r:Dictionary=z.floorRefs[(steps+j)%z.floorRefs.size()]
    if r.h>z.depth+.2 or not alive(r):continue
    var w:Node3D=worlds[r.key]
    if available(w):
     w.splash(r.id,.06)
     if w.thermal.states.has(r.id):w.cool_heat(r.id,.09)
     cooling-=1
 cursor=(cursor+1)%keys.size()

func tick(dt:float,quality:=0)->void:
 if keys.is_empty() or not is_finite(dt) or dt<=0:return
 skipped+=maxf(0,clock+dt-.2)
 clock=minf(.2,clock+dt)
 while clock+.00000001>=DT:
  clock=maxf(0,clock-DT);steps+=1
  sample_heat()
  refresh(DT)
  for grid in grids.values():drain_grid(grid)
  effects(quality)
