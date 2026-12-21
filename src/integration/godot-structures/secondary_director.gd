extends Node
const Impact=preload("res://addons/mazat_structures/secondary_impact_model.gd")
@export_range(1,8) var max_depth:=4
@export_range(16,256) var monitor_cap:=128
@export_range(4,256) var queue_cap:=128
@export_range(1,128) var per_root_cap:=48
@export_range(8,128) var max_global_physics:=96
var thermal_frame:=-1
var thermal_allowed:={}
var physical_bodies:={}
var last_level:=0
var peak_physical:=0
var worlds:={}
var bodies:Array=[]
var cursor:=0
var buckets:={}
var recent:={}
var roots:={}
var clock:=0.0
var dispatch_clock:=0.0
var serial:=0
var nonce:=""
var in_flight:={}
var counts:={"samples":0,"accepted":0,"merged":0,"dropped":0,"committed":0,"rejected":0,"depth_blocked":0,"peak_queue":0,"peak_monitored":0}
func _ready()->void:
	nonce=("%s:%s"%[Time.get_ticks_usec(),get_instance_id()]).sha256_text().substr(0,14)
func register_world(world:Node3D,key:String)->bool:
	if worlds.size()>=64 or (worlds.has(key) and is_instance_valid(worlds[key])):return false
	worlds[key]=world
	world.transaction_completed.connect(func(result):complete(key,result))
	return true
func unregister_world(world:Node3D,key:String)->void:
	if worlds.get(key)==world:worlds.erase(key)
	in_flight.erase(key)
	for body_id in physical_bodies.keys():
		if physical_bodies[body_id]==key:physical_bodies.erase(body_id)
	for k in buckets.keys():
		if buckets[k].world==key:buckets.erase(k)
# A region caps thermal sweeps per render frame. The frame-indexed batches
# rotate fairly among currently hot worlds instead of favoring tree order.
func admit_thermal_tick(key:String)->bool:
	var frame:=Engine.get_process_frames()
	if thermal_frame!=frame:
		thermal_frame=frame;thermal_allowed.clear()
		var keys:=[]
		for k in worlds:
			var w=worlds[k]
			if is_instance_valid(w) and w.has_method("has_thermal_work") and w.has_thermal_work():keys.append(k)
		keys.sort()
		var quota:int=[4,3,2,1][quality()]
		var groups:=maxi(1,ceili(float(keys.size())/quota))
		var start:=int(frame%groups)*quota
		for i in range(start,mini(keys.size(),start+quota)):thermal_allowed[keys[i]]=true
	if not thermal_allowed.has(key):return false
	thermal_allowed.erase(key);return true
func physics_limit()->int:
	return mini(max_global_physics,[96,64,40,24][last_level])
func can_activate()->bool:
	return physical_bodies.size()<physics_limit()
func shared_quota(world:Node3D,requested:int)->int:
	if worlds.get(world.structure_key)!=world:return requested
	var n:=0
	for peer in worlds.values():
		if is_instance_valid(peer) and peer.field!=null and not peer.field.records.is_empty():n+=1
	return mini(requested,maxi(1,int(physics_limit()/maxi(1,n))))
func body_activated(world:Node3D,body:RigidBody3D)->void:
	physical_bodies[body.get_instance_id()]=world.structure_key
	peak_physical=maxi(peak_physical,physical_bodies.size())
func body_released(body:RigidBody3D)->void:
	physical_bodies.erase(body.get_instance_id())
func monitor(body:RigidBody3D,info:Dictionary)->bool:
	if bodies.size()>=monitor_cap or int(info.depth)>=max_depth:
		if int(info.depth)>=max_depth:counts.depth_blocked+=1
		return false
	if body in bodies:return false
	body.arm(info);bodies.append(body)
	counts.peak_monitored=maxi(counts.peak_monitored,bodies.size())
	return true
func unmonitor(body:RigidBody3D)->void:
	if body in bodies:
		# Capture final buffered contacts before a safe LOD recycle.
		for sample in body.drain():ingest(sample)
		bodies.erase(body)
	body.disarm()
func complete(key:String,result:Dictionary)->void:
	if not in_flight.has(key):return
	# Only one event is admitted into an idle world; event completion cannot
	# belong to a later user transaction before this one.
	if result.ok:counts.committed+=1
	else:counts.rejected+=1
	in_flight.erase(key)
func target_for(instance:int)->Dictionary:
	if not is_instance_id_valid(instance):return {}
	var body=instance_from_id(instance)
	if not body is StaticBody3D or not body.has_meta("mazat_piece_id") or not body.is_inside_tree():return {}
	var active:Node=body.get_parent()
	var piece:Node=active.get_parent() if active!=null else null
	if piece==null or not piece.has_method("rebuild") or not is_instance_valid(piece.world):return {}
	var world:Node3D=piece.world
	if not world.has_method("queue_secondary_hit") or worlds.get(world.structure_key)!=world:return {}
	var id:String=body.get_meta("mazat_piece_id")
	if world.pieces.get(id)!=piece or piece.active!=active or piece.state=="fractured":return {}
	return {"world":world,"id":id}
func ingest(sample:Dictionary)->void:
	counts.samples+=1
	if is_instance_id_valid(int(sample.collider)) and is_instance_valid(worlds.get(sample.source.world)):
		var actor=instance_from_id(int(sample.collider))
		if actor is CharacterBody3D and actor.is_in_group("mazat_preview_actor") and actor.has_method("receive_debris_sample"):
			actor.receive_debris_sample(sample);return
	var target:=target_for(int(sample.collider))
	if target.is_empty():return
	var world:Node3D=target.world;var id:String=target.id;var source:Dictionary=sample.source
	if source.world==world.structure_key and source.piece==id:return
	if source.depth>=max_depth:counts.depth_blocked+=1;return
	var source_world=worlds.get(source.world)
	if not is_instance_valid(source_world):return
	var root:String=source.root
	# Per logical fragment/target pair cooldown survives pooled-body reuse.
	var pair:String=source.world+"/"+source.token+"|"+world.structure_key+"/"+id
	if recent.has(pair) and clock-recent[pair]<.65:return
	var damage:=Impact.amount(sample.mass,sample.speed,sample.impulse,source.material,world.maximum[id])
	if damage<=0:return
	if recent.size()>=2048 and not recent.has(pair):counts.dropped+=1;return
	recent[pair]=clock
	var key:String=world.structure_key+"/"+id
	var row:={"world":world.structure_key,"id":id,"target_epoch":world.piece_epochs[id],"point":sample.point,"normal":sample.normal,"velocity":sample.velocity,"damage":damage,"strongest":damage,"impulse":minf(sample.impulse,sample.mass*sample.speed*1.5),"root":root,"depth":int(source.depth)+1,"stamp":clock}
	if buckets.has(key):
		var old:Dictionary=buckets[key]
		if old.target_epoch==row.target_epoch:
			var total:=minf(old.damage+damage,float(world.maximum[id])*2.0)
			if damage>old.strongest:
				row.damage=total;buckets[key]=row
			else:old.damage=total;old.stamp=clock
			counts.merged+=1;return
		buckets.erase(key)
	if buckets.size()>=queue_cap:counts.dropped+=1;return
	buckets[key]=row;counts.accepted+=1;counts.peak_queue=maxi(counts.peak_queue,buckets.size())
func quality()->int:
	var level:=0
	for world in worlds.values():
		if is_instance_valid(world):level=maxi(level,world.policy.level)
	return clampi(level,0,3)
func pump(level:int)->void:
	var quota:int=[8,5,3,1][level]
	for key in buckets.keys():
		if clock-buckets[key].stamp>4.0:buckets.erase(key);counts.dropped+=1
	var keys:=buckets.keys()
	keys.sort_custom(func(a,b):return buckets[a].damage>buckets[b].damage if buckets[a].damage!=buckets[b].damage else a<b)
	for key in keys:
		if quota<=0:break
		var row:Dictionary=buckets[key]
		var world=worlds.get(row.world)
		if not is_instance_valid(world) or clock-row.stamp>4.0 or world.piece_epochs.get(row.id,-1)!=row.target_epoch or world.health_map.get(row.id,0)<=0:
			buckets.erase(key);counts.dropped+=1;continue
		if in_flight.has(row.world) or not world.active_event.is_empty() or not world.pending.is_empty():continue
		var info:Dictionary=roots.get(row.root,{"count":0,"stamp":clock})
		if info.count>=per_root_cap or (roots.size()>=256 and not roots.has(row.root)):
			buckets.erase(key);counts.dropped+=1;continue
		serial+=1
		var id:="secondary:"+nonce+":"+str(serial)
		var push:Vector3=row.velocity.normalized()*minf(1200.0,maxf(row.impulse,row.damage*3.0))
		if world.queue_secondary_hit(row.id,id,row.point,row.normal,push,row.damage,row.root,row.depth):
			in_flight[row.world]=id;info.count+=1;info.stamp=clock;roots[row.root]=info;quota-=1
		else:counts.rejected+=1
		buckets.erase(key)
func _process(dt:float)->void:
	clock+=dt;dispatch_clock+=dt
	var level:=quality();last_level=level
	# Poll bounded active bodies in round-robin order. Integrator buffers
	# remain capped at four numeric contacts per body.
	var polls:=mini(bodies.size(),[64,40,24,12][level])
	for i in polls:
		if bodies.is_empty():break
		cursor=posmod(cursor,bodies.size())
		var body=bodies[cursor]
		if not is_instance_valid(body):
			bodies.remove_at(cursor);continue
		for sample in body.drain():ingest(sample)
		cursor+=1
	if dispatch_clock>=[.10,.14,.20,.32][level]:
		dispatch_clock=0.0
		pump(level)
		for key in recent.keys():
			if clock-recent[key]>2.0:recent.erase(key)
		for root in roots.keys():
			if clock-roots[root].stamp>30.0:roots.erase(root)
func pending_for(key:String)->bool:
	if in_flight.has(key):return true
	for row in buckets.values():
		if row.world==key:return true
	return false
func stats()->Dictionary:
	var out:=counts.duplicate()
	out.queued=buckets.size();out.monitored=bodies.size();out.in_flight=in_flight.size();out.quality=quality();out.physical=physical_bodies.size();out.peak_physical=peak_physical;out.physics_limit=physics_limit()
	return out

# Each shared director grants one atomic pose budget per render frame.
# A grant rotates among moving worlds. Unused grants are not carried over.
var motion_frame:=-1
var motion_owner:=""
var motion_index:=0
func motion_budget(key:String)->int:
	var frame:=Engine.get_process_frames()
	if motion_frame!=frame:
		motion_frame=frame
		motion_owner=""
		var active:Array=[]
		for k in worlds:
			var w=worlds[k]
			if is_instance_valid(w) and w.has_method("has_motion_work") and w.has_motion_work():
				active.append(k)
		if not active.is_empty():
			motion_owner=active[motion_index%active.size()]
			motion_index=(motion_index+1)%active.size()
	if key!=motion_owner:return 0
	motion_owner=""
	return [16,12,12,10][quality()]
