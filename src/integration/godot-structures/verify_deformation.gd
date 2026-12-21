extends SceneTree
const World=preload("res://addons/mazat_structures/deformation_world.gd")
const Model=preload("res://addons/mazat_structures/deformation_model.gd")
const Geo=preload("res://addons/mazat_structures/deformation_geometry.gd")
func _initialize():call_deferred("run")
func check(ok:bool,reason:String)->bool:
	if not ok:push_error(reason);quit(1)
	return ok
func wait_frames(n:int)->void:
	for i in n:await process_frame
func make_world()->Node3D:
	var w:=World.new();root.add_child(w);w.repair_actor_mask=2;w.max_live_chunks=16;w.forced_quality=0;w.crack_visuals=false
	return w
func run():
	Engine.max_fps=60
	var load={"ratio":.93,"axial_ratio":.8,"bending_ratio":.46,"shear_ratio":.08}
	var steel:=Model.blank();var stone:=Model.blank()
	for i in 35:
		steel=Model.advance(steel,"steel",load,0.3,.18)
		stone=Model.advance(stone,"stone",load,.3,.18)
	if not check(steel.plastic>stone.plastic and steel.buckle>stone.buckle and steel.tear>.03,"material deformation contrast"):return
	var plastic:float=steel.plastic
	for i in 12:steel=Model.advance(steel,"steel",{},0,.18)
	if not check(steel.elastic<.001 and steel.plastic==plastic,"elastic recovery/plastic set"):return
	var w:=make_world()
	if not check(w.configure_supported("res://manifest.json","res://support.json",true)==OK,"configure steel"):return
	await physics_frame
	var id:String=w.pieces.keys()[0];var p:Node3D=w.pieces[id]
	if not check(w.kinds[id]=="steel","authored steel profile"):return
	var sha:String=p.states.intact.sha256;var source:int=w.snapshot_info[sha].triangles
	var capacity:float=w.graph.nodes[id].capacity
	w.set_live_forces(id,capacity*.70,capacity*.05,capacity*.25)
	var frames:=0;var timings:=[];var stamp:=Time.get_ticks_usec();var peak_worker:=0.0;var peak_upload:=0.0
	while frames<1000:
		await process_frame
		var now:=Time.get_ticks_usec();timings.append((now-stamp)/1000.0);stamp=now;frames+=1
		peak_worker=maxf(peak_worker,w.deformation_metrics.get("worker_ms",0.0));peak_upload=maxf(peak_upload,w.deformation_metrics.get("upload_ms",0.0))
		if w.deformation_display.active.has(id) and w.deformation_display.active[id].state.tear>.035:break
	if not check(w.deformation_display.active.has(id) and w.deformation_display.active[id].state.tear>.035 and w.health_map[id]>0,"loaded steel visually tears before failure "+str(w.deformations)+str(w.deformation_metrics)):return
	var row:Dictionary=w.deformation_display.active[id]
	if not check(row.triangles>source and row.triangles<=2800 and row.shape.shape is ConcavePolygonShape3D and row.visual.mesh!=null,"bounded geometry and actual collision"):return
	var original_faces:Array=w.snapshots[sha].inputs[0].faces
	var closed:=Geo.warp_faces(original_faces,w.deform_bounds(p),row.state,2800,false)
	var open:=Geo.warp_faces(original_faces,w.deform_bounds(p),row.state,2800,true)
	if not check(World.ParallelCut.manifold(closed) and not World.ParallelCut.manifold(open),"closed fracture source vs opened seam"):return
	var before:Dictionary=w.deformations[id].duplicate(true)
	w.set_live_forces(id,0,0,0)
	await wait_frames(100)
	if not check(w.deformations[id].plastic>=before.plastic and w.deformations[id].elastic<before.elastic,"unloading permanent set"):return
	w.stress_enabled=false
	while not w.active_event.is_empty() or not w.pending.is_empty():await process_frame
	var save:Dictionary=JSON.parse_string(JSON.stringify(w.save_supported()))
	var geometry_triangles:int=row.triangles;var saved_state:Dictionary=w.deformations[id].duplicate(true)
	w.queue_free();await process_frame
	var fresh:=make_world();fresh.stress_enabled=false
	var config:int=fresh.configure_supported("res://manifest.json","res://support.json",true)
	var err:int=fresh.restore_supported(save)
	print("RESTORE config=",config," error=",err," expected=",saved_state," got=",fresh.deformations[id])
	if not check(config==OK and err==OK and is_equal_approx(fresh.deformations[id].plastic,saved_state.plastic) and is_equal_approx(fresh.deformations[id].tear,saved_state.tear),"persistent plastic save"):return
	await wait_frames(45)
	if not check(fresh.deformation_display.active.has(id),"deformed render restore"):return
	p=fresh.pieces[id]
	var hit:Vector3=p.to_global(Geo.warp_point(fresh.deform_bounds(p).get_center(),fresh.deform_bounds(p),fresh.deformations[id]))
	fresh.queue_surface_hit(id,"break",hit,Vector3.RIGHT,Vector3(80,0,0),999)
	var event:Dictionary=await fresh.transaction_completed
	if not check(event.ok and fresh.recipes.has(id) and Model.magnitude(fresh.recipes[id].deformation)>.1 and fresh.field.records.size()>=2,"fracture deformed geometry "+str(event)):return
	var broken:Dictionary=JSON.parse_string(JSON.stringify(fresh.save_supported()))
	var n:int=fresh.field.records.size()
	fresh.queue_free();await process_frame
	var restore:=make_world();restore.stress_enabled=false
	if not check(restore.configure_supported("res://manifest.json","res://support.json",true)==OK and restore.restore_supported(broken)==OK and restore.field.records.size()==n,"deformed fracture recipe restore"):return
	timings.sort()
	print("STEEL source_triangles=",source," deformed_triangles=",geometry_triangles," plastic=",saved_state.plastic," buckle=",saved_state.buckle," tear=",saved_state.tear," fragments=",n," frames=",frames," p50_ms=",timings[int(timings.size()*.5)]," p95_ms=",timings[int(timings.size()*.95)]," max_ms=",timings.back()," worker_peak_ms=",peak_worker," upload_peak_ms=",peak_upload)
	print("PASS actual geometry deformation, open tear, sealed collision, unload, save, deformed fracture and restore")
	restore.queue_free();await process_frame;quit()
