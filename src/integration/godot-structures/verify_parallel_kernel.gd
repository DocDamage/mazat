extends SceneTree
const Cut=preload("res://addons/mazat_structures/parallel_cut.gd")
const F=preload("res://addons/mazat_structures/parallel_fracture.gd")
func mask(faces:Array,o:Vector3,n:Vector3)->PackedInt32Array:
	var result:=PackedInt32Array();result.resize(faces.size())
	for i in faces.size():
		var f:Array=faces[i]
		var a:float=(f[0][0]-o).dot(n);var b:float=(f[1][0]-o).dot(n);var c:float=(f[2][0]-o).dot(n)
		if minf(a,minf(b,c))>.001:result[i]=1
		elif maxf(a,maxf(b,c))<-.001:result[i]=-1
	return result
func _initialize():
	var box:=BoxMesh.new()
	var d:=Cut.data(box,Transform3D.IDENTITY)
	var a:=F.compute(d.faces,d.materials.size(),Vector3(.24,.22,.5),Vector3.BACK,42,5,1000,"stone")
	var b:=F.compute(d.faces,d.materials.size(),Vector3(.24,.22,.5),Vector3.BACK,42,5,1000,"stone",mask)
	if a.is_empty() or b.is_empty() or a!=b:
		push_error("conservative classifier parity failed");quit(1);return
	print("PASS CPU kernel and conservative side-mask parity, indexed arrays and collision points")
	quit()
