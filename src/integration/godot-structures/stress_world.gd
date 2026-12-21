extends "res://addons/mazat_structures/adaptive_world.gd"
const Model=preload("res://addons/mazat_structures/stress_model.gd")
const StressJob=preload("res://addons/mazat_structures/stress_job.gd")
const Display=preload("res://addons/mazat_structures/crack_display.gd")
@export var stress_enabled:=true
@export var crack_visuals:=true
@export_range(1,16) var stress_batch:=8
var kinds:={}
var maximum:={}
var live_loads:={}
var load_revision:=0
var crack_points:={}
var stress_rows:={}
var stress_metrics:={}
var stress_clock:=0.0
var visual_clock:=0.0
var task:=-1
var stress_job:RefCounted
var display:=Display.new()
var restoring_stress:=false
var retry_delay:=0.0
var stress_events:=0
var last_failure:=""
signal stress_updated(rows:Dictionary)
func material_kind(mesh:Mesh)->String:
	for i in mesh.get_surface_count():
		var m:=mesh.surface_get_material(i)
		if m!=null:
			var kind:=Model.infer(m.resource_name,"")
			if kind=="steel" or kind=="concrete":return kind
	return super.material_kind(mesh)
func configure_supported(path:String,profile:String,allow_raw:=false)->Error:
	var raw=JSON.parse_string(FileAccess.get_file_as_string(profile))
	if not raw is Dictionary or not raw.get("nodes") is Array:return ERR_INVALID_DATA
	for n in raw.nodes:
		if not n is Dictionary or (n.has("material") and not Model.MATERIALS.has(n.material)):return ERR_INVALID_DATA
		for key in ["shearCapacity","bendingCapacity"]:
			if n.has(key) and not Support.positive(n[key]):return ERR_INVALID_DATA
	var r:=super.configure_supported(path,profile,allow_raw)
	if r!=OK:return r
	for id in graph.order:
		var p:Node3D=pieces[id]
		var kind:String=graph.nodes[id].get("material",Model.infer(p.record.piece,snapshot_info.get(p.states.intact.sha256,{}).get("kind","stone")))
		kinds[id]=kind;maximum[id]=float(graph.records[id].maxHealth)
		crack_points[id]=snapshot_info.get(p.states.intact.sha256,{}).get("bounds",AABB()).get_center()
	transaction_completed.connect(track_result)
	return OK
# External load is gameplay load units comparable with support.json weights.
# Host may compute this from contact mass, occupancy or moving equipment.
func valid_load(amount:Variant)->bool:
	return (amount is int or amount is float) and is_finite(float(amount)) and amount>=0 and amount<=1000000
func set_live_load(id:String,amount:float)->bool:
	if not maximum.has(id) or not valid_load(amount):return false
	var old:Dictionary=live_loads.get(id,{"weight":0.0,"shear":0.0,"bending":0.0})
	return set_live_forces(id,amount,old.shear,old.bending)
func set_live_forces(id:String,weight:float,shear:float,bending:float)->bool:
	if not maximum.has(id) or not valid_load(weight) or not valid_load(shear) or not valid_load(bending):return false
	var next={"weight":weight,"shear":shear,"bending":bending}
	if live_loads.get(id,{})==next:return true
	if weight==0 and shear==0 and bending==0:live_loads.erase(id)
	else:live_loads[id]=next
	load_revision+=1;return true
func queue_event(event:Dictionary,repair:=false)->bool:
	if str(event.get("eventId","")).begins_with("stress:"):return false
	return super.queue_event(event,repair)
func plan_event(event:Dictionary,repair:=false)->Dictionary:
	if busy or graph==null or pieces.is_empty():return reject("unavailable or busy")
	var id=event.get("eventId")
	if not event_id_valid(id) or not event.get("operations") is Array or event.operations.is_empty() or event.operations.size()>max_massive_modules:return reject("invalid stress event")
	if event_ids.has(id):return {"ok":true,"duplicate":true,"sequence":sequence,"changes":[]}
	var point=event.get("point",Vector3.ZERO);var impulse=event.get("impulse",Vector3.ZERO)
	if not point is Vector3 or not impulse is Vector3 or not point.is_finite() or not impulse.is_finite():return reject("invalid hit vectors")
	var internal:bool=event.get("_stress",false)==true and str(id).begins_with("stress:")
	var next:=health_map.duplicate();var seen:={};var collapsed:=[]
	for op in event.operations:
		if not op is Dictionary or not pieces.has(op.get("id")) or seen.has(op.id) or not Support.positive(op.get("amount")):return reject("invalid operation")
		seen[op.id]=true
		var factor:float=1.0 if internal or repair else Model.MATERIALS[kinds[op.id]].impact
		next[op.id]=clampf(next[op.id]+float(op.amount)*factor*(1 if repair else -1),0,maximum[op.id])
		if internal and health_map[op.id]>0 and next[op.id]<=0:collapsed.append({"id":op.id,"reason":op.get("reason","stress")})
	if repair:
		# Reject newly restored pieces which still have no rooted path or
		# cannot carry their restored load. Other existing damage may persist.
		var rows:Dictionary=Model.evaluate(graph.order,graph.nodes,maximum,kinds,next,live_loads,0.0,0).rows
		for key in seen:
			if next[key]>0 and (not rows[key].rooted or rows[key].ratio>1.0):return reject("repaired member unstable")
	return {"ok":true,"changes":changes_for(next),"health":next,"point":point,"impulse":impulse,"direct":{} if internal else seen,"collapsed":collapsed,"id":id,"affected":seen,"internal":internal,"repair":repair}

func job_for(p:Node3D,r:Dictionary,use_gpu:bool)->RefCounted:
	var job:=super.job_for(p,r,use_gpu)
	if job==null:return null
	# An explicitly authored material also controls fragment mechanics,
	# while source mesh surface materials remain authoritative.
	if graph.nodes[p.record.pieceId].has("material"):
		var kind:String=kinds[p.record.pieceId]
		job.job.kind=kind
		var entries:=[]
		for entry in job.job.entries:
			var copy:Dictionary=entry.duplicate()
			copy.kind=kind;entries.append(copy)
		job.job.entries=entries
	return job
func new_recipe(p:Node3D,plan:Dictionary,e:Dictionary,proxy:bool,shards:int,budget:int)->Dictionary:
	var r:=super.new_recipe(p,plan,e,proxy,shards,budget)
	r.shards=mini(shards,Model.MATERIALS[kinds[p.record.pieceId]].shards)
	if plan.get("internal",false):
		r.point=array3(crack_points[p.record.pieceId])
		r.normal=[0.0,1.0,0.0]
	return r
func finalize(plan:Dictionary,result_metrics:Dictionary)->void:
	for id in plan.get("affected",{}):
		if not plan.get("internal",false) and not plan.get("repair",false):
			var p:Node3D=pieces[id]
			var info:Dictionary=snapshot_info.get(p.states.intact.sha256,{})
			var bounds:AABB=info.get("bounds",AABB(Vector3(-.5,-.5,-.5),Vector3.ONE))
			crack_points[id]=p.to_local(plan.point).clamp(bounds.position,bounds.end)
		if plan.get("repair",false) and plan.health[id]>=maximum[id]:
			var p:Node3D=pieces[id]
			crack_points[id]=snapshot_info.get(p.states.intact.sha256,{}).get("bounds",AABB()).get_center()
	if plan.get("internal",false):stress_events+=1
	super.finalize(plan,result_metrics)
func track_result(result:Dictionary)->void:
	if not result.ok:
		last_failure=result.get("reason","failed")
		retry_delay=1.0
func prepare_stress_job(_job:RefCounted)->void:
	pass
func stress_job_valid(_job:RefCounted)->bool:
	return true
func _process(dt:float)->void:
	super._process(dt)
	if field==null:return
	retry_delay=maxf(0,retry_delay-dt)
	visual_clock+=dt
	if crack_visuals and visual_clock>=.25:
		visual_clock=0
		display.update(self,view_position(),[16,10,6,2][policy.level])
	if task>=0 and WorkerThreadPool.is_task_completed(task):
		WorkerThreadPool.wait_for_task_completion(task);task=-1
		var result:Dictionary=stress_job.result
		if stress_job.revision==sequence and stress_job.loads==live_loads and active_event.is_empty() and pending.is_empty() and stress_job_valid(stress_job):
			stress_rows=result.rows
			stress_metrics={"worker_ms":stress_job.elapsed_ms,"pending_failures":result.waiting,"tick":stress_events}
			stress_updated.emit(stress_rows)
			if stress_enabled and not result.operations.is_empty():
				super.queue_event({"eventId":"stress:"+str(sequence+1),"_stress":true,"operations":result.operations,"point":Vector3.ZERO,"normal":Vector3.UP})
		stress_job=null
	stress_clock+=dt
	# Don't run extra geometry work while V12 is busy. No catch-up spiral.
	var interval:float=[.18,.24,.32,.45][policy.level]
	if not stress_enabled or retry_delay>0 or task>=0 or stress_clock<interval or not active_event.is_empty() or not pending.is_empty():return
	stress_clock=0
	stress_job=StressJob.new()
	stress_job.order=graph.order;stress_job.nodes=graph.nodes;stress_job.maximum=maximum;stress_job.kinds=kinds
	stress_job.health=health_map.duplicate();stress_job.loads=live_loads.duplicate(true);stress_job.revision=sequence
	stress_job.dt=interval;stress_job.cap=mini(stress_batch,[8,6,4,2][policy.level])
	prepare_stress_job(stress_job)
	task=WorkerThreadPool.add_task(stress_job.run)
func restore_health_valid(_incoming:Dictionary)->bool:
	# V13 permits a partially collapsed save; queued stress resumes on load.
	return restoring_stress
func save_supported()->Dictionary:
	var data:=super.save_supported()
	if data.has("ok") and not data.ok:return data
	data.kind="structure-runtime-stress";data.materials=kinds.duplicate();data.liveLoads=live_loads.duplicate(true)
	data.crackPoints={}
	for id in crack_points:data.crackPoints[id]=array3(crack_points[id])
	return data
func restore_supported(data:Dictionary)->Error:
	if data.get("kind")!="structure-runtime-stress" or data.get("materials")!=kinds or not data.get("liveLoads") is Dictionary or not data.get("crackPoints") is Dictionary or data.crackPoints.size()!=pieces.size():return ERR_INVALID_DATA
	var next_loads:Dictionary=data.liveLoads;var next_points:={}
	for id in next_loads:
		var value=next_loads[id]
		if not maximum.has(id) or not value is Dictionary or value.size()!=3:return ERR_INVALID_DATA
		for key in ["weight","shear","bending"]:
			if not valid_load(value.get(key)):return ERR_INVALID_DATA
	for id in pieces:
		if not valid_vector(data.crackPoints.get(id),3) or vec(data.crackPoints[id]).length()>10000:return ERR_INVALID_DATA
		next_points[id]=vec(data.crackPoints[id])
	var base:=data.duplicate();base.kind="structure-runtime-adaptive"
	restoring_stress=true
	var result:=super.restore_supported(base)
	restoring_stress=false
	if result==OK:live_loads=next_loads.duplicate();crack_points=next_points
	return result
func _exit_tree()->void:
	if task>=0:WorkerThreadPool.wait_for_task_completion(task)
	for id in display.assigned.keys():display.clear(id)
	super._exit_tree()
