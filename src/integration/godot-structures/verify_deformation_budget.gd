extends SceneTree
const World=preload("res://addons/mazat_structures/deformation_world.gd")
const Model=preload("res://addons/mazat_structures/deformation_model.gd")
func _initialize():call_deferred("run")
func check(ok:bool,msg:String)->bool:
	if not ok:push_error(msg);quit(1)
	return ok
func run():
	Engine.max_fps=60
	var w:=World.new();root.add_child(w);w.repair_actor_mask=2;w.stress_enabled=false;w.crack_visuals=false;w.forced_quality=0
	var focus:=Node3D.new();w.add_child(focus);w.focus=focus;focus.global_position=Vector3(4,4,3)
	if not check(w.configure_supported("res://manifest.json","res://support.json",true)==OK,"configure"):return
	await physics_frame
	# Synthetic worst-case scheduling fixture, not a claim of 104 simultaneous
	# physical steel failures. Every module has persistent severe strain.
	for id in w.deformations:
		var s:=Model.blank();s.plastic=.25;s.buckle=.16;s.tear=.18;w.deformations[id]=s
	var timings:=[];var stamp:=Time.get_ticks_usec();var max_tri:=0;var max_modules:=0
	for i in 240:
		await process_frame
		var now:=Time.get_ticks_usec();timings.append((now-stamp)/1000.0);stamp=now
		var m:Dictionary=w.deformation_metrics
		max_tri=maxi(max_tri,m.get("triangles",0)+m.get("collision_triangles",0))
		max_modules=maxi(max_modules,m.get("modules",0))
	if not check(max_modules>0 and max_modules<=8 and max_tri<=16000,"bounded full geometry"):return
	var high:Dictionary=w.deformation_metrics.duplicate()
	w.forced_quality=3
	for i in 270:await process_frame
	var low:Dictionary=w.deformation_metrics.duplicate()
	if not check(low.modules<=2 and w.deformations.size()==w.pieces.size(),"quality demotion"):return
	focus.global_position=Vector3(500,5,500)
	for i in 160:await process_frame
	if not check(w.deformation_metrics.modules==0 and w.deformations.size()==w.pieces.size(),"far eviction retains logical deformation"):return
	timings.sort()
	print("BUDGET modules=",w.pieces.size()," peak_active=",max_modules," peak_resident_triangles=",max_tri," p50_ms=",timings[int(timings.size()*.5)]," p95_ms=",timings[int(timings.size()*.95)]," max_ms=",timings.back()," high=",high," low=",low," far=",w.deformation_metrics)
	print("PASS capped adaptive deformation, emergency and remote demotion")
	w.queue_free();await process_frame;quit()
