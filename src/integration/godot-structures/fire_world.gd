extends "res://addons/mazat_structures/effects_world.gd"
const Heat=preload("res://addons/mazat_structures/thermal_model.gd")
const FireFX=preload("res://addons/mazat_structures/fire_visuals.gd")
@export var fire_enabled:=true
@export var fire_visuals_enabled:=true
@export_range(1,128) var max_active_heat:=128
@export var fire_visuals:Node3D
var thermal:=Heat.new()
var thermal_clock:=0.0
var thermal_revision:=0
func configure_supported(path:String,profile:String,allow_raw:=false)->Error:
 # Validate explicit fire graph before allocating any scene objects.
 var raw:Variant=JSON.parse_string(FileAccess.get_file_as_string(profile))
 if not raw is Dictionary or not raw.get("nodes") is Array:return ERR_INVALID_DATA
 var nodes:={}
 for n in raw.nodes:
  if not n is Dictionary or not n.get("id") is String or not n.get("supports") is Array:return ERR_INVALID_DATA
  nodes[n.id]=n
 for n in nodes.values():
  for edge in n.supports:
   if not edge is Dictionary or not nodes.has(edge.get("id")):return ERR_INVALID_DATA
 var probe:=Heat.new()
 if not probe.setup(nodes,{}):return ERR_INVALID_DATA
 var err:=super.configure_supported(path,profile,allow_raw)
 if err!=OK:return err
 thermal.max_active=max_active_heat
 if not thermal.setup(graph.nodes,kinds):return ERR_INVALID_DATA
 if fire_visuals==null and fire_visuals_enabled:
  fire_visuals=secondary_director.get_node_or_null("FireVisuals")
  if fire_visuals==null:
   fire_visuals=FireFX.new();fire_visuals.name="FireVisuals";fire_visuals.quality_source=secondary_director;secondary_director.add_child(fire_visuals)
 return OK
func expose_heat(id:String,intensity:=1.0)->bool:
 if not fire_enabled:return false
 var ok:=thermal.excite(id,intensity,health_map)
 if ok:thermal_revision+=1
 return ok
func cool_heat(id:String,amount:=1.0)->bool:
 var ok:=thermal.cool(id,amount)
 if ok:thermal_revision+=1
 return ok
func prepare_stress_job(job:RefCounted)->void:
 super.prepare_stress_job(job)
 job.thermal_revision=thermal_revision
 if fire_enabled:job.thermal_states=thermal.states.duplicate(true)
func stress_job_valid(job:RefCounted)->bool:
 return job.thermal_revision==thermal_revision and super.stress_job_valid(job)
func plan_event(event:Dictionary,repair:=false)->Dictionary:
 var plan:=super.plan_event(event,repair)
 if repair and plan.ok and not plan.get("duplicate",false):
  var factors:={}
  for id in deformations:
   if plan.health[id]>=maximum[id] and plan.affected.has(id):factors[id]=1.0
   else:factors[id]=Deform.capacity_factor(deformations[id])
  if fire_enabled:
   for id in thermal.states:
    if plan.affected.has(id) and thermal.states[id].heat>.12:return reject("cool before repair")
    if plan.health[id]>=maximum[id] and plan.affected.has(id):continue
    factors[id]=float(factors.get(id,1))*Heat.factor(thermal.states[id],kinds[id])
  var rows:Dictionary=Model.evaluate(graph.order,graph.nodes,maximum,kinds,plan.health,live_loads,0.0,0,factors).rows
  for id in plan.affected:
   if plan.health[id]>0 and (not rows[id].rooted or rows[id].ratio>1.0):return reject("heated repair unstable")
 return plan
func finalize(plan:Dictionary,result_metrics:Dictionary)->void:
 for id in plan.get("affected",{}):
  if plan.health[id]<=0 or (plan.get("repair",false) and plan.health[id]>=maximum[id]):thermal.reset(id)
 super.finalize(plan,result_metrics)
 update_fire_visuals()
func update_fire_visuals()->void:
 if not fire_visuals_enabled or not is_instance_valid(fire_visuals):return
 var rows:Array[Dictionary]=[]
 for id in thermal.active:
  var s:Dictionary=thermal.states[id]
  if s.heat<.18:continue
  var p:Node3D=pieces[id]
  rows.append({"id":id,"point":p.to_global(deform_bounds(p).get_center()),"heat":s.heat,"burning":s.burning})
  if rows.size()>=24:break
 fire_visuals.update_world(structure_key,rows)
func has_thermal_work()->bool:
 return fire_enabled and not thermal.active.is_empty()
func _process(dt:float)->void:
 if field!=null and has_thermal_work():
  thermal_clock=minf(.6,thermal_clock+dt)
  if task<0 and active_event.is_empty() and pending.is_empty() and thermal_clock>=Heat.INTERVALS[policy.level] and secondary_director.admit_thermal_tick(structure_key):
   thermal.step(thermal_clock,health_map,policy.level);thermal_clock=0;update_fire_visuals()
 else:thermal_clock=0.0
 super._process(dt)
func save_supported()->Dictionary:
 var data:=super.save_supported()
 if data.has("ok") and not data.ok:return data
 data.kind="structure-runtime-fire";data.thermal=thermal.states.duplicate(true);return data
func restore_supported(data:Dictionary)->Error:
 if data.get("kind")!="structure-runtime-fire" or not data.get("health") is Dictionary or not thermal.valid_save(data.get("thermal"),data.health):return ERR_INVALID_DATA
 var base:=data.duplicate();base.kind="structure-runtime-secondary"
 var err:=super.restore_supported(base)
 if err==OK:thermal.restore(data.thermal);update_fire_visuals()
 return err
func _exit_tree()->void:
 if is_instance_valid(fire_visuals):fire_visuals.remove_world(structure_key)
 super._exit_tree()
