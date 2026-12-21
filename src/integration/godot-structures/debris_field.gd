extends Node3D
const Pool=preload("res://addons/mazat_structures/debris_pool.gd")
const COLORS={"stone":Color("#77716b"),"concrete":Color("#92908d"),"wood":Color("#8f6942"),"glass":Color("#9cbbb9"),"steel":Color("#879099")}
var pool:=Pool.new()
var host:Node3D
var records:={}
var by_piece:={}
var bins:={}
var bin_cache:={}
var shared:={}
var physics_materials:={}
const DENSITY={"wood":620.0,"glass":2500.0,"stone":2350.0,"concrete":2200.0,"steel":7850.0}
var physics_count:=0
var peak_physics:=0
var visible_count:=0
var mid_count:=0
var far_count:=0
var high_count:=0
var resident_triangles:=0
var visual_triangles:=0
var switches:=0
var targets:=[]
var target_cursor:=0
var dirty:=true
var bins_dirty:=true
# One stable ID table per membership change. Packed sorting avoids thousands
# of Variant comparisons and temporary dictionaries on every camera sweep.
var rank_keys:Array=[]
var rank_order:=PackedInt64Array()
var rank_keys_dirty:=true
const INDEX_BITS:=20
const INDEX_MASK:=(1<<INDEX_BITS)-1
var rank_calls:=0
var rank_usec_max:=0
var bin_writes:=0
var floor_y:=0.0
var last_tick:=0.0
var clock:=0.0
var last_view:=Vector3(INF,INF,INF)
var last_limits:Dictionary={}
const BIN_CAP:=512
func setup(world:Node3D,prewarm:int)->void:
	host=world
	if host.has_method("make_debris_body"):pool.body_factory=Callable(host,"make_debris_body")
	pool.prewarm(prewarm,prewarm)
	for kind in COLORS:
		var box:=BoxMesh.new();box.size=Vector3.ONE
		var mat:=StandardMaterial3D.new();mat.albedo_color=COLORS[kind];mat.roughness=.9;box.material=mat
		shared[kind]=box
		var physics_material:=PhysicsMaterial.new();physics_material.friction=float({"glass":.32,"wood":.62,"steel":.48}.get(kind,.84));physics_material.bounce=float({"glass":.025,"wood":.12,"steel":.08}.get(kind,.035));physics_materials[kind]=physics_material
		var mesh:=MultiMesh.new();mesh.transform_format=MultiMesh.TRANSFORM_3D;mesh.mesh=box;mesh.instance_count=BIN_CAP;mesh.visible_instance_count=0
		var n:=MultiMeshInstance3D.new();n.multimesh=mesh;n.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(n);bins[kind]=mesh;bin_cache[kind]={}
func density(kind:String)->float:
	return float(DENSITY.get(kind,1600.0))
func kind_for(p:Dictionary)->String:
	return p.material if shared.has(p.material) else "stone"
func add_piece(id:String,parts:Array,point:Vector3,impulse:Vector3,stored:Dictionary={})->void:
	var p:Node3D=host.pieces[id];var keys:=[]
	for part in parts:
		var key:String=id+"/"+part.id
		var transform:=p.global_transform*Transform3D(Basis.IDENTITY,part.center)
		var mass:=clampf(part.volume*density(kind_for(part)),.05,5000.0)
		var velocity:=impulse/maxf(mass,1.0)/maxf(1,parts.size())
		var row:={"key":key,"piece":id,"part":part,"transform":transform,"velocity":velocity.limit_length(12.0),"angular":Vector3.ZERO,"tier":2,"target":2,"node":null,"birth":clock,"last_switch":-10.0,"virtual_time":0.0,"moving":true}
		if stored.has(part.id):
			var saved:Dictionary=stored[part.id]
			row.transform=p.global_transform*Transform3D(Basis(Quaternion(saved.rotation[0],saved.rotation[1],saved.rotation[2],saved.rotation[3])),host.vec(saved.position))
			row.velocity=host.vec(saved.linear);row.angular=host.vec(saved.angular)
			row.moving=not saved.sleeping
		records[key]=row;keys.append(key)
		resident_triangles+=part.triangles
	by_piece[id]=keys;rank_keys_dirty=true;dirty=true;bins_dirty=true

func release_node(r:Dictionary)->void:
	var n=r.node
	if n==null:return
	if n is RigidBody3D:
		r.transform=n.global_transform;r.velocity=n.linear_velocity;r.angular=n.angular_velocity
		r.moving=not n.sleeping
		r.virtual_time=0.0
		if host.has_method("on_debris_body_released"):host.on_debris_body_released(n)
		pool.release_body(n);physics_count-=1;host.live_chunks=physics_count
	else:pool.release_visual(n)
	r.node=null

func remove_piece(id:String)->void:
	for key in by_piece.get(id,[]):
		var r:Dictionary=records[key]
		release_node(r);resident_triangles-=r.part.triangles;records.erase(key)
	by_piece.erase(id);rank_keys_dirty=true;dirty=true;bins_dirty=true

func virtual_step(r:Dictionary,dt:float)->void:
	if r.tier==0 or not r.moving:return
	var p:Dictionary=r.part
	var tr:Transform3D=r.transform
	var extent:=float(p.size.y)*.5
	r.virtual_time+=dt
	# Cheap visual simulation for cold debris. No contacts except ground proxy.
	var vel:Vector3=r.velocity
	vel.y-=9.81*dt;tr.origin+=vel*dt
	if tr.origin.y<floor_y+extent:
		tr.origin.y=floor_y+extent;vel=Vector3.ZERO;r.moving=false
	if r.virtual_time>3.0:vel=Vector3.ZERO;r.moving=false
	r.velocity=vel;r.transform=tr
	if r.node!=null:
		r.node.global_transform=tr
		if p.get("proxy",false):r.node.scale=p.size

func safe_to_promote(shape:Shape3D,tr:Transform3D)->bool:
	if host.repair_actor_mask==0:return false
	var q:=PhysicsShapeQueryParameters3D.new();q.shape=shape;q.transform=tr
	q.collision_mask=host.repair_actor_mask
	return get_world_3d().direct_space_state.intersect_shape(q,1).is_empty()

func transition(r:Dictionary,tier:int,limits:Dictionary,shadow:bool)->bool:
	if r.tier==tier:return true
	if tier==0 and physics_count>=mini(limits.physics,host.max_live_chunks):return false
	if tier==0 and host.has_method("can_activate_debris") and not host.can_activate_debris():return false
	if tier==1 and mid_count>=limits.mid and r.tier!=1:tier=2
	if tier<r.tier and clock-r.last_switch<.35:return false
	var part:Dictionary=r.part;var kind:=kind_for(part)
	var shape:Shape3D
	if tier==0:
		if part.get("proxy",false):
			if not part.has("cached_proxy_shape"):
				var b:=BoxShape3D.new();b.size=part.size;part.cached_proxy_shape=b
			shape=part.cached_proxy_shape
		else:shape=part.hull
		if not safe_to_promote(shape,r.transform):return false
	if r.tier==1:mid_count=maxi(0,mid_count-1)
	release_node(r)
	if tier==0:
		var body:=pool.acquire_body()
		body.physics_material_override=physics_materials[kind]
		body.mass=clampf(part.volume*density(kind),.05,5000.0)
		body.angular_damp=.45;body.continuous_cd=true;body.freeze=true;body.sleeping=false
		body.center_of_mass_mode=RigidBody3D.CENTER_OF_MASS_MODE_CUSTOM;body.center_of_mass=Vector3.ZERO
		body.set_meta("mazat_piece_id",r.piece)
		var visual:MeshInstance3D=body.get_child(0)
		visual.mesh=shared[kind] if part.get("proxy",false) else part.mesh
		visual.scale=part.size if part.get("proxy",false) else Vector3.ONE
		visual.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_ON if shadow else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		body.get_child(1).shape=shape
		add_child(body);body.global_transform=r.transform
		body.collision_layer=host.debris_layer;body.collision_mask=host.debris_mask;body.freeze=false
		body.linear_velocity=r.velocity;body.angular_velocity=r.angular;body.sleeping=not r.moving
		r.node=body;physics_count+=1;host.live_chunks=physics_count;peak_physics=maxi(peak_physics,physics_count)
		if host.has_method("on_debris_body_activated"):host.on_debris_body_activated(body,r)
	elif tier==1:
		var visual:=pool.acquire_visual()
		visual.mesh=shared[kind] if part.get("proxy",false) else part.low_mesh
		visual.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(visual);visual.global_transform=r.transform
		if part.get("proxy",false):visual.scale=part.size
		r.node=visual;mid_count+=1
	r.tier=tier;r.last_switch=clock;switches+=1
	return true

func rebuild_targets(view:Vector3,limits:Dictionary)->void:
	var stamp:=Time.get_ticks_usec();rank_calls+=1
	if rank_keys_dirty:
		rank_keys=records.keys();rank_keys.sort();rank_keys_dirty=false
	var away:=[[],[],[]];var promote:=[]
	var far_squared:float=limits.far_radius*limits.far_radius
	var near_squared:float=limits.near_radius*limits.near_radius
	var mid_squared:float=limits.mid_radius*limits.mid_radius
	var near_cap:=mini(limits.high,mini(limits.physics,host.max_live_chunks))
	var count:=0
	rank_order.resize(rank_keys.size())
	for i in rank_keys.size():
		var key:String=rank_keys[i]
		var r:Dictionary=records[key]
		if r.tier==0 and r.node!=null:r.transform=r.node.global_transform
		var d:=view.distance_squared_to(r.transform.origin)
		if d>far_squared:
			r.target=3
			if r.tier!=3:away[r.tier].append({"key":key,"tier":3,"shadow":false})
			continue
		r.distance_sq=d
		# Low bits break ties by ID, high bits rank squared distance in mm².
		# The logical debris cap is well below the 20-bit index limit.
		var score:float=d*(.49 if r.tier==0 else .8836 if r.tier==1 else 1.0)
		rank_order[count]=(roundi(score*1000000.0)<<INDEX_BITS)|i
		count+=1
	rank_order.resize(count);rank_order.sort()
	var near:=0;var mid:=0;var far:=0
	for packed in rank_order:
		var key:String=rank_keys[packed&INDEX_MASK]
		var r:Dictionary=records[key]
		var d:float=r.distance_sq
		var tier:=3
		if near<near_cap and d<=near_squared*(1.2544 if r.tier==0 else 1.0):
			tier=0;near+=1
		elif mid<limits.mid and d<=mid_squared*(1.2544 if r.tier==1 else 1.0):
			tier=1;mid+=1
		elif far<limits.far:
			tier=2;far+=1
		r.target=tier
		var shadow:bool=tier==0 and near<=limits.shadows
		if tier!=r.tier:
			var item:={"key":key,"tier":tier,"shadow":shadow}
			if tier>r.tier:away[r.tier].append(item)
			else:promote.append(item)
		elif tier==0 and r.node!=null:
			r.node.get_child(0).cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_ON if shadow else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	targets.clear()
	for category in away:targets.append_array(category)
	targets.append_array(promote);target_cursor=0
	rank_usec_max=maxi(rank_usec_max,Time.get_ticks_usec()-stamp)

func refresh_bins(limits:Dictionary)->void:
	var counts:={"stone":0,"wood":0,"glass":0,"concrete":0,"steel":0}
	var total:=0
	var inverse:=global_transform.affine_inverse()
	high_count=0;mid_count=0;far_count=0;visual_triangles=0
	for key in records:
		var r:Dictionary=records[key]
		var p:Dictionary=r.part
		if r.tier==0:high_count+=1;visual_triangles+=p.triangles
		elif r.tier==1:mid_count+=1;visual_triangles+=p.lod_triangles
		elif r.tier==2 and total<limits.far:
			var kind:=kind_for(p);var slot:int=counts[kind]
			var tr:Transform3D=inverse*r.transform
			tr.basis=tr.basis.scaled_local(p.size)
			if not bin_cache[kind].has(slot) or not bin_cache[kind][slot].is_equal_approx(tr):
				bins[kind].set_instance_transform(slot,tr);bin_cache[kind][slot]=tr;bin_writes+=1
			counts[kind]+=1;total+=1;far_count+=1;visual_triangles+=12
	for k in bins:
		if bins[k].visible_instance_count!=counts[k]:bins[k].visible_instance_count=counts[k]
	visible_count=high_count+mid_count+far_count

func step(dt:float,view:Vector3,limits:Dictionary)->void:
	clock+=dt
	if records.is_empty() and not dirty:return
	var refresh:=false
	var needs_rank:=dirty or not view.is_equal_approx(last_view) or limits!=last_limits or target_cursor<targets.size()
	if not needs_rank and clock-last_tick>=.15:
		for r in records.values():
			if r.target!=r.tier or (r.tier==0 and r.node!=null and not r.node.sleeping) or (r.tier!=0 and r.moving):needs_rank=true;break
	if (dirty and (last_tick==0.0 or clock-last_tick>=.075)) or (needs_rank and clock-last_tick>=.15):
		last_view=view;last_limits=limits.duplicate()
		var elapsed:=minf(clock-last_tick,.25);last_tick=clock;dirty=false
		for r in records.values():virtual_step(r,minf(elapsed,maxf(0.0,clock-r.birth)))
		rebuild_targets(view,limits);refresh=true
	var changed:=0;var cheap:=0
	var expensive_limit:int=limits.changes
	while target_cursor<targets.size() and changed<expensive_limit and cheap<32:
		var target:Dictionary=targets[target_cursor];target_cursor+=1
		if not records.has(target.key):continue
		var r:Dictionary=records[target.key]
		var cheap_change:bool=r.tier>=2 and target.tier>=2
		transition(r,target.tier,limits,target.shadow)
		if cheap_change:cheap+=1
		else:changed+=1
	if changed>0 or cheap>0 or refresh or bins_dirty:refresh_bins(limits);bins_dirty=false

func save_piece(id:String)->Dictionary:
	var p:Node3D=host.pieces[id];var output:={}
	for key in by_piece.get(id,[]):
		var r:Dictionary=records[key]
		var tr:Transform3D=r.node.global_transform if r.tier==0 else r.transform
		var local:=p.global_transform.affine_inverse()*tr
		var q:=local.basis.orthonormalized().get_rotation_quaternion()
		var velocity:Vector3=r.node.linear_velocity if r.tier==0 else r.velocity
		var angular:Vector3=r.node.angular_velocity if r.tier==0 else r.angular
		output[r.part.id]={"position":host.array3(local.origin),"rotation":[q.x,q.y,q.z,q.w],"linear":host.array3(velocity),"angular":host.array3(angular),"sleeping":r.node.sleeping if r.tier==0 else not r.moving}
	return output
func stats()->Dictionary:
	return {"logical":records.size(),"physics":physics_count,"peak_physics":peak_physics,"high":high_count,"mid":mid_count,"far":far_count,"hidden":records.size()-visible_count,"visible_triangles":visual_triangles,"resident_triangles":resident_triangles,"pool_body_created":pool.body_created,"pool_body_reused":pool.body_reused,"pool_visual_created":pool.visual_created,"pool_visual_reused":pool.visual_reused,"switches":switches,"rank_calls":rank_calls,"rank_usec_max":rank_usec_max,"bin_writes":bin_writes}
func _exit_tree()->void:
	pool.close()
