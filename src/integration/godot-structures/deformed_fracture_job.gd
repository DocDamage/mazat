extends "res://addons/mazat_structures/adaptive_fracture_job.gd"
const Geo=preload("res://addons/mazat_structures/deformation_geometry.gd")
const Cut=preload("res://addons/mazat_structures/parallel_cut.gd")
const Deform=preload("res://addons/mazat_structures/deformation_model.gd")
func calculate(classifier:Callable)->Dictionary:
	if Deform.magnitude(job.deformation)<.0001:return super.calculate(classifier)
	var bounds:AABB=job.deform_bounds
	var state:Dictionary=job.deformation
	if job.proxy:
		job.bounds=Geo.proxy_bounds(job.bounds,state)
		return super.calculate(classifier)
	var entries:=[]
	var remaining:int=job.budget
	for entry in job.entries:remaining-=entry.faces.size()
	for entry in job.entries:
		var cap:int=entry.faces.size()+maxi(0,int(remaining*.45/maxi(1,job.entries.size())))
		var faces:=Geo.warp_faces(entry.faces,bounds,state,cap,false)
		# Only a module that rounding has opened is joined up again, so all
		# others break exactly as they did in earlier saves.
		if not Cut.manifold(faces):faces=Geo.warp_faces(entry.faces,bounds,state,cap,false,4,true)
		if faces.is_empty():return {"ok":false}
		var e:Dictionary=entry.duplicate();e.faces=faces
		e.center=Geo.warp_point(entry.center,bounds,state);entries.append(e)
	job.entries=entries
	return super.calculate(classifier)
