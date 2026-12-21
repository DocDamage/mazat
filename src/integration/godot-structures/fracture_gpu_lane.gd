extends RefCounted
# RenderingDevice stays on one dedicated thread for its entire lifetime.
const GPU=preload("res://addons/mazat_structures/fracture_gpu.gd")
var thread:=Thread.new()
var mutex:=Mutex.new()
var wake:=Semaphore.new()
var pending_job:RefCounted
var completed_job:RefCounted
var working:=false
var stopping:=false
var gpu_allowed:=true

func start(allow_gpu:=true)->Error:
	gpu_allowed=allow_gpu
	return thread.start(loop)

func submit(job:RefCounted)->bool:
	mutex.lock()
	if stopping or working or completed_job!=null:
		mutex.unlock();return false
	pending_job=job;working=true
	mutex.unlock();wake.post()
	return true

func take()->RefCounted:
	mutex.lock()
	var result:=completed_job;completed_job=null
	mutex.unlock()
	return result

func loop()->void:
	var gpu:=GPU.new()
	while true:
		wake.wait()
		mutex.lock()
		var stop:=stopping;var job:=pending_job;pending_job=null
		mutex.unlock()
		if stop:break
		if job!=null:job.run_with_gpu(gpu if gpu_allowed else null)
		mutex.lock()
		completed_job=job;working=false
		mutex.unlock()
	gpu.close()

func close()->void:
	if not thread.is_started():return
	mutex.lock();stopping=true;mutex.unlock();wake.post()
	thread.wait_to_finish()
	pending_job=null;completed_job=null
