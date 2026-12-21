extends RefCounted
# Build vertex-clustered index-only LODs. Original vertices/UVs are retained;
# cluster selection stays within each material and normal octant.
static func indices(arrays:Array,size:Vector3,divisions:int)->PackedInt32Array:
	var positions:PackedVector3Array=arrays[Mesh.ARRAY_VERTEX]
	var normals:PackedVector3Array=arrays[Mesh.ARRAY_NORMAL]
	var ix:PackedInt32Array=arrays[Mesh.ARRAY_INDEX]
	if ix.size()<24:return ix
	var bounds:=AABB(positions[0],Vector3.ZERO)
	for p in positions:bounds=bounds.expand(p)
	var cell:=Vector3(maxf(size.x/divisions,.00001),maxf(size.y/divisions,.00001),maxf(size.z/divisions,.00001))
	var map:={};var remap:=PackedInt32Array();remap.resize(positions.size())
	for i in positions.size():
		var p:Vector3=(positions[i]-bounds.position)/cell
		var n:Vector3=normals[i] if normals.size()==positions.size() else Vector3.UP
		var key:=[Vector3i(floori(p.x),floori(p.y),floori(p.z)),Vector3i(signi(int(round(n.x*2))),signi(int(round(n.y*2))),signi(int(round(n.z*2))))]
		if not map.has(key):map[key]=i
		remap[i]=map[key]
	var out:=PackedInt32Array();var seen:={}
	for i in range(0,ix.size(),3):
		var a:=remap[ix[i]];var b:=remap[ix[i+1]];var c:=remap[ix[i+2]]
		if a==b or b==c or a==c:continue
		if (positions[b]-positions[a]).cross(positions[c]-positions[a]).length_squared()<1e-12:continue
		var key:=[a,b,c];key.sort()
		if seen.has(key):continue
		seen[key]=true;out.append(a);out.append(b);out.append(c)
	if out.size()<12 or out.size()>=ix.size():return ix
	return out
static func prepare(part:Dictionary)->void:
	var count:=0
	for surface in part.surfaces:
		var ix:=indices(surface.arrays,part.size,5)
		surface["lod_indices"]=ix;count+=int(ix.size()/3)
	part["lod_triangles"]=count
static func mesh(part:Dictionary,materials:Array)->ArrayMesh:
	var result:=ArrayMesh.new()
	for surface in part.surfaces:
		var a:Array=surface.arrays.duplicate()
		a[Mesh.ARRAY_INDEX]=surface.lod_indices
		result.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,a)
		result.surface_set_material(result.get_surface_count()-1,materials[surface.material])
	return result
