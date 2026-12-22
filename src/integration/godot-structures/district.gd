extends RefCounted
const DistrictShader=preload("res://addons/mazat_structures/district.gdshader")
const NAMES=["pavers","asphalt","slabs","mortar","cedar","boards","granite","moss","leaves","ripples","glass","metal","lime"]

static func apply(world:Node3D,folder:String,root:String,cache:Dictionary)->Error:
 var meta:Variant=JSON.parse_string(FileAccess.get_file_as_string(folder.path_join("district.json")))
 if not meta is Dictionary or meta.get("version")!=1 or meta.get("kitRevision")!=world.manifest.kitRevision:return ERR_INVALID_DATA
 if not meta.get("pieces") is Dictionary or meta.pieces.size()!=world.pieces.size():return ERR_INVALID_DATA
 for id in world.pieces:
  var key:Variant=meta.pieces.get(id)
  if not key is String or not NAMES.has(key):return ERR_INVALID_DATA
  var piece:Node3D=world.pieces[id]
  if piece.state!="intact" or not is_instance_valid(piece.active):continue
  if not cache.has(key):
   var file:=FileAccess.open(root.path_join("district/"+str(key)+".png"),FileAccess.READ)
   if file==null or file.get_length()>524288:return ERR_FILE_CORRUPT
   var image:=Image.new()
   if image.load_png_from_buffer(file.get_buffer(file.get_length()))!=OK or image.get_size()!=Vector2i(256,256):return ERR_FILE_CORRUPT
   image.generate_mipmaps()
   cache[key]=ImageTexture.create_from_image(image)
  for mesh in piece.active.find_children("*","MeshInstance3D",true,false):
   if mesh.mesh==null:continue
   for i in mesh.mesh.get_surface_count():
    var old:=mesh.get_active_material(i) as StandardMaterial3D
    if old==null or old.transparency!=BaseMaterial3D.TRANSPARENCY_DISABLED:continue
    if old.albedo_texture!=null or old.normal_enabled or old.emission_enabled or old.roughness_texture!=null or old.metallic_texture!=null:continue
    var mat:=ShaderMaterial.new()
    mat.shader=DistrictShader
    mat.set_shader_parameter("pigment",cache[key])
    mat.set_shader_parameter("tint",old.albedo_color)
    mat.set_shader_parameter("rough",old.roughness)
    mat.set_shader_parameter("metal",old.metallic)
    mesh.set_surface_override_material(i,mat)
 return OK
