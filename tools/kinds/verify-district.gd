extends SceneTree
const Assembly=preload("res://addons/mazat_structures/regional_building.gd")
func _initialize()->void:call_deferred("run")
func run()->void:
 var camera:=Camera3D.new()
 root.add_child(camera)
 camera.global_position=Vector3(0,3,6)
 var a:=Assembly.new()
 root.add_child(a)
 if a.configure("res://models/live","district",camera)!=OK:
  push_error("District failed to mount")
  quit(1)
  return
 var count:=0
 for w in a.worlds.values():
  for piece in w.pieces.values():
   for mesh in piece.active.find_children("*","MeshInstance3D",true,false):
    for i in mesh.mesh.get_surface_count():
     var mat:=mesh.get_active_material(i) as ShaderMaterial
     if mat!=null and mat.get_shader_parameter("pigment") is ImageTexture:count+=1
 for key in ["asphalt","pavers","granite","leaves"]:
  if not a.pigments.has(key) or count==0:
   push_error("Missing district surface "+key)
   quit(1)
   return
 print("MAZAT DISTRICT VERIFIED ",count," surfaces ",a.pigments.keys())
 a.free()
 quit(0)
