extends Node
## Only for the locally generated, self-contained finish GLB. Never import a project script.
const Ink=preload("res://addons/mazat_structures/painted_finish.gdshader")
var world:Node3D
var lens:Camera3D
var controller:Node
var layers:Dictionary={}

func mount(host:Node3D,folder:String,view:Camera3D,lod:Node)->Error:
 var path:=folder.path_join("finish.glb")
 var info:Variant=JSON.parse_string(FileAccess.get_file_as_string(folder.path_join("finish.json")))
 if not info is Dictionary or info.get("version")!=1 or info.get("kind")!="mazat-finish":return ERR_INVALID_DATA
 if info.get("kitRevision")!=host.manifest.kitRevision or info.get("file")!="finish.glb":return ERR_INVALID_DATA
 if not info.get("owners") is Array or info.owners.size()>96 or info.owners.is_empty():return ERR_INVALID_DATA
 var input:=FileAccess.open(path,FileAccess.READ)
 if input==null or input.get_length()>4194304 or FileAccess.get_sha256(path)!=info.get("digest"):return ERR_FILE_CORRUPT
 var doc:=GLTFDocument.new()
 var state:=GLTFState.new()
 if doc.append_from_buffer(input.get_buffer(input.get_length()),"",state)!=OK:return ERR_INVALID_DATA
 var root:=doc.generate_scene(state) as Node3D
 if root==null:return ERR_INVALID_DATA
 var staged:Dictionary={}
 var ink:=ShaderMaterial.new()
 ink.shader=Ink
 for item in info.owners:
  if not item is Dictionary or not item.get("piece") is String:
   root.free();return ERR_INVALID_DATA
  var id:String=item.piece
  if not host.pieces.has(id) or staged.has(id) or item.get("node")!="finish_"+id:
   root.free();return ERR_INVALID_DATA
  var mesh:=root.find_child("finish_"+id,true,false) as MeshInstance3D
  if mesh==null or mesh.mesh==null or mesh.mesh.get_surface_count()!=1:
   root.free();return ERR_INVALID_DATA
  var current:=mesh.get_active_material(0) as StandardMaterial3D
  if current==null or current.albedo_texture==null:
   root.free();return ERR_INVALID_DATA
  if staged.is_empty():ink.set_shader_parameter("brush",current.albedo_texture)
  staged[id]=mesh.mesh
 root.free()
 world=host;lens=view;controller=lod
 for id in staged:
  var decoration:=MeshInstance3D.new()
  decoration.name="finish_"+str(id)
  decoration.mesh=staged[id]
  decoration.material_override=ink
  host.pieces[id].add_child(decoration)
  layers[id]=decoration
 refresh()
 return OK

func refresh()->void:
 if not is_instance_valid(world):return
 var quality:=clampi(int(world.last_stats.get("quality",0)),0,3)
 var limit:float=[18.0,15.0,12.0,9.0][quality]
 for id in layers:
  var mesh:MeshInstance3D=layers[id]
  if not is_instance_valid(mesh):continue
  var piece:Node3D=world.pieces[id]
  var intact:bool=piece.state=="intact" and is_equal_approx(world.health_map[id],piece.max_health)
  var range_m:=limit+(1.0 if mesh.visible else -1.0)
  var close:bool=not is_instance_valid(lens) or lens.global_position.distance_squared_to(piece.global_position)<range_m*range_m
  mesh.visible=close and intact and not world.deformation_display.active.has(id) and (not is_instance_valid(controller) or controller.levels.get(id,0)==0)

func _process(_dt:float)->void:
 refresh()
