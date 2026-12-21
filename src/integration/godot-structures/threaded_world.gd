extends "res://addons/mazat_structures/runtime_world.gd"
const Parallel=preload("res://addons/mazat_structures/parallel_fracture.gd")
const ParallelCut=preload("res://addons/mazat_structures/parallel_cut.gd")
const GpuLane=preload("res://addons/mazat_structures/fracture_gpu_lane.gd")
const Job=preload("res://addons/mazat_structures/fracture_job.gd")
# CPU geometry/packing = bounded pool. Only staged GPU uploads and physics
# scene mutation occur on the main thread. Queued events commit in FIFO order.
@export_range(1,8) var worker_limit:=4
@export_range(1,8) var uploads_per_frame:=1
@export var upload_budget_ms:=2.0
@export var max_atomic_bodies:=24
@export var enable_gpu:=true
@export var gpu_minimum_triangles:=2048
var snapshots:={}
@export var snapshot_triangle_budget:=250000
var active_event:={}
var waiting:=[]
var running:=[]
var completed:=[]
var upload_index:=0
var part_index:=0
var uploading:=[]
var staged_nodes:={}
var committing:=false
var render_gpu:=false
var gpu_lane:RefCounted
var metrics:={}
var event_start_usec:=0
var canceled:=false
func configure_supported(path:String,profile:String,allow_raw:=false)->Error:
	var result:=super.configure_supported(path,profile,allow_raw)
	if result!=OK:return result
	render_gpu=DisplayServer.get_name()!="headless" and RenderingServer.get_current_rendering_method()!="gl_compatibility"
	# Snapshot each unique state once at loading time. No GLB instantiation or
	# mesh-resource read is necessary in the fracture worker.
	var snapshot_count:=0
	for id in pieces:
		var p:Node3D=pieces[id]
		for state_name in ["intact","damaged"]:
			var spec:Dictionary=p.states[state_name]
			if snapshots.has(spec.sha256):continue
			var model:=super.load_model(spec)
			if model==null:return ERR_CANT_OPEN
			var entries:=meshes(model)
			model.free()
			var inputs:=[];var materials:=[]
			for e in entries:
				var mesh:Mesh=e.mesh
				var incoming:=0
				for s in mesh.get_surface_count():
					var a:=mesh.surface_get_arrays(s)
					var ix=a[Mesh.ARRAY_INDEX]
					incoming+=int((ix.size() if ix!=null and ix.size()>0 else a[Mesh.ARRAY_VERTEX].size())/3)
				if incoming>max_triangles_per_piece or snapshot_count+incoming>snapshot_triangle_budget:
					inputs=[];break
				snapshot_count+=incoming
				var d:=ParallelCut.data(mesh,e.transform)
				if d.is_empty():inputs=[];break
				var kind:String=spec.get("solverMaterial",material_kind(mesh))
				if not kind in ["stone","concrete","wood","steel","glass"]:return ERR_INVALID_DATA
				inputs.append({"faces":d.faces,"material_count":d.materials.size(),"center":(e.transform*mesh.get_aabb()).get_center(),"kind":kind})
				var mats:Array=d.materials.duplicate();mats.append(Parallel.core_material(kind));materials.append(mats)
			snapshots[spec.sha256]={"inputs":inputs,"materials":materials}
	if render_gpu:
		gpu_lane=GpuLane.new()
		if gpu_lane.start()!=OK:gpu_lane=null;render_gpu=false
	set_process(false)
	return OK

func flush_events()->void:
	scheduled=false
	set_process(true)

func config_key()->Array:
	return [shards_per_mesh,max_triangles_per_piece,max_triangles_per_event,max_runtime_triangles,max_fractures_per_event,max_atomic_bodies,worker_limit,gpu_minimum_triangles,enable_gpu]

func start_event(item:Dictionary)->void:
	var e:Dictionary=item.event
	var plan:=plan_event(e,item.repair)
	if not plan.ok or plan.get("duplicate",false):
		transaction_completed.emit(plan);return
	if e.get("normal")!=null and (not e.normal is Vector3 or not e.normal.is_finite()):
		transaction_completed.emit(reject("invalid normal"));return
	var selected:=[]
	for c in plan.changes:
		if c.state=="fractured":selected.append(c)
	if selected.is_empty():
		committing=true
		var result:=super.apply_event(e,item.repair)
		committing=false
		transaction_completed.emit(result);return
	if selected.size()>max_fractures_per_event:
		transaction_completed.emit(reject("runtime fracture event limit"));return
	active_event={"item":item,"sequence":sequence,"settings":config_key(),"transforms":{}}
	event_start_usec=Time.get_ticks_usec()
	metrics={"workers":0,"worker_ms_total":0.0,"gpu_dispatches":0,"gpu_classified":0,"upload_ms_max":0.0,"slice_ms_max":0.0,"commit_ms":0.0,"body_count":0,"new_triangles":0}
	for c in selected:
		var p:Node3D=pieces[c.id]
		var snapshot:Dictionary=snapshots.get(p.states[p.state].sha256,{})
		if snapshot.is_empty() or snapshot.inputs.is_empty():fail_event("source snapshot unavailable");return
		var direction:Vector3=p.global_transform.basis.inverse()*e.get("normal",e.get("impulse",Vector3.BACK))
		if direction.length_squared()<.001:direction=Vector3.BACK
		var hit:Vector3=p.to_local(e.get("point",p.global_position))
		var recipe:={"source":p.state,"point":array3(hit),"normal":array3(direction.normalized()),"seed":hash(str(e.eventId)+c.id)}
		active_event.transforms[c.id]=p.global_transform
		var use_gpu:bool=enable_gpu and render_gpu and gpu_lane!=null and snapshot.inputs.any(func(input):return input.faces.size()>=gpu_minimum_triangles)
		if use_gpu:
			for queued in waiting:
				if queued.job.job.gpu:use_gpu=false;break
		var job:RefCounted=Job.new()
		job.job={"entries":snapshot.inputs,"seed":recipe.seed,"hit":hit,"normal":direction.normalized(),"shards":shards_per_mesh,"budget":max_triangles_per_piece,"gpu_minimum":gpu_minimum_triangles,"gpu":use_gpu}
		waiting.append({"id":c.id,"recipe":recipe,"job":job,"materials":snapshot.materials})
	launch()

func launch()->void:
	while running.size()<worker_limit and not waiting.is_empty():
		var entry:Dictionary=waiting.pop_front()
		entry.gpu_task=entry.job.job.gpu and gpu_lane!=null and gpu_lane.submit(entry.job)
		if not entry.gpu_task:entry.task=WorkerThreadPool.add_task(entry.job.run)
		running.append(entry)
		metrics.workers+=1

func discard_nodes()->void:
	for id in staged_nodes.keys():
		var node:Node3D=staged_nodes[id]
		if is_instance_valid(node):
			if node.get_parent()!=null:node.get_parent().remove_child(node)
			node.queue_free()
	staged_nodes.clear()

func fail_event(reason:String)->void:
	discard_nodes()
	# Do not block the frame. Drain tasks that already own their input arrays.
	waiting.clear();completed.clear();uploading.clear()
	if not running.is_empty():
		canceled=true
		active_event["failure"]=reason
		return
	for id in staged.keys():clear_stage(id)
	active_event={};canceled=false
	transaction_completed.emit(reject(reason))

func poll_workers()->void:
	for i in range(running.size()-1,-1,-1):
		var entry:Dictionary=running[i]
		if entry.gpu_task:
			if gpu_lane.take()==null:continue
		else:
			if not WorkerThreadPool.is_task_completed(entry.task):continue
			WorkerThreadPool.wait_for_task_completion(entry.task)
		running.remove_at(i)
		if canceled:continue
		var r:Dictionary=entry.job.result
		if not r.get("ok",false):fail_event("runtime worker topology or triangle refusal");continue
		metrics.worker_ms_total+=r.worker_ms;metrics.gpu_dispatches+=r.gpu_dispatches;metrics.gpu_classified+=r.gpu_classified
		metrics.new_triangles+=r.triangles;metrics.body_count+=r.parts.size()
		if metrics.new_triangles>max_triangles_per_event or metrics.body_count>max_atomic_bodies or metrics.body_count+live_chunks>max_live_chunks:
			fail_event("runtime transaction triangle/body budget");continue
		entry.result=r;completed.append(entry)
	if canceled:
		if running.is_empty():fail_event(active_event.failure)
		return
	if not active_event.is_empty():launch()

func upload_slice()->void:
	var start:=Time.get_ticks_usec();var uploaded:=0
	while upload_index<completed.size() and uploaded<uploads_per_frame:
		var entry:Dictionary=completed[upload_index]
		var raw:Dictionary=entry.result.parts[part_index]
		var part:=Parallel.finish_part(raw,entry.materials[raw.entry])
		if part.is_empty():fail_event("runtime hull creation failed");return
		uploading.append(part)
		stage_body(entry.id,part)
		part_index+=1;uploaded+=1
		if part_index==entry.result.parts.size():
			var runtime_key:String="runtime/"+entry.id
			var chunks:=[]
			for p in uploading:chunks.append({"id":p.id,"center":array3(p.center),"size":array3(p.size),"volume":p.volume,"material":p.material,"hull":true})
			install_stage(entry.id,{"parts":uploading,"triangles":entry.result.triangles,"spec":{"sha256":runtime_key,"runtime":runtime_key,"chunks":chunks,"colliders":[]},"recipe":entry.recipe})
			uploading=[];part_index=0;upload_index+=1
		if (Time.get_ticks_usec()-start)/1000.0>=upload_budget_ms:break
	metrics.upload_ms_max=maxf(metrics.upload_ms_max,(Time.get_ticks_usec()-start)/1000.0)

func reset_job()->void:
	discard_nodes()
	active_event={};waiting.clear();completed.clear();uploading.clear();upload_index=0;part_index=0;canceled=false

func _process(_dt:float)->void:
	var stamp:=Time.get_ticks_usec()
	if active_event.is_empty():
		reset_job()
		if pending.is_empty():set_process(false);return
		start_event(pending.pop_front())
	else:
		poll_workers()
		if active_event.is_empty() or canceled:return
		upload_slice()
		if active_event.is_empty() or canceled:return
		if waiting.is_empty() and running.is_empty() and upload_index==completed.size():
			if sequence!=active_event.sequence or active_event.settings!=config_key():fail_event("stale fracture settings or state");return
			for id in active_event.transforms:
				if pieces[id].global_transform!=active_event.transforms[id]:fail_event("stale fracture transform");return
			var item:Dictionary=active_event.item
			var start:=Time.get_ticks_usec()
			committing=true
			var result:=super.apply_event(item.event,item.repair)
			committing=false
			metrics.commit_ms=(Time.get_ticks_usec()-start)/1000.0
			metrics.elapsed_ms=(Time.get_ticks_usec()-event_start_usec)/1000.0
			metrics.slice_ms_max=maxf(metrics.slice_ms_max,(Time.get_ticks_usec()-stamp)/1000.0)
			result["thread_metrics"]=metrics.duplicate()
			reset_job()
			transaction_completed.emit(result)
			return
	if not active_event.is_empty():metrics.slice_ms_max=maxf(metrics.slice_ms_max,(Time.get_ticks_usec()-stamp)/1000.0)

# Stage one invisible, frozen, collision-disabled physics body per upload slice.
# It enters gameplay only after every member of the atomic transaction is ready.
func stage_body(id:String,part:Dictionary)->void:
	var p:Node3D=pieces[id]
	if not staged_nodes.has(id):
		var stage:=Node3D.new();stage.name="staged_fracture";stage.visible=false
		p.add_child(stage);staged_nodes[id]=stage
	var body:=RigidBody3D.new()
	body.name=part.id;body.set_meta("mazat_piece_id",id)
	body.freeze=true;body.collision_layer=0;body.collision_mask=0
	var kind:String=part.material
	var density:float={"wood":620.0,"glass":2500.0,"stone":2350.0,"concrete":2200.0}.get(kind,1600.0)
	body.mass=clampf(part.volume*density,.05,5000.0)
	var surface:=PhysicsMaterial.new()
	surface.friction=.32 if kind=="glass" else .62 if kind=="wood" else .84
	surface.bounce=.12 if kind=="wood" else .035
	body.physics_material_override=surface
	body.angular_damp=.45;body.center_of_mass_mode=RigidBody3D.CENTER_OF_MASS_MODE_CUSTOM;body.center_of_mass=Vector3.ZERO
	body.continuous_cd=true
	var visual:=MeshInstance3D.new();visual.mesh=part.mesh;body.add_child(visual)
	var collider:=CollisionShape3D.new();collider.shape=part.hull;body.add_child(collider)
	body.position=part.center
	staged_nodes[id].add_child(body)

func commit_changes(next:Dictionary,changes:Array,point:Vector3,impulse:Vector3,direct:Dictionary={})->void:
	if not committing or staged_nodes.is_empty():
		super.commit_changes(next,changes,point,impulse,direct);return
	busy=true
	var direct_count:=0
	for c in changes:
		if c.state=="fractured" and direct.has(c.id):direct_count+=1
	var sorted:=changes.duplicate();sorted.sort_custom(func(a,b):return int(a.state=="fractured")<int(b.state=="fractured"))
	for c in sorted:
		var p:Node3D=pieces[c.id]
		p.health=next[c.id];p.state=c.state
		if c.state!="fractured" or not staged_nodes.has(c.id):
			p.rebuild(point,Vector3.ZERO)
			if c.from=="fractured":clear_stage(c.id)
			continue
		p.disable_old(p.active);p.remove_child(p.active);p.active.queue_free()
		var stage:Node3D=staged_nodes[c.id]
		p.active=stage;stage.name="fractured"
		var weights:=[];var total:=0.0
		for body in stage.get_children():
			var weight:=1.0/(.12+point.distance_squared_to(body.global_position))
			weights.append(weight);total+=weight
		var i:=0
		for body in stage.get_children():
			# Capacity is guaranteed by final preflight before any state mutation.
			reserve_chunk()
			body.tree_exited.connect(release_chunk,CONNECT_ONE_SHOT)
			body.collision_layer=debris_layer;body.collision_mask=debris_mask;body.freeze=false
			var force:=impulse.limit_length(1200.0)*(float(weights[i])/maxf(total,1e-12))/maxf(1.0,direct_count) if direct.has(c.id) else Vector3.ZERO
			var size:Vector3=vec(staged[c.id].spec.chunks[i].size)
			var lever:Vector3=(point-body.global_position).limit_length(.35*size.length())
			body.apply_impulse(force.limit_length(18.0*body.mass),lever)
			i+=1
		stage.visible=true
		recipes[c.id]=staged[c.id].recipe;staged.erase(c.id);staged_nodes.erase(c.id)
	for id in pieces:pieces[id].health=next[id]
	health_map=next.duplicate();busy=false

func preflight(changes:Array)->String:
	if committing:
		var count:=0;var triangles:=0
		for c in changes:
			if c.state=="fractured":
				if not staged.has(c.id):return "missing background fracture plan"
				count+=1;triangles+=staged[c.id].triangles
		if count>max_fractures_per_event or triangles>max_triangles_per_event:return "runtime transaction budget"
	return super.preflight(changes)

func apply_event(event:Dictionary,repair:=false)->Dictionary:
	if not active_event.is_empty() or not pending.is_empty():return reject("background transaction in progress")
	# Synchronous maintenance path preserved for compatibility and explicit tools.
	return super.apply_event(event,repair)

func prepare_piece(p:Node3D,recipe:Dictionary)->Dictionary:
	# Loading-screen/maintenance synchronous replay uses the same deterministic
	# CPU worker plan. No GPU-dependent layout is serialized.
	var snapshot:Dictionary=snapshots.get(p.states[recipe.source].sha256,{})
	if snapshot.is_empty() or snapshot.inputs.is_empty():return {}
	var job:RefCounted=Job.new()
	job.job={"entries":snapshot.inputs,"seed":int(recipe.seed),"hit":vec(recipe.point),"normal":vec(recipe.normal),"shards":shards_per_mesh,"budget":max_triangles_per_piece,"gpu_minimum":gpu_minimum_triangles,"gpu":false}
	job.run()
	if not job.result.get("ok",false):return {}
	var key:String="runtime/"+p.record.pieceId
	var parts:=[];var chunks:=[]
	for raw in job.result.parts:
		var part:=Parallel.finish_part(raw,snapshot.materials[raw.entry])
		if part.is_empty():return {}
		parts.append(part)
		chunks.append({"id":part.id,"center":array3(part.center),"size":array3(part.size),"volume":part.volume,"material":part.material,"hull":true})
	return {"parts":parts,"triangles":job.result.triangles,"spec":{"sha256":key,"runtime":key,"chunks":chunks,"colliders":[]},"recipe":recipe}

func save_supported()->Dictionary:
	var result:=super.save_supported()
	result["threaded_revision"]=1
	return result

func restore_supported(data:Dictionary)->Error:
	if not active_event.is_empty() or not pending.is_empty():return ERR_BUSY
	if data.get("threaded_revision")!=1:return ERR_INVALID_DATA
	return super.restore_supported(data)

func cancel_current()->bool:
	if active_event.is_empty():return false
	fail_event("fracture canceled")
	return true

func _exit_tree()->void:
	# Only teardown waits. Workers own no tree or shared mutable resources.
	for entry in running:
		if not entry.gpu_task:WorkerThreadPool.wait_for_task_completion(entry.task)
	if gpu_lane!=null:gpu_lane.close()
	running.clear();waiting.clear()
