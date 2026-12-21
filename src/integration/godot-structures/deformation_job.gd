extends RefCounted
const Geo=preload("res://addons/mazat_structures/deformation_geometry.gd")
var entries:Array
var bounds:AABB
var state:Dictionary
var budget:int
var result:={}
var elapsed_ms:=0.0
func run()->void:
	var start:=Time.get_ticks_usec();var triangles:=0;var output:=[];var solid:=PackedVector3Array()
	for entry in entries:
		var cap:=budget-triangles
		var closed:=Geo.warp_faces(entry.faces,bounds,state,cap,false)
		var visual:=Geo.warp_faces(entry.faces,bounds,state,cap,state.tear>.025)
		if closed.is_empty() or visual.is_empty():return
		triangles+=visual.size()
		for face in closed:
			for i in 3:solid.append(face[i][0])
		output.append(Geo.pack(visual,entry.material_count))
		if solid.size()>budget*3:return
	result={"surfaces":output,"collision":solid,"triangles":triangles,"bounds":Geo.proxy_bounds(bounds,state)}
	elapsed_ms=(Time.get_ticks_usec()-start)/1000.0
