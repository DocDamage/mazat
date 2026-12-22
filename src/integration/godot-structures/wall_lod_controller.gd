extends Node
const Surfaces:=preload("res://addons/mazat_structures/structure_surfaces.gd")
# Render-only LOD: preserve actual collision, source snapshots and worker fracture.
# Layer 20 is reserved for suppressed canonical visuals in the supplied camera.
const HIDDEN_LAYER:int=1<<19
var world:Node3D
var view:Camera3D
var proxies:Array[Node3D]=[]
var roots:Array[Dictionary]=[]
var original_layers:Dictionary={}
var levels:Dictionary={}
var old_mask:int
var clock:=0.0
func setup(host:Node3D,camera:Camera3D,folder:String)->Error:
 world=host;view=camera
 if not is_instance_valid(world) or not is_instance_valid(view):return ERR_INVALID_PARAMETER
 for i in [1,2]:
  var path:=folder.path_join("lod%d.glb"%i)
  var model:Node3D
  if ResourceLoader.exists(path,"PackedScene"):
   model=(ResourceLoader.load(path) as PackedScene).instantiate() as Node3D
  else:
   var doc:=GLTFDocument.new();var state:=GLTFState.new()
   if doc.append_from_file(path,state)!=OK:clear();return ERR_CANT_OPEN
   model=doc.generate_scene(state) as Node3D
   if model!=null:Surfaces.dress(model)
  if model==null:clear();return ERR_INVALID_DATA
  world.add_child(model);proxies.append(model)
  var map:Dictionary={}
  for id in world.pieces:
   var n:=model.find_child("piece_"+id,true,false) as Node3D
   if n==null:clear();return ERR_INVALID_DATA
   n.visible=false;map[id]=n
  roots.append(map)
 old_mask=view.cull_mask;view.cull_mask=old_mask&~HIDDEN_LAYER
 return OK
func restore_near(id:String)->void:
 if not original_layers.has(id):return
 for item in original_layers[id]:
  if is_instance_valid(item.node):item.node.layers=item.layers
 original_layers.erase(id)
func update_lod(quality:int)->void:
 if roots.size()!=2 or not is_instance_valid(world) or not is_instance_valid(view):return
 quality=clampi(quality,0,3)
 var near:float=[18.0,15.0,12.0,9.0][quality];var far:float=[42.0,35.0,29.0,23.0][quality]
 for id in world.pieces:
  var piece:Node3D=world.pieces[id]
  var intact:bool=not piece.has_meta("mechanism_moving") and piece.state=="intact" and is_equal_approx(world.health_map[id],piece.max_health) and not world.deformation_display.active.has(id)
  var d:=view.global_position.distance_squared_to(piece.global_position)
  var prior:int=levels.get(id,0);var n:=near+(1.0 if prior==0 else -1.0);var f:=far+(-2.0 if prior==2 else 2.0)
  var level:=0 if not intact else 2 if d>f*f else 1 if d>n*n else 0
  if level==prior:
   levels[id]=level;continue
  restore_near(id)
  if level>0:
   var saved:Array=[]
   for m in piece.active.find_children("*","MeshInstance3D",true,false):
    saved.append({"node":m,"layers":m.layers});m.layers=HIDDEN_LAYER
   original_layers[id]=saved
  roots[0][id].visible=level==1;roots[1][id].visible=level==2;levels[id]=level
func _process(dt:float)->void:
 clock+=dt
 if clock>=.18:
  clock=0.0
  if is_instance_valid(world):update_lod(world.last_stats.get("quality",0))
func clear()->void:
 for id in original_layers.keys():restore_near(id)
 for p in proxies:
  if is_instance_valid(p):p.queue_free()
 proxies.clear();roots.clear();levels.clear()
 if is_instance_valid(view) and old_mask!=0:view.cull_mask=old_mask
func _exit_tree()->void:clear()
