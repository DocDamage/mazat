extends "res://addons/mazat_structures/secondary_world.gd"
const Effects=preload("res://addons/mazat_structures/destruction_fx.gd")
@export var destruction_effects:Node3D
@export var effects_enabled:=true
func configure_supported(path:String,profile:String,allow_raw:=false)->Error:
 var err:=super.configure_supported(path,profile,allow_raw)
 if err!=OK:return err
 if destruction_effects==null and effects_enabled:
  destruction_effects=secondary_director.get_node_or_null("DestructionFX")
  if destruction_effects==null:
   destruction_effects=Effects.new();destruction_effects.name="DestructionFX";destruction_effects.quality_source=secondary_director;secondary_director.add_child(destruction_effects)
 return OK
func plan_event(event:Dictionary,repair:=false)->Dictionary:
 var plan:=super.plan_event(event,repair)
 if plan.ok and not plan.get("duplicate",false):
  var n:Variant=event.get("normal",Vector3.UP)
  plan.fx_normal=n.normalized() if n is Vector3 and n.is_finite() and n.length_squared()>.001 else Vector3.UP
 return plan
func finalize(plan:Dictionary,result_metrics:Dictionary)->void:
 var rows:Array[Dictionary]=[]
 if effects_enabled and is_instance_valid(destruction_effects) and not plan.get("repair",false):
  for id in plan.get("affected",{}):
   var damage:float=clampf((health_map[id]-plan.health[id])/maximum[id],0,1)
   if damage<=.005:continue
   var internal:bool=plan.get("internal",false)
   var p:Node3D=pieces[id]
   var point:Vector3=p.to_global(deform_bounds(p).get_center()) if internal or plan.affected.size()>1 else plan.point
   rows.append({"world":structure_key,"piece":id,"kind":kinds[id],"damage":damage,"point":point,"normal":Vector3.UP if internal else plan.fx_normal,"broken":plan.health[id]<=0,"internal":internal})
 super.finalize(plan,result_metrics)
 if is_instance_valid(destruction_effects):
  for row in rows:destruction_effects.submit(row)
