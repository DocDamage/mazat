extends RefCounted
## Painted surfaces for regional houses. A kit names the surface of every
## material (extras.surface); the pictures live once per project, in FOLDER.
## Without them a kit keeps its plain colours.
const FOLDER:="res://addons/mazat_structures/surfaces/"
const Paint:=preload("res://addons/mazat_structures/mazat_surface.gdshader")
static var pictures:={}
static var both_sides:Shader
static func picture(name:String)->Texture2D:
 if pictures.has(name):return pictures[name]
 var path:=FOLDER+name+".png";var found:Texture2D=null
 if ResourceLoader.exists(path,"Texture2D"):found=ResourceLoader.load(path,"Texture2D")
 elif FileAccess.file_exists(path):
  var image:=Image.new()
  if image.load_png_from_buffer(FileAccess.get_file_as_bytes(path))==OK:
   image.generate_mipmaps();found=ImageTexture.create_from_image(image)
 pictures[name]=found
 return found
static func painted(plain:BaseMaterial3D)->Material:
 var extras:Variant=plain.get_meta("extras",{})
 if not extras is Dictionary or not extras.get("surface") is String:return plain
 var surface:String=extras.surface
 if not surface.is_valid_identifier():return plain
 var albedo:=picture(surface);var relief:=picture(surface+"_n")
 if albedo==null or relief==null:return plain
 var m:=ShaderMaterial.new();m.shader=Paint
 if plain.cull_mode==BaseMaterial3D.CULL_DISABLED:
  if both_sides==null:both_sides=Shader.new();both_sides.code=Paint.code.replace("cull_back","cull_disabled")
  m.shader=both_sides
 # The name still tells the solver what the piece is made of.
 m.resource_name=plain.resource_name;m.set_meta("extras",extras)
 m.set_shader_parameter("base_color",Vector3(plain.albedo_color.srgb_to_linear().r,plain.albedo_color.srgb_to_linear().g,plain.albedo_color.srgb_to_linear().b))
 m.set_shader_parameter("albedo_picture",albedo);m.set_shader_parameter("relief_picture",relief)
 m.set_shader_parameter("surface_roughness",plain.roughness)
 if plain.emission_enabled:
  var e:=plain.emission.srgb_to_linear()*plain.emission_energy_multiplier
  m.set_shader_parameter("glow",Vector3(e.r,e.g,e.b)*2.0)
 return m
## Dress a freshly loaded model. Its meshes belong to the caller alone.
static func dress(root:Node)->void:
 for node in root.find_children("*","MeshInstance3D",true,false):
  var mesh:Mesh=node.mesh
  if mesh==null:continue
  for i in mesh.get_surface_count():
   var plain:=mesh.surface_get_material(i) as BaseMaterial3D
   if plain!=null:mesh.surface_set_material(i,painted(plain))
