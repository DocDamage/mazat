extends SceneTree
const W=preload("res://addons/mazat_structures/threaded_world.gd")
var samples:=[]
func _initialize():
	call_deferred("run")
func check(ok:bool,msg:String)->bool:
	if not ok:push_error(msg);quit(1)
	return ok
func make_world()->Node3D:
	var w:=W.new();root.add_child(w);w.repair_actor_mask=2;w.max_live_chunks=512
	return w
func run():
	Engine.max_fps=60
	var w:=make_world()
	if not check(w.configure_supported("res://manifest.json","res://support.json",true)==OK,"configure"):return
	await physics_frame
	var id:="solid"
	if not w.pieces.has(id):
		for k in w.pieces:
			if w.pieces[k].record.piece=="masonry_wall":id=k;break
	var p:Node3D=w.pieces[id]
	var from:=p.to_global(Vector3(.84,1.4,.5));var to:=p.to_global(Vector3(.84,1.4,0))
	if OS.get_cmdline_user_args().has("ring"):from=p.to_global(Vector3(1,1,0));to=p.to_global(Vector3(1,0,0))
	var q:=PhysicsRayQueryParameters3D.create(from,to,1)
	var contact:=w.get_world_3d().direct_space_state.intersect_ray(q)
	if not check(not contact.is_empty(),"ray contact"):return
	var e:={"eventId":"hit","point":contact.position,"normal":contact.normal,"impulse":Vector3(0,0,-200),"operations":[{"id":id,"amount":999}]}
	w.max_triangles_per_event=1
	w.queue_event(e)
	var refused:Dictionary=await w.transaction_completed
	if not check(not refused.ok and w.sequence==0 and p.state=="intact" and w.runtime_models.is_empty(),"atomic worker refusal"):return
	w.max_triangles_per_event=12000
	var frames:=0;var done:=false;var answer:Dictionary={}
	w.transaction_completed.connect(func(result):answer.merge(result,true),CONNECT_ONE_SHOT)
	w.queue_event(e)
	var start:=Time.get_ticks_usec();var last:=start
	while answer.is_empty() and frames<300:
		await process_frame
		var now:=Time.get_ticks_usec()
		if frames>0:samples.append((now-last)/1000.0)
		last=now;frames+=1
	if not check(answer.get("ok",false) and p.state=="fractured" and frames>1 and w.live_chunks>=2,"background completion "+str(answer)):return
	samples.sort()
	var m:Dictionary=answer.thread_metrics
	print("V11 ",id," frames=",frames," p95_ms=",samples[mini(samples.size()-1,int(samples.size()*.95))]," max_frame_ms=",samples.back()," metrics=",m)
	var save:Dictionary=JSON.parse_string(JSON.stringify(w.save_supported()))
	var count:int=w.live_chunks
	w.queue_free();await process_frame
	var restored:=make_world()
	if not check(restored.configure_supported("res://manifest.json","res://support.json",true)==OK,"fresh init"):return
	await physics_frame
	if not check(restored.restore_supported(save)==OK and restored.live_chunks==count,"threaded save replay"):return
	restored.queue_event(e)
	var duplicate:Dictionary=await restored.transaction_completed
	if not check(duplicate.get("duplicate",false),"duplicate"):return
	restored.queue_event({"eventId":"fix","operations":[{"id":id,"amount":999}]},true)
	var repaired:Dictionary=await restored.transaction_completed
	if not check(repaired.ok and restored.live_chunks==0 and restored.runtime_models.is_empty(),"repair cleanup"):return
	print("PASS queue, worker, main-thread staging, repair, replay")
	restored.queue_free();await process_frame;quit()
