extends SceneTree
const World=preload("res://addons/mazat_structures/runtime_world.gd")
const F=preload("res://addons/mazat_structures/runtime_fracture.gd")
func _initialize():
	call_deferred("run")
func check(ok:bool,msg:String)->bool:
	if not ok:push_error(msg);quit(1)
	return ok
func new_world()->Node3D:
	var w:=World.new();root.add_child(w);w.repair_actor_mask=2;w.max_live_chunks=512
	return w
func run():
	var box:=BoxMesh.new();box.size=Vector3(2,3,.25)
	var a:=F.generate(box,Transform3D.IDENTITY,Vector3(.55,.55,.125),Vector3.BACK,42,5,300,"stone")
	var b:=F.generate(box,Transform3D.IDENTITY,Vector3(-.55,-.55,.125),Vector3.BACK,42,5,300,"stone")
	if not check(not a.is_empty() and not b.is_empty() and a.cuts!=b.cuts and a.triangles<=300 and b.triangles<=300,"contact and budget"):return
	if not check(F.generate(box,Transform3D.IDENTITY,Vector3.ZERO,Vector3.BACK,42,5,12,"stone").is_empty(),"low budget refusal"):return
	var w:=new_world()
	if not check(w.configure_supported("res://manifest.json","res://support.json",true)==OK,"configure"):return
	await physics_frame
	var id:="solid"
	if not w.pieces.has(id):
		for k in w.pieces:
			if w.pieces[k].record.piece=="masonry_wall":id=k;break
	var p:Node3D=w.pieces[id]
	var from:=p.to_global(Vector3(.84,1.4,.5))
	var to:=p.to_global(Vector3(.84,1.4,0))
	if OS.get_cmdline_user_args().has("ring"):
		from=p.to_global(Vector3(1,1,0));to=p.to_global(Vector3(1,0,0))
	var ray:=PhysicsRayQueryParameters3D.create(from,to,1)
	var contact:=w.get_world_3d().direct_space_state.intersect_ray(ray)
	if not check(not contact.is_empty() and contact.collider.get_meta("mazat_piece_id","")==id,"real ray contact"):return
	var point:Vector3=contact.position
	w.max_triangles_per_event=1
	var e:={"eventId":"one","point":point,"normal":contact.normal,"impulse":Vector3(0,0,-200),"operations":[{"id":id,"amount":999}]}
	var failed:Dictionary=w.apply_event(e)
	if not check(not failed.ok and p.state=="intact" and w.runtime_models.is_empty(),"atomic budget refusal"):return
	w.max_triangles_per_event=12000
	if not check(w.queue_surface_hit(id,"one",point,contact.normal,e.impulse,999),"queue surface hit"):return
	var result:Dictionary=await w.transaction_completed
	if not check(result.ok and p.state=="fractured" and w.live_chunks>=2,"native dynamic cut "+str(result)):return
	print("RUNTIME ",id," ",result.runtime_metrics," bodies=",w.live_chunks)
	var save:Dictionary=JSON.parse_string(JSON.stringify(w.save_supported()))
	var count:int=w.live_chunks
	w.queue_free()
	await process_frame
	var fresh:=new_world()
	if not check(fresh.configure_supported("res://manifest.json","res://support.json",true)==OK,"fresh configure"):return
	await physics_frame
	if not check(fresh.restore_supported(save)==OK and fresh.live_chunks==count,"fresh replay restore"):return
	if not check(fresh.apply_event(e).duplicate,"duplicate hit"):return
	var fix:={"eventId":"fix","operations":[{"id":id,"amount":999}]}
	if not check(fresh.apply_event(fix,true).ok and fresh.live_chunks==0 and fresh.runtime_models.is_empty(),"repair cleanup"):return
	print("PASS exact-contact cut, budget, new-world replay, repair")
	fresh.queue_free()
	await process_frame
	quit()
