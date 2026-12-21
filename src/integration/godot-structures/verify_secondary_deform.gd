extends SceneTree
const World=preload("res://addons/mazat_structures/secondary_world.gd")
const Director=preload("res://addons/mazat_structures/secondary_director.gd")
const Body=preload("res://addons/mazat_structures/secondary_contact_body.gd")
func _initialize():call_deferred("run")
func check(ok:bool,msg:String)->bool:
	if not ok:push_error(msg);quit(1)
	return ok
func make_world(d:Node,key:String,y:float,profile:String)->Node3D:
	var w:=World.new();w.structure_key=key;w.secondary_director=d;w.position=Vector3(0,y,0)
	w.repair_actor_mask=2;w.debris_mask=5;w.forced_quality=0;w.max_live_chunks=16;w.stress_enabled=false;w.crack_visuals=false
	root.add_child(w)
	if w.configure_supported("res://manifest.json",profile,true)!=OK:push_error("configure "+key);quit(1)
	return w
func run():
	Engine.max_fps=60
	var d:=Director.new();d.per_root_cap=1;d.max_depth=2;root.add_child(d)
	var source:=make_world(d,"source",6.0,"res://support.json")
	var target:=make_world(d,"steel_target",2.0,"res://support-steel.json")
	var id:String=source.pieces.keys()[0]
	await physics_frame
	source.queue_surface_hit(id,"fall",Vector3(0,6,1),Vector3.BACK,Vector3.ZERO,999)
	var frames:=0
	while (target.health_map[id]>=target.maximum[id] or not target.deformation_display.active.has(id)) and frames<900:
		await process_frame;frames+=1
	if not check(target.health_map[id]<target.maximum[id] and target.health_map[id]>0 and target.deformations[id].plastic>.01 and target.deformation_display.active.has(id),"secondary steel damage/deformation "+str(d.stats())+" hp="+str(target.health_map)):return
	var hp:float=target.health_map[id];var state:Dictionary=target.deformations[id]
	for i in 120:await process_frame
	if not check(is_equal_approx(hp,target.health_map[id]) and d.counts.committed==1,"per-root bound/rest filter"):return
	var b:=Body.new()
	if not check(not d.monitor(b,{"world":"source","piece":id,"token":"test","root":"test","depth":2,"material":"stone"}),"depth gate"):return
	b.free()
	print("SECONDARY_DEFORM hp=",hp," plastic=",state.plastic," buckle=",state.buckle," tear=",state.tear," deformed_triangles=",target.deformation_metrics.get("triangles",0)," frames=",frames," stats=",d.stats())
	print("PASS actual falling rigid debris damages and deforms a steel target, cap and depth gate")
	source.queue_free();target.queue_free();await process_frame;d.queue_free();await process_frame;quit()
