extends SceneTree
const World=preload("res://addons/mazat_structures/threaded_world.gd")
const GpuLane=preload("res://addons/mazat_structures/fracture_gpu_lane.gd")
const Job=preload("res://addons/mazat_structures/fracture_job.gd")
const Cut=preload("res://addons/mazat_structures/parallel_cut.gd")
func _initialize():
	call_deferred("run")
func need(ok:bool,msg:String)->bool:
	if not ok:push_error(msg);quit(1)
	return ok
func run():
	Engine.max_fps=60
	# Dedicated-lane lifecycle is tested without a GPU; actual GPU parity is
	# separate and must run on a RenderingDevice-capable machine.
	var lane:=GpuLane.new()
	if not need(lane.start(false)==OK,"lane start"):return
	var job:=Job.new()
	var box:=BoxMesh.new()
	var input:=Cut.data(box,Transform3D.IDENTITY)
	job.job={"entries":[{"faces":input.faces,"material_count":input.materials.size(),"center":Vector3.ZERO,"kind":"stone"}],"seed":42,"hit":Vector3(.25,0,.5),"normal":Vector3.BACK,"shards":4,"budget":500,"gpu":false,"gpu_minimum":1}
	if not need(lane.submit(job),"lane submit"):return
	while lane.take()==null:await process_frame
	if not need(job.result.ok,"lane compute"):return
	lane.close()

	var w:=World.new();root.add_child(w);w.repair_actor_mask=2;w.max_live_chunks=128
	w.max_atomic_bodies=24
	if not need(w.configure_supported("res://manifest.json","res://support.json",true)==OK,"configure"):return
	var ops:=[]
	for id in w.pieces:
		if w.pieces[id].record.piece=="masonry_wall":ops.append({"id":id,"amount":999})
		if ops.size()==4:break
	if not need(ops.size()==4,"four walls"):return
	var responses:=[]
	w.transaction_completed.connect(func(r):responses.append(r))
	var e:={"eventId":"stress","point":Vector3(4,1,3),"normal":Vector3.BACK,"impulse":Vector3(1,0,150),"operations":ops}
	var samples:=[];var idle:=[];var active_samples:=[];var last:=Time.get_ticks_usec()
	# Warm frame baseline and capture 180 frames including the destruction.
	for i in 180:
		if i==15:
			w.queue_event(e);w.queue_event(e)
		if i==100:
			w.queue_event({"eventId":"fix","operations":ops},true)
		await process_frame
		var now:=Time.get_ticks_usec()
		var ms:float=(now-last)/1000.0
		samples.append(ms)
		if i>=15 and responses.size()<1:active_samples.append(ms)
		elif i>35 and i<95:idle.append(ms)
		last=now
	if not need(responses.size()==3 and responses[0].ok and responses[1].duplicate and responses[2].ok,"three ordered results "+str(responses)):return
	if not need(responses[0].thread_metrics.workers==4 and w.live_chunks==0 and w.staged_nodes.is_empty(),"four worker tasks, no leaked bodies"):return
	samples.sort()
	var over:=samples.filter(func(x):return x>20.0).size()
	idle.sort();active_samples.sort()
	print("BASELINE idle_p95_ms=",idle[int(idle.size()*.95)]," active_samples=",active_samples.size()," active_peak_ms=",active_samples.back())
	print("STRESS frames=",samples.size()," median_ms=",samples[90]," p95_ms=",samples[171]," p99_ms=",samples[178]," max_ms=",samples.back()," frames_over_20ms=",over," metrics=",responses[0].thread_metrics)
	w.queue_free();await process_frame;quit()
