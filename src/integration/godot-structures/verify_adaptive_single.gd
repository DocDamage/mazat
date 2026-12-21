extends SceneTree
const World=preload("res://addons/mazat_structures/adaptive_world.gd")
func _initialize():
	call_deferred("run")
func run():
	Engine.max_fps=60
	var w:=World.new()
	root.add_child(w)
	w.repair_actor_mask=2
	w.forced_quality=0
	if w.configure_supported("res://manifest.json","res://support.json",true)!=OK:
		push_error("configure failed");quit(1);return
	await physics_frame
	var id:String=w.pieces.keys()[0]
	var p:Node3D=w.pieces[id]
	w.queue_surface_hit(id,"exact",p.global_position+Vector3(0,0,.1),Vector3.BACK,Vector3(0,0,-850),999)
	var result:Dictionary=await w.transaction_completed
	if not result.ok or not w.recipes.has(id) or w.recipes[id].proxy or w.field.records.size()<2 or w.field.resident_triangles<=0:
		push_error("exact single impact failed "+str(result));quit(1);return
	print("PASS exact single hit logical=",w.field.records.size()," triangles=",w.field.resident_triangles," metrics=",result.thread_metrics)
	w.queue_free()
	await process_frame
	quit()
