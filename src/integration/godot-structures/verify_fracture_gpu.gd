extends SceneTree
const Cut=preload("res://addons/mazat_structures/parallel_cut.gd")
const GpuLane=preload("res://addons/mazat_structures/fracture_gpu_lane.gd")
const Job=preload("res://addons/mazat_structures/fracture_job.gd")
func _initialize():
	call_deferred("run")
func run():
	if DisplayServer.get_name()=="headless" or RenderingServer.get_current_rendering_method()=="gl_compatibility":
		print("SKIP physical GPU test: requires windowed RenderingDevice renderer")
		quit(77);return
	var box:=BoxMesh.new()
	box.subdivide_width=24;box.subdivide_height=24;box.subdivide_depth=24
	var data:=Cut.data(box,Transform3D.IDENTITY)
	var j:=Job.new()
	j.job={"entries":[{"faces":data.faces,"material_count":data.materials.size(),"center":Vector3.ZERO,"kind":"stone"}],"seed":42,"hit":Vector3(.24,.22,.5),"normal":Vector3.BACK,"shards":2,"budget":25000,"gpu":true,"gpu_minimum":1}
	var lane:=GpuLane.new()
	if lane.start()!=OK or not lane.submit(j):push_error("GPU lane unavailable");quit(1);return
	while lane.take()==null:await process_frame
	lane.close()
	var cpu:=Job.new();cpu.job=j.job.duplicate();cpu.job.gpu=false;cpu.run()
	if not j.result.get("ok",false) or not cpu.result.get("ok",false) or j.result.gpu_dispatches==0:
		push_error("GPU route failed or did not execute");quit(1);return
	if j.result.parts!=cpu.result.parts:
		push_error("GPU/CPU exact geometry mismatch");quit(1);return
	print("GPU PARITY PASS dispatches=",j.result.gpu_dispatches," classified=",j.result.gpu_classified," GPU job ms=",j.result.worker_ms," CPU job ms=",cpu.result.worker_ms)
	quit()
