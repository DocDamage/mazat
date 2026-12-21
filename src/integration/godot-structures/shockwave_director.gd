extends Node
const Model=preload("res://addons/mazat_structures/shockwave_model.gd")
const FX=preload("res://addons/mazat_structures/shockwave_fx.gd")
@export var quality_source:Node
@export var forced_quality:=-1
@export var visuals_enabled:=true
var index:=Model.new()
var worlds:={}
var waves:Array[Dictionary]=[]
var ledger:={}
var serial:=0
var fx:Node3D
var clock:=0.0
var counts:={"accepted":0,"duplicates":0,"dropped":0,"dispatched":0,"body_kicks":0,"peak_waves":0,"peak_targets":0}
func _ready()->void:
 if visuals_enabled:
  fx=FX.new();fx.quality_source=quality_source;add_child(fx)
func quality()->int:
 return clampi(forced_quality if forced_quality>=0 else (quality_source.quality() if is_instance_valid(quality_source) else 0),0,3)
func register_world(w:Node3D)->bool:
 if worlds.size()>=64 and not worlds.has(w.structure_key):return false
 if worlds.has(w.structure_key) and worlds[w.structure_key]!=w:return false
 worlds[w.structure_key]=w
 refresh_world(w);return true
func refresh_world(w:Node3D)->void:
 if worlds.get(w.structure_key)!=w:return
 var records:={}
 for id in w.pieces:
  var p:Node3D=w.pieces[id]
  records[id]=p.to_global(w.deform_bounds(p).get_center())
 index.register_world(w.structure_key,records)
func refresh_piece(w:Node3D,id:String)->bool:
 if worlds.get(w.structure_key)!=w or not w.pieces.has(id):return false
 var p:Node3D=w.pieces[id]
 return index.update_piece(w.structure_key,id,p.to_global(w.deform_bounds(p).get_center()))
func remove_world(w:Node3D)->void:
 if worlds.get(w.structure_key)==w:worlds.erase(w.structure_key);index.remove_world(w.structure_key)
func submit(event:Dictionary)->bool:
 if not Model.valid(event):return false
 if ledger.has(event.id):counts.duplicates+=1;return false
 if waves.size()>=8:counts.dropped+=1;return false
 var e:=event.duplicate()
 var lim:Dictionary=Model.LIMITS[quality()]
 var targets:=index.query(e,lim.targets,func(key,id):return is_instance_valid(worlds.get(key)) and worlds[key].health_map.get(id,0)>0)
 var bodies:Array[Dictionary]=[]
 if is_instance_valid(quality_source):
  for instance in quality_source.physical_bodies:
   if bodies.size()>=lim.bodies:break
   if not is_instance_id_valid(instance):continue
   var b=instance_from_id(instance)
   if not b is RigidBody3D or not b.is_inside_tree():continue
   var s:=Model.sample(e.origin,b.global_position,e.radius,e.strength)
   if not s.is_empty() and s.amount>.01:
    bodies.append({"instance":instance,"epoch":b.get_meta("wave_epoch",-1),"arrival":s.arrival})
 ledger[e.id]=true
 if ledger.size()>1024:ledger.erase(ledger.keys()[0])
 waves.append({"event":e,"targets":targets,"bodies":bodies,"age":0.0})
 counts.accepted+=1;counts.peak_waves=maxi(counts.peak_waves,waves.size());counts.peak_targets=maxi(counts.peak_targets,targets.size())
 if is_instance_valid(fx):fx.burst(e,quality())
 # Existing region effect service supplies pooled dust/chips and material audio.
 for w in worlds.values():
  if is_instance_valid(w.destruction_effects):
   w.destruction_effects.submit({"world":"wave","piece":e.id,"kind":"concrete","point":e.origin,"normal":Vector3.UP,"damage":float(e.strength),"broken":true,"internal":false});break
 return true
func _process(dt:float)->void:
 if waves.is_empty():return
 clock+=dt
 var quota:int=Model.LIMITS[quality()].dispatch
 var kick_quota:int=Model.LIMITS[quality()].bodies
 for wave in waves:
  wave.age+=dt
  var e:Dictionary=wave.event
  for i in range(wave.bodies.size()-1,-1,-1):
   var row:Dictionary=wave.bodies[i]
   if wave.age<row.arrival or kick_quota<=0:continue
   wave.bodies.remove_at(i)
   if not is_instance_id_valid(row.instance) or not is_instance_valid(quality_source) or not quality_source.physical_bodies.has(row.instance):continue
   var b=instance_from_id(row.instance)
   if not b is RigidBody3D or b.get_meta("wave_epoch",-2)!=row.epoch:continue
   var s:=Model.sample(e.origin,b.global_position,e.radius,e.strength)
   if s.is_empty():continue
   b.sleeping=false;b.linear_velocity=(b.linear_velocity+s.normal*float(s.amount)*5.0).limit_length(16.0)
   counts.body_kicks+=1;kick_quota-=1
  var i:=0
  while i<wave.targets.size() and quota>0:
   var row:Dictionary=wave.targets[i]
   if wave.age<row.arrival:break
   var w=worlds.get(row.world)
   if not is_instance_valid(w) or w.health_map.get(row.id,0)<=0:
    wave.targets.remove_at(i);continue
   if not w.active_event.is_empty() or not w.pending.is_empty():i+=1;continue
   var p:Node3D=w.pieces[row.id]
   var fresh:=Model.sample(e.origin,p.to_global(w.deform_bounds(p).get_center()),e.radius,e.strength)
   if fresh.is_empty() or fresh.amount<=.01:wave.targets.remove_at(i);continue
   if w.queue_wave_hit(row.id,"wave:"+e.id+":"+str(row.id).sha256_text().substr(0,24),e,fresh):
    counts.dispatched+=1;quota-=1
   else:counts.dropped+=1
   wave.targets.remove_at(i)
 for i in range(waves.size()-1,-1,-1):
  var wave:Dictionary=waves[i]
  if wave.age>3.0:
   counts.dropped+=wave.targets.size()+wave.bodies.size();waves.remove_at(i)
  elif wave.targets.is_empty() and wave.bodies.is_empty():waves.remove_at(i)
func pending_for(key:String)->bool:
 for wave in waves:
  for row in wave.targets:
   if row.world==key:return true
 return false
func stats()->Dictionary:
 var s:=counts.duplicate();s.active=waves.size();s.indexed=index.size;return s
