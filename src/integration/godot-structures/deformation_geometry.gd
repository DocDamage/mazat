extends RefCounted
const Cut=preload("res://addons/mazat_structures/parallel_cut.gd")
const Parallel=preload("res://addons/mazat_structures/parallel_fracture.gd")
# One continuous, monotonic axial map: no inverted longitudinal slices.
static func frame(bounds:AABB,state:Dictionary)->Dictionary:
	var axis:int=bounds.size.max_axis_index()
	var a:=Vector3.ZERO;a[axis]=1
	var r:Array=state.direction;var d:=Vector3(r[0],r[1],r[2])
	d-=a*d.dot(a)
	if d.length_squared()<.001:d=Vector3.RIGHT if axis!=0 else Vector3.UP
	d=d.normalized()
	var transverse:=a.cross(d).normalized()
	return {"axis":axis,"a":a,"d":d,"side":transverse,"length":maxf(.001,bounds.size[axis]),"bounds":bounds,"state":state}
static func t_for(p:Vector3,f:Dictionary)->float:
	return clampf((p[f.axis]-f.bounds.position[f.axis])/f.length,0,1)
static func transform_vertex(p:Vector3,n:Vector3,f:Dictionary,side_sign:=0.0)->Array:
	var t:=t_for(p,f);var s:Dictionary=f.state
	var amplitude:float=(s.elastic+s.plastic)*.19*f.length
	var buckle:float=s.buckle*.12*f.length
	var shift:float=amplitude*sin(PI*t)+buckle*sin(TAU*t)
	var slope:float=(amplitude*PI*cos(PI*t)+buckle*TAU*cos(TAU*t))/f.length
	var scale:float=1.0-s.crush*.38
	var q:Vector3=p+f.d*shift-f.a*(t*f.length*(1.0-scale))
	# Shear Jacobian inverse transpose. Preserves smooth source normals and UVs.
	var normal:Vector3=(n+f.a*((n.dot(f.a)-slope*n.dot(f.d))/scale-n.dot(f.a))).normalized()
	if side_sign!=0 and s.tear>0:
		# Open only one side of the seam; the remaining ligament stays joined.
		var rel:Vector3=p-f.bounds.get_center()
		var across:float=rel.dot(f.side)/maxf(.001,f.bounds.size.dot(f.side.abs())*.5)
		var mask:=smoothstep(-.45,.75,across)*maxf(0,1-absf(t-.5)*4)
		q+=f.a*side_sign*s.tear*.04*f.length*mask
	return [q,normal]
static func warp_point(p:Vector3,bounds:AABB,state:Dictionary)->Vector3:
	return transform_vertex(p,Vector3.UP,frame(bounds,state))[0]
# Clip one triangle into longitudinal bands. Shared boundaries use identical
# interpolation and preserve material/UV. Four bands give box beams bendable
# intermediate rows, with a real split seam at t=.5.
static func clip(poly:Array,axis:int,limit:float,above:bool)->Array:
	var out:=[]
	for i in poly.size():
		var a:Array=poly[i];var b:Array=poly[(i+1)%poly.size()]
		var x:float=a[0][axis]-limit;var y:float=b[0][axis]-limit
		var keep:=x>=-0.0000001 if above else x<=0.0000001
		var next:=y>=-0.0000001 if above else y<=0.0000001
		if keep:out.append(a)
		if keep!=next and absf(x-y)>0.000000001:out.append(Cut.mix(a,b,clampf(x/(x-y),0,1)))
	return out
# Neighbouring triangles find the points on a shared edge separately, and
# rounding can part them. The first of two such points stands for both, so a
# closed module stays closed when it bends.
const NEAR:=0.25
static func weld(p:Vector3,seen:Dictionary)->Vector3:
	var k:=Cut.key(p);var off:=[0,0,0]
	for i in 3:
		var r:float=p[i]/Cut.EPS-k[i]
		if absf(r)>.5-NEAR:off[i]=1 if r>0 else -1
	for x in ([0,off[0]] if off[0] else [0]):
		for y in ([0,off[1]] if off[1] else [0]):
			for z in ([0,off[2]] if off[2] else [0]):
				var q=seen.get(k+Vector3i(x,y,z))
				if q!=null and (x|y|z==0 or q.distance_squared_to(p)<Cut.EPS*Cut.EPS*NEAR):return q
	seen[k]=p
	return p
static func bands(faces:Array,f:Dictionary,steps:int,budget:int,tear:bool,join:=false)->Array:
	var result:=[];var seen:={}
	var axis:int=f.axis;var start:float=f.bounds.position[axis];var length:float=f.length
	for face in faces:
		var lo:=minf(face[0][0][axis],minf(face[1][0][axis],face[2][0][axis]))
		var hi:=maxf(face[0][0][axis],maxf(face[1][0][axis],face[2][0][axis]))
		var first:=clampi(floori((lo-start)/length*steps),0,steps-1)
		var last:=clampi(floori((hi-start)/length*steps),0,steps-1)
		for band in range(first,last+1):
			var poly:Array=[face[0],face[1],face[2]]
			if band>0:poly=clip(poly,axis,start+length*band/steps,true)
			if poly.size()<3:continue
			if band<steps-1:poly=clip(poly,axis,start+length*(band+1)/steps,false)
			if poly.size()<3:continue
			var warped:=[]
			for v in poly:
				var w:=transform_vertex(v[0],v[1],f,(-1.0 if band<steps*.5 else 1.0) if tear else 0.0)
				warped.append(Cut.vert(weld(w[0],seen) if join else w[0],w[1],v[2]))
			Cut.emit(result,warped,face[3])
			if result.size()>budget:return []
	return result
static func warp_faces(faces:Array,bounds:AABB,state:Dictionary,budget:int,tear:=false,preferred:=4,join:=false)->Array:
	if faces.size()>budget:return []
	var f:=frame(bounds,state)
	var steps:=preferred
	while steps>=2:
		var output:=bands(faces,f,steps,budget,tear,join)
		if not output.is_empty():return output
		steps=int(steps/2)
	# Preserve hard cap. Dense arbitrary meshes still deform their existing vertices.
	var output:=[]
	for face in faces:
		var poly:=[]
		for v in [face[0],face[1],face[2]]:
			var w:=transform_vertex(v[0],v[1],f)
			poly.append(Cut.vert(w[0],w[1],v[2]))
		Cut.emit(output,poly,face[3])
	return output
static func pack(faces:Array,material_count:int)->Array:
	var surfaces:=[]
	for m in material_count:
		var st:=SurfaceTool.new();st.begin(Mesh.PRIMITIVE_TRIANGLES)
		var count:=0
		for face in faces:
			if face[3]!=m:continue
			for i in 3:
				st.set_normal(face[i][1]);st.set_uv(face[i][2]);st.add_vertex(face[i][0]);count+=1
		if count:
			st.index();surfaces.append({"material":m,"arrays":st.commit_to_arrays()})
	return surfaces
static func proxy_bounds(bounds:AABB,state:Dictionary)->AABB:
	var f:=frame(bounds,state);var result:=AABB();var first:=true
	for i in 9:
		for x in 2:
			for y in 2:
				var p:=bounds.position
				p[f.axis]+=f.length*i/8.0
				var b:=(int(f.axis)+1)%3;var c:=(int(f.axis)+2)%3
				p[b]+=bounds.size[b]*x;p[c]+=bounds.size[c]*y
				var q:Vector3=transform_vertex(p,Vector3.UP,f)[0]
				result=AABB(q,Vector3.ZERO) if first else result.expand(q);first=false
	return result
