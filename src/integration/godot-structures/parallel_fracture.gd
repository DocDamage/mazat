extends RefCounted
const Cut=preload("res://addons/mazat_structures/parallel_cut.gd")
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
	var plan:=compute(data.faces,data.materials.size(),hit,normal,seed,target,budget,kind) if not data.is_empty() else {}
	if plan.is_empty():return {}
	var materials:Array=data.materials.duplicate()
	materials.append(core_material(kind))
	for i in plan.parts.size():
		var piece:Dictionary=finish_part(plan.parts[i],materials)
		if piece.is_empty():return {}
		plan.parts[i]=piece
	return plan

static func core_material(kind:String)->StandardMaterial3D:
	var core:=StandardMaterial3D.new()
	core.albedo_color=Color("#8f6942") if kind=="wood" else Color("#9cbbb9") if kind=="glass" else Color("#77716b")
	if kind=="steel":
		core.albedo_color=Color("#89949b");core.metallic=.7;core.roughness=.38
	else:core.roughness=.92
	return core

# All data below this boundary are plain arrays, vectors and private CPU SurfaceTools.
# No Node, Mesh, RenderingServer or physics body is accessed by the worker.
static func packed_part(faces:Array,center:Vector3,material_count:int,volume:float)->Dictionary:
	var surfaces:=[]
	for m in material_count:
		var st:=SurfaceTool.new();st.begin(Mesh.PRIMITIVE_TRIANGLES)
		var count:=0
		for f in faces:
			if f[3]!=m:continue
			for i in 3:
				st.set_normal(f[i][1]);st.set_uv(f[i][2]);st.add_vertex(f[i][0]-center)
				count+=1
		if count:
			st.index()
			surfaces.append({"material":m,"arrays":st.commit_to_arrays()})
	return {"surfaces":surfaces,"hull_points":collision_points(faces,center),"center":center,"volume":volume,"size":bounds(faces).size,"triangles":faces.size()}

# Deduplicated exact support set for small fragments. Larger fragments use a
# bounded directional inner hull; measure maximum support deficit for tuning.
static func collision_points(faces:Array,center:Vector3)->PackedVector3Array:
	var unique:={}
	var points:=PackedVector3Array()
	for f in faces:
		for i in 3:
			var p:Vector3=f[i][0]-center
			var k:=Cut.key(p)
			if not unique.has(k):unique[k]=true;points.append(p)
	if points.size()<=128:return points
	var selected:={}
	for x in range(-2,3):
		for y in range(-2,3):
			for z in range(-2,3):
				if maxi(absi(x),maxi(absi(y),absi(z)))!=2:continue
				var direction:=Vector3(x,y,z)
				var best:=-INF;var index:=0
				for i in points.size():
					var score:=points[i].dot(direction)
					if score>best:best=score;index=i
				selected[index]=true
	var bounded:=PackedVector3Array()
	for i in selected:bounded.append(points[i])
	return bounded

static func finish_part(part:Dictionary,materials:Array)->Dictionary:
	var mesh:=ArrayMesh.new()
	for s in part.surfaces:
		mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,s.arrays)
		mesh.surface_set_material(mesh.get_surface_count()-1,materials[s.material])
	var points:PackedVector3Array=part.hull_points
	if points.size()<4:return {}
	var hull:=ConvexPolygonShape3D.new()
	hull.points=points
	hull.margin=.001
	var result:=part.duplicate()
	result.erase("surfaces");result.erase("hull_points")
	result.mesh=mesh;result.hull=hull
	return result

static func compute(source_faces:Array,material_count:int,hit:Vector3,normal:Vector3,seed:int,target:int,budget:int,kind:String,classifier:Callable=Callable())->Dictionary:
	if source_faces.is_empty() or source_faces.size()>budget or not Cut.manifold(source_faces):return {}
	var original:=Cut.volume(source_faces)
	if absf(original)<0.000001:return {}
	var faces:Array=[source_faces]
	var rng:=RandomNumberGenerator.new();rng.seed=seed
	var total:int=source_faces.size()
	var cuts:=[]
	while faces.size()<target:
		var ids:=range(faces.size())
		var scores:=[]
		for f in faces:scores.append(absf(Cut.volume(f))/(.15+bounds(f).get_center().distance_squared_to(hit)))
		ids.sort_custom(func(a,b):return scores[a]>scores[b])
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
				var children:=Cut.split(source,p,n,material_count,classifier)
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
		parts.append(packed_part(f,center,material_count+1,absf(signed)))
	var sum_volume:=0.0
	for p in parts:sum_volume+=p.volume
	if absf(sum_volume/absf(original)-1)>.002:return {}
	return {"parts":parts,"triangles":total,"volume":absf(original),"cuts":cuts}
