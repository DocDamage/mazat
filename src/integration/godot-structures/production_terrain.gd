extends StaticBody3D
# Indexed terrain patch; rebuild only on explicit flush, at most 2048 triangles.
const SIZE:=33
var heights:=PackedFloat32Array()
var surfaces:=PackedByteArray()
var dirty:=true
var visual:MeshInstance3D
var shape:CollisionShape3D
func _ready()->void:
 heights.resize(SIZE*SIZE);surfaces.resize(SIZE*SIZE)
 visual=MeshInstance3D.new();add_child(visual)
 var mat:=StandardMaterial3D.new();mat.vertex_color_use_as_albedo=true;mat.roughness=1.0;visual.material_override=mat
 shape=CollisionShape3D.new();add_child(shape)
 flush()
func sculpt(center:Vector2,radius:float,amount:float,surface:=1)->bool:
 if not center.is_finite() or not is_finite(radius) or not is_finite(amount) or radius<=0 or radius>8 or absf(amount)>2 or surface<0 or surface>3:return false
 for z in range(maxi(0,floori(center.y-radius)),mini(SIZE-1,ceili(center.y+radius))+1):
  for x in range(maxi(0,floori(center.x-radius)),mini(SIZE-1,ceili(center.x+radius))+1):
   var f:=1.0-center.distance_to(Vector2(x,z))/radius
   if f<=0:continue
   var k:=z*SIZE+x
   heights[k]=clampf(heights[k]+amount*f*f*(3-2*f),-4,4);surfaces[k]=surface;dirty=true
 return true
func flush()->bool:
 if not dirty or not is_instance_valid(visual):return false
 var st:=SurfaceTool.new();st.begin(Mesh.PRIMITIVE_TRIANGLES)
 var colors:=[Color("#66705c"),Color("#45413b"),Color("#79634e"),Color("#777777")]
 for z in SIZE:
  for x in SIZE:
   var k:=z*SIZE+x
   st.set_color(colors[surfaces[k]]);st.add_vertex(Vector3(x,heights[k],z))
 for z in SIZE-1:
  for x in SIZE-1:
   var k:=z*SIZE+x
   for i in [k,k+1,k+SIZE,k+1,k+SIZE+1,k+SIZE]:st.add_index(i)
 st.generate_normals()
 var mesh:=st.commit();visual.mesh=mesh;shape.set_deferred("shape",mesh.create_trimesh_shape());dirty=false
 return true
func save_patch()->Dictionary:
 return {"version":1,"heights":Array(heights),"surfaces":Array(surfaces)}
func restore_patch(data:Dictionary)->bool:
 var h:Variant=data.get("heights");var s:Variant=data.get("surfaces")
 if data.get("version")!=1 or not h is Array or not s is Array or h.size()!=SIZE*SIZE or s.size()!=h.size():return false
 for i in h.size():
  if not (h[i] is float or h[i] is int) or not is_finite(h[i]) or absf(h[i])>4 or not (s[i] is int or s[i] is float) or int(s[i])!=s[i] or s[i]<0 or s[i]>3:return false
 heights=PackedFloat32Array(h);surfaces=PackedByteArray(s);dirty=true;return true
