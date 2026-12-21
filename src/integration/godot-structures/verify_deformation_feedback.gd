extends SceneTree
const World=preload("res://addons/mazat_structures/deformation_world.gd")
const Model=preload("res://addons/mazat_structures/deformation_model.gd")
func _initialize():call_deferred("run")
func run():
	Engine.max_fps=60
	var w:=World.new();root.add_child(w);w.repair_actor_mask=2;w.forced_quality=0;w.crack_visuals=false;w.max_live_chunks=16
	if w.configure_supported("res://manifest.json","res://support.json",true)!=OK:
		push_error("configure");quit(1);return
	await physics_frame
	var id:String=w.pieces.keys()[0];var cap:float=w.graph.nodes[id].capacity
	w.set_live_forces(id,cap*.70,cap*.05,cap*.25)
	var initial:=-1.0;var max_ratio:=0.0;var min_factor:=1.0;var tear_before_break:=false;var frames:=0
	while w.health_map[id]>0 and frames<1800:
		await process_frame;frames+=1
		if w.stress_rows.has(id):
			var ratio:float=w.stress_rows[id].ratio
			if initial<0:initial=ratio
			max_ratio=maxf(max_ratio,ratio)
		min_factor=minf(min_factor,Model.capacity_factor(w.deformations[id]))
		if w.deformation_display.active.has(id) and w.deformation_display.active[id].state.tear>.03:tear_before_break=true
	if initial>=1 or max_ratio<=1 or min_factor>=.95 or not tear_before_break or w.health_map[id]>0 or not w.recipes.has(id) or w.field.records.size()<2:
		push_error("feedback failed initial="+str(initial)+" max="+str(max_ratio)+" hp="+str(w.health_map[id])+" error="+w.last_failure);quit(1);return
	print("FEEDBACK initial_ratio=",initial," max_ratio=",max_ratio," minimum_capacity_factor=",min_factor," pretear=",tear_before_break," frames=",frames," stress_events=",w.stress_events," debris=",w.field.records.size())
	print("PASS progressive strain reduced effective capacity and caused autonomous load-bearing fracture")
	w.queue_free();await process_frame;quit()
