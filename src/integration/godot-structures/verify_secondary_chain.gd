extends SceneTree
const World=preload("res://addons/mazat_structures/secondary_world.gd")
const Director=preload("res://addons/mazat_structures/secondary_director.gd")
const Impact=preload("res://addons/mazat_structures/secondary_impact_model.gd")
func _initialize():call_deferred("run")
func check(ok:bool,msg:String)->bool:
	if not ok:push_error(msg);quit(1)
	return ok
func make_world(d:Node,key:String,y:float)->Node3D:
	var w:=World.new();w.structure_key=key;w.secondary_director=d;w.position=Vector3(0,y,0)
	w.repair_actor_mask=2;w.debris_mask=5;w.forced_quality=0;w.max_live_chunks=16;w.stress_enabled=false;w.crack_visuals=false
	root.add_child(w)
	if w.configure_supported("res://manifest.json","res://support.json",true)!=OK:
		push_error("configure "+key);quit(1)
	return w
func run():
	Engine.max_fps=60
	if not check(Impact.amount(500,0.1,9000,"steel",120)==0 and Impact.amount(500,5,1200,"steel",120)>Impact.amount(500,5,1200,"wood",120),"impact tuning / rest filter"):return
	var d:=Director.new();d.max_depth=4;d.max_global_physics=24;root.add_child(d)
	var top:=make_world(d,"top",8.5);var middle:=make_world(d,"middle",4.5);var bottom:=make_world(d,"bottom",1.0)
	await physics_frame
	var id:String=top.pieces.keys()[0]
	var events:=[]
	for world in [top,middle,bottom]:
		world.transaction_completed.connect(func(r):events.append({"world":world.structure_key,"result":r}))
	top.queue_surface_hit(id,"start",Vector3(0,8.5,1),Vector3.BACK,Vector3.ZERO,999)
	var frames:=0;var stamp:=Time.get_ticks_usec();var timings:=[];var peak:=0
	while bottom.health_map[id]>0 and frames<1200:
		await process_frame
		var now:=Time.get_ticks_usec();timings.append((now-stamp)/1000.0);stamp=now;frames+=1
		peak=maxi(peak,top.field.physics_count+middle.field.physics_count+bottom.field.physics_count)
	if not check(top.health_map[id]==0 and middle.health_map[id]==0 and bottom.health_map[id]==0,"actual falling chain failed, stats="+str(d.stats())+" hp="+str([top.health_map,middle.health_map,bottom.health_map])+" events="+str(events)):return
	if not check(middle.lineages[id].depth==1 and bottom.lineages[id].depth==2 and top.lineages[id].root==bottom.lineages[id].root,"chain provenance"):return
	if not check(d.counts.committed>=2 and d.counts.peak_queue<=d.queue_cap and d.counts.peak_monitored<=d.monitor_cap and d.peak_physical<=24,"director caps"):return
	# Lower LOD / save re-entry must preserve ancestry with no fake impacts.
	for i in 45:await process_frame
	var data:Dictionary=JSON.parse_string(JSON.stringify(bottom.save_supported()))
	if not check(data.kind=="structure-runtime-secondary" and data.lineages[id].depth==2,"save lineage"):return
	timings.sort()
	print("CHAIN top_to_middle_to_bottom frames=",frames," p50_ms=",timings[int(timings.size()*.5)]," p95_ms=",timings[int(timings.size()*.95)]," max_ms=",timings.back()," peak_bodies=",peak," contacts=",d.stats()," depths=",[top.lineages[id].depth,middle.lineages[id].depth,bottom.lineages[id].depth])
	bottom.queue_free();await process_frame
	var restored:=make_world(d,"bottom",1.0)
	if not check(restored.restore_supported(data)==OK and restored.lineages[id].depth==2 and restored.field.records.size()>0,"restore secondary debris"):return
	print("PASS real gravity-driven cross-world contacts, chain depth, budgets, save/restore")
	for world in [top,middle,restored]:world.queue_free()
	await process_frame;d.queue_free();await process_frame;quit()
