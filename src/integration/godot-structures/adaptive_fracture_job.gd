extends "res://addons/mazat_structures/fracture_job.gd"
const LOD=preload("res://addons/mazat_structures/debris_lod.gd")
# Explicit far proxy for overload. It carries the bounds of the original module
# and divides them into two uneven chunks. No fake physical hull is activated
# for a remote proxy until its LOD is promoted.
func calculate(classifier:Callable)->Dictionary:
	if job.get("proxy",false):
		var bounds:AABB=job.bounds
		var axis:=bounds.size.max_axis_index()
		var fraction:=.4+float(posmod(job.seed,21))*.01
		var a:=bounds.size;var b:=bounds.size
		a[axis]*=fraction;b[axis]*=1-fraction
		var c0:=bounds.position+a*.5;var c1:=bounds.end-b*.5
		var parts:=[]
		for i in 2:
			var size:=a if i==0 else b
			parts.append({"id":"rt_%03d"%i,"entry":0,"center":c0 if i==0 else c1,"size":size,"volume":maxf(.001,size.x*size.y*size.z),"material":job.kind,"triangles":12,"lod_triangles":12,"proxy":true})
		return {"ok":true,"parts":parts,"triangles":24}
	var result:=super.calculate(classifier)
	if result.get("ok",false):
		for p in result.parts:LOD.prepare(p)
	return result
