extends RefCounted
const Cut=preload("res://addons/mazat_structures/runtime_cut.gd")
# A bounded, deterministic, impact-driven binary fracture. No fracture GLB input.
static func bounds(faces:Array)->AABB:
	var box:=AABB(faces[0][0][0],Vector3.ZERO)
	for f in faces:
		for i in 3:box=box.expand(f[i][0])
	return box
static func mesh_from(faces:Array,mats:Array,center:Vector3)->ArrayMesh:
	var mesh:=ArrayMesh.new()
	for m in mats.size():
		var st:=SurfaceTool.new();st.begin(Mesh.PRIMITIVE_TRIANGLES)
		var count:=0
		for f in faces:
			if f[3]!=m:continue
			for i in 3:
				st.set_normal(f[i][1]);st.set_uv(f[i][2]);st.add_vertex(f[i][0]-center)
				count+=1
		if count:
			st.index()
			st.set_material(mats[m]);st.commit(mesh)
	return mesh

static func generate(mesh:Mesh,transform:Transform3D,hit:Vector3,normal:Vector3,seed:int,target:int,budget:int,kind:String)->Dictionary:
	var incoming:=0
	for s in mesh.get_surface_count():
		var a:=mesh.surface_get_arrays(s)
		var ix=a[Mesh.ARRAY_INDEX]
		incoming+=int((ix.size() if ix!=null and ix.size()>0 else a[Mesh.ARRAY_VERTEX].size())/3)
		if incoming>budget:return {}
	var data:=Cut.data(mesh,transform)
	if data.is_empty() or data.faces.is_empty() or data.faces.size()>budget or not Cut.manifold(data.faces):return {}
	var original:float=Cut.volume(data.faces)
	if absf(original)<0.000001:return {}
	var core:=StandardMaterial3D.new()
	core.albedo_color=Color("#8f6942") if kind=="wood" else Color("#9cbbb9") if kind=="glass" else Color("#77716b")
	core.roughness=.92
	data.materials.append(core)
	var faces:Array=[data.faces]
	var rng:=RandomNumberGenerator.new();rng.seed=seed
	var total:int=data.faces.size()
	var cuts:=[]
	while faces.size()<target:
		var ids:=range(faces.size())
		ids.sort_custom(func(a,b):
			var aa:=bounds(faces[a]);var bb:=bounds(faces[b])
			return absf(Cut.volume(faces[a]))/(.15+aa.get_center().distance_squared_to(hit))>absf(Cut.volume(faces[b]))/(.15+bb.get_center().distance_squared_to(hit)))
		var accepted:=false
		for i in ids:
			var source:Array=faces[i];var box:=bounds(source)
			for attempt in 6:
				var n:=Vector3(rng.randf_range(-1,1),rng.randf_range(-1,1),rng.randf_range(-1,1)).normalized()
				if cuts.is_empty():
					n=(n-normal*n.dot(normal)).normalized()
				if kind=="wood":n.y*=.22;n=n.normalized()
				if n.length_squared()<.5:continue
				var p:=box.get_center().lerp(hit.clamp(box.position,box.end),.65 if cuts.is_empty() else .4)
				# First plane passes through the actual hit (projected inside the source);
				# retries nudge away from degenerate vertices.
				if cuts.is_empty() and attempt==0:p=hit
				p+=n*float(attempt+1)*.00017
				var children:=Cut.split(source,p,n,data.materials.size()-1)
				if children.is_empty():continue
				var next:int=total-source.size()+children[0].size()+children[1].size()
				if next>budget:continue
				faces.remove_at(i);faces.append_array(children);total=next
				cuts.append([p,n]);accepted=true;break
			if accepted:break
		if not accepted:break
	if faces.size()<2:return {}
	var parts:=[]
	for f in faces:
		var signed:=Cut.volume(f);var moment:=Vector3.ZERO
		for tri in f:
			var a:Vector3=tri[0][0];var b:Vector3=tri[1][0];var c:Vector3=tri[2][0]
			moment+=(a+b+c)*a.dot(b.cross(c))/24.0
		var center:=moment/signed
		var visual:=mesh_from(f,data.materials,center)
		var hull:=visual.create_convex_shape(true,true)
		if hull==null or hull.points.size()<4:return {}
		hull.margin=.001
		parts.append({"mesh":visual,"hull":hull,"center":center,"volume":absf(signed),"size":bounds(f).size,"triangles":f.size()})
	var sum_volume:=0.0
	for p in parts:sum_volume+=p.volume
	if absf(sum_volume/absf(original)-1)>.002:return {}
	return {"parts":parts,"triangles":total,"volume":absf(original),"cuts":cuts}
