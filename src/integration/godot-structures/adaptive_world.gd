extends "res://addons/mazat_structures/threaded_world.gd"
const AdaptiveJob=preload("res://addons/mazat_structures/adaptive_fracture_job.gd")
const LOD=preload("res://addons/mazat_structures/debris_lod.gd")
const Policy=preload("res://addons/mazat_structures/debris_policy.gd")
const Field=preload("res://addons/mazat_structures/debris_field.gd")
@export var max_massive_modules:=128
@export var max_logical_debris:=2048
@export var max_resident_triangles:=100000
@export var max_massive_triangles:=50000
@export var prewarm_pool:=64
@export var virtual_floor_y:=0.0
@export var auto_scale:=true
@export_enum("auto","desktop","integrated","conservative") var performance_profile:=0
@export var forced_quality:=-1
@export var focus:Node3D
var policy:=Policy.new()
var field:Node3D
var snapshot_info:={}
var adaptive_plans:={}
var commit_cursor:=0
var staging_parts:=[]
var last_stats:={}
var last_frame_usec:=0
func configure_supported(path:String,profile:String,allow_raw:=false)->Error:
	var err:=super.configure_supported(path,profile,allow_raw)
	if err!=OK:return err
	if max_massive_modules<1 or max_massive_modules>256 or max_logical_debris<2 or max_logical_debris>4096 or max_resident_triangles<24:return ERR_INVALID_PARAMETER
	for hash_key in snapshots:
		var snap:Dictionary=snapshots[hash_key]
		var box:=AABB();var count:=0;var first:=true;var kind:="stone"
		for entry in snap.inputs:
			var b:=Parallel.bounds(entry.faces)
			box=b if first else box.merge(b);first=false;count+=entry.faces.size();kind=entry.kind
		if not first:snapshot_info[hash_key]={"bounds":box,"triangles":count,"kind":kind}
	policy.minimum_level=clampi(performance_profile-1,0,2);policy.level=maxi(policy.level,policy.minimum_level)
	field=Field.new();field.name="AdaptiveDebris";add_child(field)
	field.floor_y=virtual_floor_y;field.setup(self,clampi(prewarm_pool,0,128))
	set_process(true)
	return OK
func view_position()->Vector3:
	if is_instance_valid(focus):return focus.global_position
	var camera:=get_viewport().get_camera_3d()
	return camera.global_position if camera!=null else global_position
func limits()->Dictionary:
	var result:Dictionary=policy.limits()
	result.physics=mini(result.physics,max_live_chunks)
	result.workers=mini(result.workers,worker_limit)
	if performance_profile>=2:
		result.physics=mini(result.physics,32 if performance_profile==2 else 24)
		result.workers=mini(result.workers,2 if performance_profile==2 else 1)
	return result
func flush_events()->void:
	scheduled=false;set_process(true)

func new_recipe(p:Node3D,plan:Dictionary,e:Dictionary,proxy:bool,shards:int,budget:int)->Dictionary:
	var n:Vector3=p.global_transform.basis.inverse()*e.get("normal",plan.impulse)
	if n.length_squared()<.001:n=Vector3.BACK
	return {"source":p.state,"point":array3(p.to_local(plan.point)),"normal":array3(n.normalized()),"seed":hash(str(plan.id)+p.record.pieceId),"proxy":proxy,"shards":shards,"budget":budget}

func job_for(p:Node3D,r:Dictionary,use_gpu:bool)->RefCounted:
	var sha:String=p.states[r.source].sha256
	var snap:Dictionary=snapshots.get(sha,{})
	var info:Dictionary=snapshot_info.get(sha,{})
	if info.is_empty():
		# Descriptor bounds may still provide a low-cost distant representation.
		var first:=true;var box:=AABB()
		for shape in p.states[r.source].colliders:
			var size:=vec(shape.size);var b:=AABB(vec(shape.center)-size*.5,size)
			box=b if first else box.merge(b);first=false
		if first:return null
		info={"bounds":box,"kind":"stone","triangles":0}
	if not r.proxy and (snap.is_empty() or snap.inputs.is_empty()):return null
	var job:=AdaptiveJob.new()
	job.job={"entries":snap.get("inputs",[]),"bounds":info.bounds,"kind":info.kind,"proxy":r.proxy,"seed":int(r.seed),"hit":vec(r.point),"normal":vec(r.normal),"shards":int(r.shards),"budget":int(r.budget),"gpu_minimum":gpu_minimum_triangles,"gpu":use_gpu and not r.proxy}
	return job

func start_event(item:Dictionary)->void:
	var e:Dictionary=item.event
	var plan:=plan_event(e,item.repair)
	if not plan.ok or plan.get("duplicate",false):transaction_completed.emit(plan);return
	if e.get("normal")!=null and (not e.normal is Vector3 or not e.normal.is_finite()):transaction_completed.emit(reject("invalid normal"));return
	var selected:=[]
	for c in plan.changes:
		if c.state=="fractured":selected.append(c)
		elif not clear_repair(pieces[c.id],c.state):
			transaction_completed.emit(reject("repair occupied or actor collision mask unconfigured"));return
	if selected.size()>max_massive_modules:
		transaction_completed.emit(reject("massive event module capacity"));return
	if field.records.size()+selected.size()*2>max_logical_debris:
		transaction_completed.emit(reject("logical debris capacity"));return
	if selected.is_empty() and not item.repair and plan.changes.size()>1:
		active_event={"item":item,"plan":plan,"sequence":sequence,"phase":"commit"}
		event_start_usec=Time.get_ticks_usec();busy=true
		metrics={"workers":0,"worker_ms_total":0.0,"gpu_dispatches":0,"gpu_classified":0,"upload_ms_max":0.0,"slice_ms_max":0.0,"commit_ms":0.0,"body_count":0,"new_triangles":0,"detailed_modules":0,"proxy_modules":0}
		return
	if selected.is_empty():
		# Repair is atomic and collision-checked. It can be run during a loading
		# screen for very large batches; destruction uses incremental activation.
		for c in plan.changes:activate_change(c,plan)
		finalize(plan,{});return
	var lim:=limits();var viewer:=view_position()
	selected.sort_custom(func(a,b):
		var pa:Node3D=pieces[a.id];var pb:Node3D=pieces[b.id]
		var da:=minf(viewer.distance_squared_to(pa.global_position),plan.point.distance_squared_to(pa.global_position))
		var db:=minf(viewer.distance_squared_to(pb.global_position),plan.point.distance_squared_to(pb.global_position))
		return da<db if da!=db else a.id<b.id)
	var available:=mini(max_massive_triangles,max_resident_triangles-field.resident_triangles)
	if available<selected.size()*24:transaction_completed.emit(reject("resident triangle capacity"));return
	var detail_count:=mini(lim.detail_modules,selected.size())
	var budget:=mini(max_triangles_per_piece, maxi(24,int((available-selected.size()*24)/maxi(detail_count,1))))
	active_event={"item":item,"plan":plan,"sequence":sequence,"transforms":{},"phase":"prepare"}
	event_start_usec=Time.get_ticks_usec()
	metrics={"workers":0,"worker_ms_total":0.0,"gpu_dispatches":0,"gpu_classified":0,"upload_ms_max":0.0,"slice_ms_max":0.0,"commit_ms":0.0,"body_count":0,"new_triangles":0,"detailed_modules":0,"proxy_modules":0}
	var gpu_assigned:=false
	for i in selected.size():
		var c:Dictionary=selected[i];var p:Node3D=pieces[c.id]
		var info:Dictionary=snapshot_info.get(p.states[p.state].sha256,{})
		var proxy:bool=i>=detail_count or info.is_empty() or info.get("triangles",0)>budget
		# A small direct hit must keep V10/V11 arbitrary geometry semantics.
		if selected.size()==1 and proxy:fail_event("single module exceeds geometry budget");return
		var r:=new_recipe(p,plan,e,proxy,int(lim.shards),budget)
		var use_gpu:bool=not gpu_assigned and enable_gpu and render_gpu and gpu_lane!=null and not proxy and info.get("triangles",0)>=gpu_minimum_triangles
		gpu_assigned=gpu_assigned or use_gpu
		var job:=job_for(p,r,use_gpu)
		if job==null:fail_event("source snapshot unavailable");return
		active_event.transforms[c.id]=p.global_transform
		waiting.append({"id":c.id,"recipe":r,"job":job,"materials":snapshots.get(p.states[p.state].sha256,{}).get("materials",[])})
		if proxy:metrics.proxy_modules+=1
		else:metrics.detailed_modules+=1
	launch()

func launch()->void:
	var lim:=limits()
	while running.size()<lim.workers and not waiting.is_empty():
		var entry:Dictionary=waiting.pop_front()
		entry.gpu_task=entry.job.job.gpu and gpu_lane!=null and gpu_lane.submit(entry.job)
		if not entry.gpu_task:entry.task=WorkerThreadPool.add_task(entry.job.run)
		running.append(entry);metrics.workers+=1

func fail_event(reason:String)->void:
	waiting.clear();completed.clear();adaptive_plans.clear();staging_parts.clear()
	if not running.is_empty():canceled=true;active_event["failure"]=reason;return
	active_event={};canceled=false;transaction_completed.emit(reject(reason))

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
		if not r.get("ok",false):
			if active_event.plan.changes.size()>1 and not entry.recipe.proxy:
				# A massive event may fall back to a bounded distant representation.
				entry.recipe.proxy=true
				entry.job=job_for(pieces[entry.id],entry.recipe,false)
				if entry.job==null:fail_event("proxy bounds unavailable");continue
				waiting.append(entry);metrics.proxy_modules+=1;metrics.detailed_modules-=1;continue
			fail_event("runtime geometry refused");continue
		metrics.worker_ms_total+=r.worker_ms;metrics.gpu_dispatches+=r.gpu_dispatches;metrics.gpu_classified+=r.gpu_classified
		metrics.new_triangles+=r.triangles;metrics.body_count+=r.parts.size()
		if metrics.new_triangles>max_massive_triangles or metrics.new_triangles+field.resident_triangles>max_resident_triangles or metrics.body_count+field.records.size()>max_logical_debris:
			fail_event("massive event resident capacity");continue
		entry.result=r;completed.append(entry)
	if canceled:
		if running.is_empty():fail_event(active_event.failure)
		return
	if not active_event.is_empty():launch()

func materialize(raw:Dictionary,mats:Array)->Dictionary:
	if raw.get("proxy",false):return raw
	var part:=Parallel.finish_part(raw,mats[raw.entry])
	if part.is_empty():return {}
	part.low_mesh=LOD.mesh(raw,mats[raw.entry]);part.lod_triangles=raw.lod_triangles
	return part

func upload_slice()->void:
	var start:=Time.get_ticks_usec();var count:=0;var lim:=limits()
	while upload_index<completed.size() and count<lim.uploads:
		var entry:Dictionary=completed[upload_index]
		var part:=materialize(entry.result.parts[part_index],entry.materials)
		if part.is_empty():fail_event("debris mesh creation failed");return
		staging_parts.append(part);part_index+=1;count+=1
		if part_index==entry.result.parts.size():
			adaptive_plans[entry.id]={"parts":staging_parts,"recipe":entry.recipe}
			staging_parts=[];part_index=0;upload_index+=1
		if (Time.get_ticks_usec()-start)/1000.0>=upload_budget_ms:break
	metrics.upload_ms_max=maxf(metrics.upload_ms_max,(Time.get_ticks_usec()-start)/1000.0)

func activate_change(c:Dictionary,plan:Dictionary)->void:
	var p:Node3D=pieces[c.id]
	p.health=plan.health[c.id];p.state=c.state
	if c.state=="fractured":
		p.disable_old(p.active);p.remove_child(p.active);p.active.queue_free()
		p.active=Node3D.new();p.active.name="fractured";p.add_child(p.active)
		var data:Dictionary=adaptive_plans[c.id]
		var push:Vector3=plan.impulse if plan.direct.has(c.id) else Vector3.ZERO
		field.add_piece(c.id,data.parts,plan.point,push)
		recipes[c.id]=data.recipe
		adaptive_plans.erase(c.id)
	else:
		if c.from=="fractured":field.remove_piece(c.id);recipes.erase(c.id)
		p.rebuild(plan.point,Vector3.ZERO)

func finalize(plan:Dictionary,result_metrics:Dictionary)->void:
	for id in pieces:pieces[id].health=plan.health[id]
	health_map=plan.health.duplicate()
	sequence+=1;event_ids[plan.id]=sequence;event_order.append(plan.id)
	if event_order.size()>4096:event_ids.erase(event_order.pop_front())
	for c in plan.changes:piece_state_changed.emit(c.id,c.state)
	active_event={};waiting.clear();completed.clear();staging_parts.clear();adaptive_plans.clear()
	upload_index=0;part_index=0;commit_cursor=0;busy=false;canceled=false
	transaction_completed.emit({"ok":true,"duplicate":false,"sequence":sequence,"changes":plan.changes,"collapsed":plan.collapsed,"thread_metrics":result_metrics})

func _process(dt:float)->void:
	if field==null:return
	var start:=Time.get_ticks_usec()
	var now:=start
	if forced_quality>=0:policy.level=clampi(forced_quality,0,3)
	elif auto_scale and last_frame_usec>0:policy.observe((now-last_frame_usec)/1000.0, waiting.size()+pending.size(),field.physics_count)
	last_frame_usec=now
	if active_event.is_empty():
		upload_index=0;part_index=0;commit_cursor=0;staging_parts=[]
		if not pending.is_empty():start_event(pending.pop_front())
	elif active_event.phase=="prepare":
		poll_workers()
		if not active_event.is_empty() and not canceled:
			upload_slice()
			if not active_event.is_empty() and not canceled and waiting.is_empty() and running.is_empty() and upload_index==completed.size():
				if sequence!=active_event.sequence:fail_event("stale structure")
				else:
					var stale:=false
					for id in active_event.transforms:
						if pieces[id].global_transform!=active_event.transforms[id]:stale=true
					if stale:fail_event("stale transform")
					else:active_event.phase="commit";busy=true
	elif active_event.phase=="commit":
		var plan:Dictionary=active_event.plan
		var stamp:=Time.get_ticks_usec();var count:=0;var lim:=limits()
		while commit_cursor<plan.changes.size() and count<lim.changes:
			activate_change(plan.changes[commit_cursor],plan);commit_cursor+=1;count+=1
			if (Time.get_ticks_usec()-stamp)/1000.0>=upload_budget_ms:break
		metrics.commit_ms=maxf(metrics.commit_ms,(Time.get_ticks_usec()-stamp)/1000.0)
		if commit_cursor==plan.changes.size():
			metrics.elapsed_ms=(Time.get_ticks_usec()-event_start_usec)/1000.0
			metrics.slice_ms_max=maxf(metrics.slice_ms_max,(Time.get_ticks_usec()-start)/1000.0)
			finalize(plan,metrics.duplicate())
	field.step(dt,view_position(),limits())
	last_stats=field.stats();last_stats.quality=policy.level;last_stats.frame_ewma_ms=policy.ewma
	last_stats.backlog=waiting.size()+pending.size()
	if not active_event.is_empty():metrics.slice_ms_max=maxf(metrics.slice_ms_max,(Time.get_ticks_usec()-start)/1000.0)

func cancel_current()->bool:
	if active_event.is_empty() or active_event.phase=="commit":return false
	fail_event("fracture canceled");return true
func apply_event(_event:Dictionary,_repair:=false)->Dictionary:
	return reject("use V12 queue_event")

func save_supported()->Dictionary:
	if not active_event.is_empty() or not pending.is_empty():return {"ok":false,"reason":"wait for adaptive transaction"}
	var debris:={}
	for id in recipes:debris[id]=field.save_piece(id)
	var ledger:=[]
	for id in event_order:ledger.append([id,event_ids[id]])
	return {"kind":"structure-runtime-adaptive","version":1,"kitRevision":manifest.kitRevision,"manifestSha256":manifest.current.sha256,"supportProfile":graph.profile.duplicate(true),"sequence":sequence,"events":ledger,"health":health_map.duplicate(),"recipes":recipes.duplicate(true),"debris":debris}

func valid_recipe(r:Variant)->bool:
	if not r is Dictionary or not r.get("source") in ["intact","damaged"] or not valid_vector(r.get("point"),3) or not valid_vector(r.get("normal"),3) or not r.get("proxy") is bool:return false
	for key in ["seed","shards","budget"]:
		var v=r.get(key)
		if not (v is int or v is float) or not is_finite(float(v)) or v!=floor(v):return false
	return absf(r.seed)<=4294967295 and r.shards>=2 and r.shards<=16 and r.budget>=24 and r.budget<=20000 and vec(r.point).length()<=10000 and absf(vec(r.normal).length()-1)<.01

func restore_health_valid(incoming:Dictionary)->bool:
	var stable:Dictionary=graph.solve(incoming)
	return not stable.is_empty() and stable.broken.is_empty()

func restore_supported(data:Dictionary)->Error:
	# Loading-screen restore into a fresh configured V12 world. No physics
	# bodies are restored until current-camera LOD/actor admission permits them.
	if field==null or not active_event.is_empty() or not pending.is_empty() or sequence!=0 or not recipes.is_empty():return ERR_BUSY
	if data.get("kind")!="structure-runtime-adaptive" or data.get("version")!=1 or data.get("kitRevision")!=manifest.kitRevision or data.get("manifestSha256")!=manifest.current.sha256 or data.get("supportProfile")!=graph.profile:return ERR_INVALID_DATA
	if not data.get("health") is Dictionary or data.health.size()!=pieces.size() or not data.get("recipes") is Dictionary or not data.get("debris") is Dictionary or data.recipes.size()!=data.debris.size() or not data.get("events") is Array or data.events.size()>4096:return ERR_INVALID_DATA
	var seq=data.get("sequence")
	if not (seq is int or seq is float) or not is_finite(float(seq)) or seq!=floor(seq) or seq<0 or seq>9007199254740991:return ERR_INVALID_DATA
	var incoming:={};var expected:=0
	for id in pieces:
		var h=data.health.get(id)
		if not (h is int or h is float) or not is_finite(float(h)) or h<0 or h>graph.records[id].maxHealth:return ERR_INVALID_DATA
		incoming[id]=float(h)
		if graph.state_for(id,incoming)=="fractured":
			expected+=1
			if not data.recipes.has(id) or not data.debris.has(id) or not valid_recipe(data.recipes[id]):return ERR_INVALID_DATA
	if expected!=data.recipes.size():return ERR_INVALID_DATA
	if not restore_health_valid(incoming):return ERR_INVALID_DATA
	var ledger:={};var order:=[];var last:=0
	for row in data.events:
		if not row is Array or row.size()!=2 or not event_id_valid(row[0]) or ledger.has(row[0]) or not (row[1] is int or row[1] is float) or row[1]!=floor(row[1]) or row[1]<=last or row[1]>seq:return ERR_INVALID_DATA
		last=int(row[1]);ledger[row[0]]=last;order.append(row[0])
	var reconstructed:={};var triangles:=0;var logical:=0
	for id in data.recipes:
		var r:Dictionary=data.recipes[id];var p:Node3D=pieces[id]
		var job:=job_for(p,r,false)
		if job==null:return ERR_INVALID_DATA
		job.run()
		if not job.result.get("ok",false):return ERR_INVALID_DATA
		triangles+=job.result.triangles;logical+=job.result.parts.size()
		if triangles>max_resident_triangles or logical>max_logical_debris:return ERR_OUT_OF_MEMORY
		var saved=data.debris[id]
		if not saved is Dictionary or saved.size()!=job.result.parts.size():return ERR_INVALID_DATA
		var mats:Array=snapshots.get(p.states[r.source].sha256,{}).get("materials",[])
		var parts:=[]
		for raw in job.result.parts:
			if not valid_fragment(saved.get(raw.id)):return ERR_INVALID_DATA
			var part:=materialize(raw,mats)
			if part.is_empty():return ERR_INVALID_DATA
			parts.append(part)
		reconstructed[id]={"parts":parts,"recipe":r}
	# Fully validate reconstruction and repair occupancy before scene mutation.
	var changes:=changes_for(incoming)
	for c in changes:
		if c.state!="fractured" and not clear_repair(pieces[c.id],c.state):return ERR_BUSY
	for c in changes:
		var p:Node3D=pieces[c.id];p.health=incoming[c.id];p.state=c.state
		if c.state=="fractured":
			p.disable_old(p.active);p.remove_child(p.active);p.active.queue_free()
			p.active=Node3D.new();p.active.name="fractured";p.add_child(p.active)
			field.add_piece(c.id,reconstructed[c.id].parts,Vector3.ZERO,Vector3.ZERO,data.debris[c.id])
			recipes[c.id]=reconstructed[c.id].recipe
		else:p.rebuild(Vector3.ZERO,Vector3.ZERO)
	for id in pieces:pieces[id].health=incoming[id]
	health_map=incoming;sequence=int(seq);event_ids=ledger;event_order=order
	return OK
