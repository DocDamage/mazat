extends SceneTree
const World=preload("res://addons/mazat_structures/effects_world.gd")
const Policy=preload("res://addons/mazat_structures/debris_policy.gd")
func _initialize():
	call_deferred("run")
func need(ok:bool,reason:String)->bool:
	if not ok:push_error(reason);quit(1)
	return ok
func wait_frames(n:int)->void:
	for i in n:await process_frame
func world_new()->Node3D:
	var w:=World.new();w.structure_key="massive";root.add_child(w);w.repair_actor_mask=2;w.max_live_chunks=32;w.auto_scale=false;w.forced_quality=0;w.stress_enabled=false;w.crack_visuals=false;w.deform_enabled=false
	var focus:=Node3D.new();w.add_child(focus);w.focus=focus;focus.global_position=Vector3(4,4,3)
	return w
func run():
	Engine.max_fps=60
	var p:=Policy.new()
	for i in 40:p.observe(40,0,0)
	if not need(p.level==3,"quality downshift"):return
	for i in 500:p.observe(15.8,0,0)
	if not need(p.level==0,"quality recovery"):return
	var w:=world_new()
	if not need(w.configure_supported("res://manifest.json","res://support.json",true)==OK,"configure"):return
	await physics_frame
	var ops:=[]
	for id in w.pieces:ops.append({"id":id,"amount":999})
	var hit:={"eventId":"massive","point":Vector3(4,1,3),"normal":Vector3.BACK,"impulse":Vector3(0,0,-250),"operations":ops}
	var responses:=[]
	w.transaction_completed.connect(func(r):responses.append(r))
	w.queue_event(hit)
	var frames:=0;var slices:=[];var last:=Time.get_ticks_usec()
	while responses.is_empty() and frames<1800:
		await process_frame
		var now:=Time.get_ticks_usec()
		if frames>0:slices.append((now-last)/1000.0)
		last=now;frames+=1
	if not need(not responses.is_empty() and responses[0].ok,"massive accepted "+str(responses)):return
	if not need(w.recipes.size()==ops.size() and w.field.records.size()>=ops.size() and w.field.physics_count<=32,"logical vs dynamic count"):return
	await wait_frames(120)
	var high:Dictionary=w.field.stats()
	var effects:Dictionary=w.destruction_effects.stats()
	if not need(effects.accepted>0 and effects.peak_particles<=768 and effects.peak_emitters<=24 and effects.peak_voices<=12,"effects budgets "+str(effects)):return
	print("MASSIVE_FX ",effects)
	w.forced_quality=3;w.focus.global_position=Vector3(300,5,300)
	await wait_frames(160)
	var far:Dictionary=w.field.stats()
	if not need(far.physics==0 and far.logical==high.logical and far.hidden>0,"far demotion"):return
	w.focus.global_position=Vector3(4,4,3)
	await wait_frames(160)
	var low:Dictionary=w.field.stats()
	if not need(low.physics<=12 and low.pool_body_reused>0 and low.logical==high.logical,"pressure cap/reuse "+str(low)):return
	w.forced_quality=0;await wait_frames(100)
	var promoted:Dictionary=w.field.stats()
	if not need(promoted.physics<=32 and promoted.pool_body_reused>low.pool_body_reused,"body pool promotion"):return
	var save:Dictionary=JSON.parse_string(JSON.stringify(w.save_supported()))
	if not need(save.kind=="structure-runtime-secondary" and save.debris.size()==ops.size(),"adaptive save"):return
	w.queue_free();await process_frame
	var fresh:=world_new()
	if not need(fresh.configure_supported("res://manifest.json","res://support.json",true)==OK,"fresh configure"):return
	await physics_frame
	if not need(fresh.restore_supported(save)==OK and fresh.field.records.size()==high.logical,"restore all logical fragments"):return
	fresh.queue_event(hit)
	var duplicate:Dictionary=await fresh.transaction_completed
	if not need(duplicate.get("duplicate",false),"duplicate ledger"):return
	fresh.queue_event({"eventId":"repair","operations":ops},true)
	var repaired:Dictionary=await fresh.transaction_completed
	if not need(repaired.ok and fresh.field.records.is_empty() and fresh.live_chunks==0 and fresh.recipes.is_empty(),"repair and pool cleanup"):return
	slices.sort()
	print("MASSIVE modules=",ops.size()," logical=",high.logical," frames=",frames," median_ms=",slices[int(slices.size()*.5)]," p95_ms=",slices[int(slices.size()*.95)]," max_ms=",slices.back()," metrics=",responses[0].thread_metrics)
	print("HIGH ",high," FAR ",far," LOW ",low," PROMOTED ",promoted)
	print("PASS adaptive quality, distance LOD, pooling, logical save/restore, repair")
	fresh.queue_free();await process_frame;quit()
