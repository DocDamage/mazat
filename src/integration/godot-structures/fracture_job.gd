extends RefCounted
const F=preload("res://addons/mazat_structures/parallel_fracture.gd")
const C=preload("res://addons/mazat_structures/parallel_cut.gd")
const GPU=preload("res://addons/mazat_structures/fracture_gpu.gd")
var job:Dictionary
var result:Dictionary={}
func run()->void:
	run_with_gpu(null)

func run_with_gpu(gpu:RefCounted)->void:
	var start:=Time.get_ticks_usec()
	var prev_dispatches:int=gpu.dispatches if gpu!=null else 0
	var prev_classified:int=gpu.classified if gpu!=null else 0
	if gpu!=null:gpu.minimum=job.gpu_minimum
	var classifier:=Callable(gpu,"classify") if gpu!=null and job.gpu else Callable()
	result=calculate(classifier)
	result["worker_ms"]=(Time.get_ticks_usec()-start)/1000.0
	result["gpu_dispatches"]=(gpu.dispatches-prev_dispatches) if gpu!=null else 0
	result["gpu_classified"]=(gpu.classified-prev_classified) if gpu!=null else 0
func calculate(classifier:Callable)->Dictionary:
	var parts:=[];var total:=0;var broken:=false
	var hit:Vector3=job.hit;var normal:Vector3=job.normal
	for i in job.entries.size():
		var entry:Dictionary=job.entries[i]
		var faces:Array=entry.faces
		if faces.is_empty() or faces.size()>job.budget-total:return {"ok":false}
		var target:int=job.shards if hit.distance_to(entry.center)<2.0 else 2
		if faces.size()>500:target=mini(target,3)
		var r:=F.compute(faces,entry.material_count,hit,normal,job.seed+parts.size(),target,job.budget-total,entry.kind,classifier)
		if r.is_empty():
			if not C.manifold(faces) or absf(C.volume(faces))<.000001:return {"ok":false}
			r={"triangles":faces.size(),"parts":[F.packed_part(faces,entry.center,entry.material_count,absf(C.volume(faces)))]}
		else:broken=true
		total+=r.triangles
		for p in r.parts:
			p.entry=i;p.id="rt_%03d"%parts.size();p.material=entry.kind;parts.append(p)
		if total>job.budget or parts.size()>64:return {"ok":false}
	return {"ok":broken,"parts":parts,"triangles":total}
