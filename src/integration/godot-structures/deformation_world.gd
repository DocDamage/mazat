extends "res://addons/mazat_structures/stress_world.gd"
const Deform=preload("res://addons/mazat_structures/deformation_model.gd")
const DeformGeometry=preload("res://addons/mazat_structures/deformation_geometry.gd")
const DeformedJob=preload("res://addons/mazat_structures/deformed_fracture_job.gd")
const DeformDisplay=preload("res://addons/mazat_structures/deformation_display.gd")
@export var deform_enabled:=true
var deformations:={}
var resting:={}
var deformation_display:=DeformDisplay.new()
var deformation_metrics:={}
func configure_supported(path:String,profile:String,allow_raw:=false)->Error:
	var err:=super.configure_supported(path,profile,allow_raw)
	if err!=OK:return err
	for id in pieces:deformations[id]=Deform.blank()
	# Load ratio of every member in the sound, unloaded structure.
	var rows:Dictionary=Model.evaluate(graph.order,graph.nodes,maximum,kinds,maximum,{},0.0,0).rows
	for id in rows:resting[id]=rows[id].ratio
	stress_updated.connect(advance_deformation)
	return OK
func deform_bounds(p:Node3D)->AABB:
	return snapshot_info.get(p.states.intact.sha256,{}).get("bounds",AABB(Vector3(-.5,-.5,-.5),Vector3.ONE))
func prepare_stress_job(job:RefCounted)->void:
	if deform_enabled:
		job.deformation_states=deformations.duplicate();job.resting=resting
func advance_deformation(_rows:Dictionary)->void:
	if deform_enabled and stress_job!=null and stress_job.result.has("deformations"):
		deformations=stress_job.result.deformations
func plan_event(event:Dictionary,repair:=false)->Dictionary:
	var plan:=super.plan_event(event,repair)
	if repair and plan.ok and not plan.get("duplicate",false):
		var factors:={}
		for id in deformations:
			factors[id]=1.0 if plan.health[id]>=maximum[id] and plan.affected.has(id) else Deform.capacity_factor(deformations[id])
		var rows:Dictionary=Model.evaluate(graph.order,graph.nodes,maximum,kinds,plan.health,live_loads,0.0,0,factors).rows
		for id in plan.affected:
			if plan.health[id]>0 and (not rows[id].rooted or rows[id].ratio>1):return reject("deformed repair unstable")
	return plan
func finalize(plan:Dictionary,result_metrics:Dictionary)->void:
	for id in plan.get("affected",{}):
		if plan.get("repair",false):
			if plan.health[id]>=maximum[id]:deformations[id]=Deform.blank()
		elif deform_enabled and not plan.get("internal",false):
			var amount:float=maxf(0,health_map[id]-plan.health[id])/maximum[id]
			var p:Node3D=pieces[id]
			var direction:Vector3=p.global_transform.basis.inverse()*plan.impulse
			deformations[id]=Deform.impact(deformations[id],kinds[id],amount,direction)
	super.finalize(plan,result_metrics)
func new_recipe(p:Node3D,plan:Dictionary,e:Dictionary,proxy:bool,shards:int,budget:int)->Dictionary:
	var r:=super.new_recipe(p,plan,e,proxy,shards,budget)
	var id:String=p.record.pieceId
	# Freeze the actually displayed deformation at the moment of fracture.
	var state:Dictionary=deformation_display.active[id].state if deformation_display.valid_active(self,id) else deformations[id]
	r.deformation=state.duplicate(true)
	if plan.get("internal",false) and Deform.magnitude(state)>.0001:r.point=array3(DeformGeometry.warp_point(vec(r.point),deform_bounds(p),state))
	return r
func job_for(p:Node3D,r:Dictionary,use_gpu:bool)->RefCounted:
	var base:=super.job_for(p,r,use_gpu)
	if base==null:return null
	var job:=DeformedJob.new();job.job=base.job.duplicate()
	job.job.deformation=r.get("deformation",Deform.blank());job.job.deform_bounds=deform_bounds(p)
	return job
func valid_recipe(r:Variant)->bool:
	return super.valid_recipe(r) and Deform.valid(r.get("deformation"))
func _process(dt:float)->void:
	super._process(dt)
	if field==null or not deform_enabled:return
	deformation_display.update(self,dt)
	deformation_metrics=deformation_display.stats()
func save_supported()->Dictionary:
	var data:=super.save_supported()
	if data.has("ok") and not data.ok:return data
	data.kind="structure-runtime-deformation";data.deformations=deformations.duplicate(true)
	data.restingYield=1
	return data
func restore_supported(data:Dictionary)->Error:
	if data.get("kind")!="structure-runtime-deformation" or not data.get("deformations") is Dictionary or data.deformations.size()!=pieces.size():return ERR_INVALID_DATA
	for id in pieces:
		if not Deform.valid(data.deformations.get(id)):return ERR_INVALID_DATA
	var base:=data.duplicate();base.kind="structure-runtime-stress"
	var err:=super.restore_supported(base)
	if err==OK:
		deformations=data.deformations.duplicate(true)
		if not data.has("restingYield"):clear_resting_bend(data.get("thermal",{}))
	return err
# Older saves hold bending that members took from their own resting load. Hits
# always cost health and heat leaves a thermal state, so a member with neither
# was only ever bent by load. A real overload bends it again.
func clear_resting_bend(heated:Dictionary)->void:
	for id in deformations:
		if health_map[id]>=maximum[id] and not heated.has(id):deformations[id]=Deform.blank()
func _exit_tree()->void:
	deformation_display.close(self)
	super._exit_tree()
