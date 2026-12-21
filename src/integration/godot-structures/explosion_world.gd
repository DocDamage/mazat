extends "res://addons/mazat_structures/fire_world.gd"
const Wave=preload("res://addons/mazat_structures/shockwave_director.gd")
@export var shockwaves:Node
var wave_epoch:=0
func configure_supported(path:String,profile:String,allow_raw:=false)->Error:
 var err:=super.configure_supported(path,profile,allow_raw)
 if err!=OK:return err
 if shockwaves==null:
  shockwaves=secondary_director.get_node_or_null("Shockwaves")
  if shockwaves==null:
   shockwaves=Wave.new();shockwaves.name="Shockwaves";shockwaves.quality_source=secondary_director;secondary_director.add_child(shockwaves)
 if not shockwaves.register_world(self):return ERR_CANT_CREATE
 return OK
func queue_event(event:Dictionary,repair:=false)->bool:
 if str(event.get("eventId","")).begins_with("wave:") or event.has("_wave_heat"):return false
 return super.queue_event(event,repair)
func queue_wave_hit(id:String,event_id:String,e:Dictionary,row:Dictionary)->bool:
 if not pieces.has(id) or health_map[id]<=0:return false
 var p:Node3D=pieces[id];var bounds:=deform_bounds(p)
 var point:=p.to_global(p.to_local(e.origin).clamp(bounds.position,bounds.end))
 var n:Vector3=row.normal
 var damage:float=maximum[id]*float(row.amount)*2.25
 return super.queue_event({"eventId":event_id,"point":point,"normal":n,"impulse":n*float(row.amount)*125.0,"operations":[{"id":id,"amount":damage}],"_wave_heat":float(e.heat)*float(row.amount)},false)
func plan_event(event:Dictionary,repair:=false)->Dictionary:
 var plan:=super.plan_event(event,repair)
 if plan.ok and not plan.get("duplicate",false) and not repair and str(plan.id).begins_with("wave:"):
  plan.wave_heat=clampf(float(event.get("_wave_heat",0.0)),0,1)
 return plan
func finalize(plan:Dictionary,result_metrics:Dictionary)->void:
 if plan.has("wave_heat") and plan.wave_heat>0:
  for id in plan.affected:
   if plan.health[id]>0:expose_heat(id,plan.wave_heat)
 super.finalize(plan,result_metrics)
func on_debris_body_activated(body:RigidBody3D,row:Dictionary)->void:
 wave_epoch+=1;body.set_meta("wave_epoch",wave_epoch)
 super.on_debris_body_activated(body,row)
func save_supported()->Dictionary:
 if is_instance_valid(shockwaves) and not shockwaves.waves.is_empty():return {"ok":false,"reason":"wait for shockwave"}
 return super.save_supported()
func _exit_tree()->void:
 if is_instance_valid(shockwaves):shockwaves.remove_world(self)
 super._exit_tree()
