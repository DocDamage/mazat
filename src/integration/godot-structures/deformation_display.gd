extends RefCounted
const Job=preload("res://addons/mazat_structures/deformation_job.gd")
const Model=preload("res://addons/mazat_structures/deformation_model.gd")
var active:={}
var task:=-1
var job:RefCounted
var request:={}
var clock:=0.0
var worker_ms:=0.0
var upload_ms:=0.0
var generated:=0
var occupied_skips:=0
var failures:={}
const PER_MESH:=2800
const RESIDENT:=16000
func same(a:Dictionary,b:Dictionary)->bool:
	for k in ["elastic","plastic","buckle","crush","tear"]:
		if absf(a[k]-b[k])>.018:return false
	return a.direction==b.direction
func valid_active(world:Node3D,id:String)->bool:
	return active.has(id) and is_instance_valid(active[id].root) and world.pieces[id].active==active[id].root
func stats()->Dictionary:
	var n:=0;var c:=0
	for row in active.values():n+=int(row.triangles);c+=int(row.get("collision_triangles",0))
	return {"modules":active.size(),"triangles":n,"collision_triangles":c,"worker_ms":worker_ms,"upload_ms":upload_ms,"updates":generated,"occupied_skips":occupied_skips}
func clear(world:Node3D,id:String,force:=false)->bool:
	if not active.has(id):return true
	var row:Dictionary=active[id]
	if valid_active(world,id):
		if not force and not clear_area(world,world.pieces[id],row.bounds):return false
		for item in row.originals:
			if is_instance_valid(item.node):item.node.visible=item.visible
		for item in row.colliders:
			if is_instance_valid(item.node):item.node.disabled=item.disabled
		if is_instance_valid(row.visual):row.visual.free()
		if is_instance_valid(row.shape):row.shape.free()
	active.erase(id)
	return true
func clear_area(world:Node3D,p:Node3D,bounds:AABB)->bool:
	if world.repair_actor_mask==0:return false
	var q:=PhysicsShapeQueryParameters3D.new();var box:=BoxShape3D.new()
	box.size=bounds.size.max(Vector3(.001,.001,.001))+Vector3.ONE*.02
	q.shape=box;q.transform=p.global_transform*Transform3D(Basis.IDENTITY,bounds.get_center())
	q.collision_mask=world.repair_actor_mask;q.collide_with_areas=false
	return world.get_world_3d().direct_space_state.intersect_shape(q,1).is_empty()
func install(world:Node3D,id:String,result:Dictionary,state:Dictionary,sha:String)->bool:
	var p:Node3D=world.pieces[id];var bounds:AABB=result.bounds.merge(world.deform_bounds(p))
	if not clear_area(world,p,bounds):
		occupied_skips+=1;return false
	if not world.snapshots.has(sha):return false
	var materials:Array=world.snapshots[sha].materials
	var mesh:=ArrayMesh.new()
	for i in result.surfaces.size():
		for s in result.surfaces[i]:
			if mesh.get_surface_count()>=32:return false
			mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,s.arrays)
			mesh.surface_set_material(mesh.get_surface_count()-1,materials[i][s.material])
	if mesh.get_surface_count()==0:return false
	var body:StaticBody3D=null
	for n in p.active.get_children():
		if n is StaticBody3D:body=n;break
	if body==null:return false
	var shape:=ConcavePolygonShape3D.new();shape.set_faces(result.collision);shape.backface_collision=true
	if not valid_active(world,id):
		active.erase(id)
		var originals:=[]
		for n in p.active.find_children("*","MeshInstance3D",true,false):
			originals.append({"node":n,"visible":n.visible});n.visible=false
		var colliders:=[]
		for n in body.get_children():
			if n is CollisionShape3D:
				colliders.append({"node":n,"disabled":n.disabled});n.disabled=true
		var visual:=MeshInstance3D.new();visual.name="deformed_surfaces";p.active.add_child(visual)
		var collision:=CollisionShape3D.new();collision.name="deformed_collision";body.add_child(collision)
		active[id]={"root":p.active,"originals":originals,"colliders":colliders,"visual":visual,"shape":collision,"triangles":0,"bounds":bounds}
	var row:Dictionary=active[id]
	row.visual.mesh=mesh;row.shape.shape=shape;row.state=state.duplicate(true);row.bounds=bounds;row.triangles=result.triangles;row.collision_triangles=int(result.collision.size()/3)
	world.display.clear(id);generated+=1
	return true
func update(world:Node3D,dt:float)->void:
	# Never run geometry jobs during queued fracture commits. A stale worker
	# result has no scene references and can simply be discarded.
	for id in active.keys():
		if not valid_active(world,id):active.erase(id)
	if task>=0:
		if not WorkerThreadPool.is_task_completed(task):return
		WorkerThreadPool.wait_for_task_completion(task);task=-1
		var id:String=request.id;var p:Node3D=world.pieces[id]
		if not job.result.is_empty() and p.state!="fractured" and p.active.get_instance_id()==request.root and world.active_event.is_empty() and world.pending.is_empty() and world.sequence==request.sequence:
			var start:=Time.get_ticks_usec()
			if not install(world,id,job.result,request.state,request.sha):failures[id]=world.sequence
			else:failures.erase(id)
			upload_ms=(Time.get_ticks_usec()-start)/1000.0
		worker_ms=job.elapsed_ms;job=null
		return
	if not world.active_event.is_empty() or not world.pending.is_empty():return
	clock+=dt
	if clock<[.12,.20,.32,.55][world.policy.level]:return
	clock=0
	var candidates:=[];var view:Vector3=world.view_position()
	var distance:float=[32.0,25.0,18.0,12.0][world.policy.level]
	var cap:int=[8,6,4,2][world.policy.level]
	for id in world.pieces:
		var p:Node3D=world.pieces[id]
		if p.state=="fractured" or Model.magnitude(world.deformations[id])<.012:continue
		var d:=view.distance_squared_to(p.global_position)
		if d<distance*distance*(1.22 if active.has(id) else 1.0):candidates.append({"id":id,"d":d})
	candidates.sort_custom(func(a,b):return a.d<b.d if a.d!=b.d else a.id<b.id)
	var keep:={}
	for i in mini(cap,candidates.size()):keep[candidates[i].id]=true
	for id in active.keys():
		if not keep.has(id):
			clear(world,id);return
	var measured:=stats()
	var resident:int=measured.triangles+measured.collision_triangles
	for i in mini(cap,candidates.size()):
		var id:String=candidates[i].id
		var state:Dictionary=world.deformations[id]
		if active.has(id) and same(active[id].state,state):continue
		# A blocked actor is retried after the next scheduling interval.
		var p:Node3D=world.pieces[id];var sha:String=p.states[p.state].sha256
		var snap:Dictionary=world.snapshots.get(sha,{})
		var old:Dictionary=active.get(id,{})
		var allowed:=mini(PER_MESH,int((RESIDENT-resident+int(old.get("triangles",0))+int(old.get("collision_triangles",0)))/2))
		if snap.get("inputs",[]).is_empty() or allowed<24:continue
		if world.snapshot_info.get(sha,{}).get("triangles",0)>allowed:continue
		if not clear_area(world,p,world.deform_bounds(p)):occupied_skips+=1;continue
		job=Job.new();job.entries=snap.inputs;job.bounds=world.deform_bounds(p);job.state=state.duplicate(true);job.budget=allowed
		request={"id":id,"state":state.duplicate(true),"sha":sha,"root":p.active.get_instance_id(),"sequence":world.sequence}
		task=WorkerThreadPool.add_task(job.run)
		break
func close(world:Node3D)->void:
	if task>=0:WorkerThreadPool.wait_for_task_completion(task);task=-1
	for id in active.keys():clear(world,id,true)
