extends RefCounted
# Godot's mesh winding is clockwise. Faces retain UVs and exterior material.
const EPS := 0.00001
static func vert(p:Vector3,n:Vector3,uv:Vector2)->Array:
	return [p,n,uv]
static func mix(a:Array,b:Array,t:float)->Array:
	return vert(a[0].lerp(b[0],t),a[1].lerp(b[1],t).normalized(),a[2].lerp(b[2],t))
static func emit(out:Array, poly:Array, material:int)->void:
	for i in range(1,poly.size()-1):
		var a:Vector3=poly[0][0];var b:Vector3=poly[i][0];var c:Vector3=poly[i+1][0]
		if (b-a).cross(c-a).length_squared()>EPS*EPS*EPS*EPS:
			out.append([poly[0],poly[i],poly[i+1],material])
static func volume(faces:Array)->float:
	var v:=0.0
	for f in faces:
		var a:Vector3=f[0][0];var b:Vector3=f[1][0];var c:Vector3=f[2][0]
		v+=a.dot(b.cross(c))/6.0
	return v
static func data(mesh:Mesh,t:Transform3D)->Dictionary:
	var faces:=[];var mats:=[]
	var matrix:=t.basis.inverse().transposed()
	var reverse:=t.basis.determinant()<0
	for s in mesh.get_surface_count():
		if mesh is ArrayMesh and mesh.surface_get_primitive_type(s)!=Mesh.PRIMITIVE_TRIANGLES:return {}
		var a:=mesh.surface_get_arrays(s)
		var vs:PackedVector3Array=a[Mesh.ARRAY_VERTEX]
		var ns=a[Mesh.ARRAY_NORMAL];var uv=a[Mesh.ARRAY_TEX_UV];var ix=a[Mesh.ARRAY_INDEX]
		mats.append(mesh.surface_get_material(s))
		var count:int=ix.size() if ix!=null and ix.size()>0 else vs.size()
		if count%3!=0:return {}
		for i in range(0,count,3):
			var f:=[]
			for j in 3:
				var k:int=ix[i+j] if ix!=null and ix.size()>0 else i+j
				var n:Vector3=ns[k] if ns!=null and ns.size()>0 else Vector3.UP
				var position:Vector3=t*vs[k]
				var transformed_normal:Vector3=(matrix*n).normalized()
				var tex:Vector2=uv[k] if uv!=null and uv.size()>0 else Vector2.ZERO
				if not position.is_finite() or not transformed_normal.is_finite() or not tex.is_finite() or position.length()>10000:return {}
				f.append(vert(position,transformed_normal,tex))
			if reverse:
				var swap=f[1];f[1]=f[2];f[2]=swap
			f.append(s);faces.append(f)
	return {"faces":faces,"materials":mats}
static func key(p:Vector3)->Vector3i:
	return Vector3i(roundi(p.x/EPS),roundi(p.y/EPS),roundi(p.z/EPS))
static func manifold(faces:Array)->bool:
	var edges:={}
	for f in faces:
		for i in 3:
			var a:=key(f[i][0]);var b:=key(f[(i+1)%3][0])
			if a==b:return false
			var less:=a.x<b.x or (a.x==b.x and (a.y<b.y or (a.y==b.y and a.z<b.z)))
			var k:=[a,b] if less else [b,a]
			var dir:=1 if k[0]==a else -1
			var old:Vector2i=edges.get(k,Vector2i.ZERO)
			edges[k]=old+Vector2i(1,dir)
	for v in edges.values():
		if v!=Vector2i(2,0):return false
	return true
static func split(faces:Array,origin:Vector3,n:Vector3,core:int,classifier:Callable=Callable())->Array:
	var left:=[];var right:=[];var segments:=[]
	var mask:PackedInt32Array=classifier.call(faces,origin,n) if classifier.is_valid() else PackedInt32Array()
	for k in faces.size():
		var f:Array=faces[k]
		if mask.size()==faces.size():
			if mask[k]==1:left.append(f);continue
			if mask[k]==-1:right.append(f);continue
		var d0:float=(f[0][0]-origin).dot(n)
		var d1:float=(f[1][0]-origin).dot(n)
		var d2:float=(f[2][0]-origin).dot(n)
		if minf(absf(d0),minf(absf(d1),absf(d2)))<EPS:return []
		if minf(d0,minf(d1,d2))>0:left.append(f);continue
		if maxf(d0,maxf(d1,d2))<0:right.append(f);continue
		var distances:=[d0,d1,d2]
		var a:=[];var b:=[];var points:=[]
		for i in 3:
			var p:Array=f[i];var q:Array=f[(i+1)%3]
			var d:float=distances[i];var e:float=distances[(i+1)%3]
			if d>0:a.append(p)
			else:b.append(p)
			if (d>0)!=(e>0):
				var v:=mix(p,q,d/(d-e))
				a.append(v);b.append(v);points.append(v[0])
		emit(left,a,f[3]);emit(right,b,f[3])
		if points.size()==2:segments.append(points)
	if left.is_empty() or right.is_empty() or segments.is_empty():return []
	var u:=n.cross(Vector3.UP if absf(n.y)<.9 else Vector3.RIGHT).normalized()
	var v:=n.cross(u)
	var cap:=cap_triangles(segments,origin,u,v)
	if cap.is_empty():return []
	# cap winding is selected from source volume convention.
	var sign_winding:=signf(volume(faces))
	for tri in cap:
		var verts:=[]
		for p in tri:verts.append(vert(origin+u*p.x+v*p.y,-n,p))
		var normal:Vector3=(verts[1][0]-verts[0][0]).cross(verts[2][0]-verts[0][0])
		if normal.dot(n)*sign_winding>0:verts.reverse()
		emit(left,verts,core)
		var other:=[]
		for j in [2,1,0]:other.append(vert(verts[j][0],n,verts[j][2]))
		emit(right,other,core)
	var total:=volume(faces);var l:=volume(left);var r:=volume(right)
	if absf(total)<EPS or l*total<=0 or r*total<=0 or minf(absf(l),absf(r))<absf(total)*.006:return []
	if absf(l+r-total)>absf(total)*.001:return []
	return [left,right]

# Section loops use a simple polygon triangulator where possible.
# For multiple contours (including holes), even/odd scan slabs fill only solid sections.
static func cap_triangles(segments:Array,o:Vector3,u:Vector3,v:Vector3)->Array:
	var edges:=[];var links:={};var positions:={}
	for s in segments:
		var pair:=[]
		for p in s:
			var q:=Vector2((p-o).dot(u),(p-o).dot(v))
			var k:=Vector2i(roundi(q.x/EPS),roundi(q.y/EPS))
			pair.append(k);positions[k]=q
		if pair[0]==pair[1]:continue
		for i in 2:
			if not links.has(pair[i]):links[pair[i]]=[]
			links[pair[i]].append(pair[1-i])
		edges.append([positions[pair[0]],positions[pair[1]]])
	var visited:={};var loops:=[]
	for k in links:
		if links[k].size()!=2:break
		if visited.has(k):continue
		var loop:=PackedVector2Array();var at:Vector2i=k;var last:Vector2i=k
		while not visited.has(at):
			visited[at]=true;loop.append(positions[at])
			var next:Vector2i=links[at][0] if links[at][0]!=last else links[at][1]
			last=at;at=next
			if links[at].size()!=2:break
		if at!=k:break
		loops.append(loop)
	if visited.size()==links.size() and loops.size()==1:
		var poly:PackedVector2Array=loops[0]
		var ix:=Geometry2D.triangulate_polygon(poly)
		if ix.size()>0:
			var result:=[]
			for i in range(0,ix.size(),3):result.append([poly[ix[i]],poly[ix[i+1]],poly[ix[i+2]]])
			return result
	# General even-odd scanline triangulation. Cap-only T-junctions may occur.
	if edges.size()>256:return [] # bound worst-case sweep complexity
	var xs:=[]
	for p in positions.values():xs.append(p.x)
	xs.sort()
	var result:=[]
	for i in range(xs.size()-1):
		var x0:float=xs[i];var x1:float=xs[i+1]
		if x1-x0<EPS*.1:continue
		var mid:float=(x0+x1)*.5
		var hits:=[]
		for e in edges:
			if mid>minf(e[0].x,e[1].x) and mid<maxf(e[0].x,e[1].x):
				hits.append([y_at(e,mid),y_at(e,x0),y_at(e,x1)])
		hits.sort_custom(func(a,b):return a[0]<b[0])
		if hits.size()%2!=0:return []
		for j in range(0,hits.size(),2):
			var a:=Vector2(x0,hits[j][1]);var b:=Vector2(x1,hits[j][2])
			var c:=Vector2(x1,hits[j+1][2]);var d:=Vector2(x0,hits[j+1][1])
			if absf((b-a).cross(c-a))>EPS*EPS:result.append([a,b,c])
			if absf((c-a).cross(d-a))>EPS*EPS:result.append([a,c,d])
	return result
static func y_at(e:Array,x:float)->float:
	return lerpf(e[0].y,e[1].y,(x-e[0].x)/(e[1].x-e[0].x))
